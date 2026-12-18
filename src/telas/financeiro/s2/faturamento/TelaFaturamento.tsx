import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUp,
  Ban,
  Building2,
  Landmark,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Eye,
  FileSpreadsheet,
  Loader2,
  Mail,
  Pencil,
  Percent,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/s2/db";
import { Pagina } from "@/components/layout/Pagina";
import type { PropsTela } from "@/telas/registro";
import { useAcesso } from "@/lib/acesso";
import { AtualizarNomesDialog } from "./AtualizarNomesDialog";
import { BancosDialog } from "./BancosDialog";
import { EditarNotaDialog } from "./EditarNotaDialog";
import { ImportarNotaDialog } from "./ImportarNotaDialog";
import { NovoBancoDialog } from "./NovoBancoDialog";
import { NotaDetalheDialog } from "./NotaDetalheDialog";
import { RelatorioEmailDialog } from "./RelatorioEmailDialog";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "../ui";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui";
import {
  buildClientCnpjMap,
  categoriaFaturamentoPara,
  collectNotaStoragePaths,
  CATEGORIA_PRESTACAO_SERVICOS,
  CATEGORIA_REMESSA_ESTOQUE,
  CATEGORIA_VENDA_FATURAMENTO,
  compareNumeroNf,
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  getQuickToggleAction,
  getWeekBounds,
  isNotaFaturada,
  isNotaCancelada,
  maskDateBR,
  matchesNotaFilter,
  matchesNotaPeriod,
  matchesNotaSearch,
  matchesTipoNotaFilter,
  normalizeEmpresaEmissora,
  normalizarNumeroNf,
  parseCartasCorrecao,
  parseDateBRToIso,
  resolveClienteNome,
  resolveNomeImposto,
  shiftDate,
  summarizeCanceladas,
  summarizeFaturamento,
  summarizePorCategoria,
  type ClienteResumo,
  FATURAMENTO_LISTA_SELECT,
  type FaturamentoNota,
  type FaturamentoNotaLista,
  type NfSortDirection,
  type PeriodFilter,
  type PeriodMode,
  type TableFilter,
  type TipoNotaFilter,
} from "@/lib/s2/faturamento";
import { logAudit } from "@/lib/s2/auditoria";
import {
  BANCO_FILTER_SEM,
  BANCO_FILTER_TODOS,
  BANCOS_QUERY_KEY,
  bancosSelecionaveis,
  contarUsoPorBanco,
  matchesBancoFilter,
  useBancos,
  type Banco,
} from "@/lib/s2/bancos";
import { buildEmailReportData, downloadFaturamentoXlsx } from "@/lib/s2/faturamento-report";

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Data no formato dd/mm/aaaa digitada ou escolhida no calendário nativo. */
function DateBrPickerInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const parsedIso = parseDateBRToIso(value);
  const isInvalid = value.trim().length > 0 && parsedIso === null;
  return (
    <div className="flex items-center gap-1">
      <Input
        type="text"
        inputMode="numeric"
        maxLength={10}
        aria-label={label}
        aria-invalid={isInvalid || undefined}
        placeholder="dd/mm/aaaa"
        value={value}
        onChange={(e) => onChange(maskDateBR(e.target.value))}
        className="w-36"
      />
      <Input
        type="date"
        aria-label={`Escolher ${label.toLowerCase()} no calendário`}
        value={parsedIso ?? ""}
        onChange={(e) => e.target.value && onChange(formatDateBR(e.target.value))}
        className="w-12 cursor-pointer px-2"
      />
    </div>
  );
}

const NOTAS_QUERY_KEY = ["faturamento_notas"] as const;
/** Rows rendered at a time; "Carregar mais" adds another batch. */
const NOTAS_POR_PAGINA = 50;
const NOTAS_LOTE_CONSULTA = 1000;
/** Value of the last option of a row's bank list, which opens the quick registration. */
const OPCAO_NOVO_BANCO = "__novo_banco__";

function normalizarEmissora<T extends { empresa_emissora: string | null; cnpj_emissor: string }>(
  nota: T,
): T {
  return {
    ...nota,
    empresa_emissora: normalizeEmpresaEmissora(nota.empresa_emissora, nota.cnpj_emissor),
  };
}

/** A request that gets no answer is dropped after this long, so the screen never waits forever. */
const NOTAS_TEMPO_LIMITE_MS = 30_000;
/** Database codes for "this column does not exist". */
const CODIGOS_COLUNA_INEXISTENTE = new Set(["42703", "PGRST204"]);

class ColunaInexistenteError extends Error {}

/** One batch of the invoice list; `colunas` is the light column list, or "*" as a fallback. */
async function carregarLoteNotas(from: number, comTotal: boolean, colunas: string) {
  const { data, error, count } = await db()
    .from("faturamento_notas")
    .select(colunas, comTotal ? { count: "exact" } : {})
    .order("data_emissao", { ascending: false })
    .order("criado_em", { ascending: false })
    .order("id")
    .range(from, from + NOTAS_LOTE_CONSULTA - 1)
    .abortSignal(AbortSignal.timeout(NOTAS_TEMPO_LIMITE_MS));
  if (error) {
    if (CODIGOS_COLUNA_INEXISTENTE.has(error.code)) throw new ColunaInexistenteError(error.message);
    throw new Error(
      /abort|timeout|timed out/i.test(error.message)
        ? "O servidor demorou demais para responder."
        : error.message,
    );
  }
  return { rows: (data ?? []) as unknown as FaturamentoNotaLista[], count };
}

async function carregarTodosLotes(colunas: string): Promise<FaturamentoNotaLista[]> {
  const primeiro = await carregarLoteNotas(0, true, colunas);
  const total = primeiro.count ?? primeiro.rows.length;
  const inicios: number[] = [];
  for (let from = NOTAS_LOTE_CONSULTA; from < total; from += NOTAS_LOTE_CONSULTA) {
    inicios.push(from);
  }
  const demais = await Promise.all(inicios.map((from) => carregarLoteNotas(from, false, colunas)));
  return [primeiro, ...demais].flatMap((lote) => lote.rows.map(normalizarEmissora));
}

/**
 * Whole invoice list: the first batch brings the total, the rest load side by side.
 * If the database rejects a column of the light list, every column is loaded instead.
 */
async function carregarNotasLista(): Promise<FaturamentoNotaLista[]> {
  try {
    return await carregarTodosLotes(FATURAMENTO_LISTA_SELECT);
  } catch (err) {
    if (err instanceof ColunaInexistenteError) return carregarTodosLotes("*");
    throw err;
  }
}

/** Full invoice, files included, loaded only when details or editing are opened. */
async function carregarNotaCompleta(id: string): Promise<FaturamentoNota> {
  const { data, error } = await db()
    .from("faturamento_notas")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Esta nota não foi encontrada. Atualize a página.");
  return normalizarEmissora(data as FaturamentoNota);
}

/** Faturamento (S2 /faturamento): notas da integração, impostos, bancos e relatórios. */
export default function TelaFaturamento({ modulo, secao }: PropsTela) {
  const queryClient = useQueryClient();
  const today = useMemo(() => todayIso(), []);
  const [periodMode, setPeriodMode] = useState<PeriodMode>("mensal");
  const [selectedMonth, setSelectedMonth] = useState(() => today.slice(0, 7));
  const [weekRefDate, setWeekRefDate] = useState(() => today);
  const [customStartInput, setCustomStartInput] = useState(() => formatDateBR(today));
  const [customEndInput, setCustomEndInput] = useState(() => formatDateBR(today));
  const [empresa, setEmpresa] = useState("todas");
  const [tableFilter, setTableFilter] = useState<TableFilter>("faturadas");
  const [searchQuery, setSearchQuery] = useState("");
  const [tipoFilter, setTipoFilter] = useState<TipoNotaFilter>("todos");
  const [nfSortDir, setNfSortDir] = useState<NfSortDirection>("asc");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [importOpen, setImportOpen] = useState(false);
  const [emailReportOpen, setEmailReportOpen] = useState(false);
  const [detailNota, setDetailNota] = useState<FaturamentoNota | null>(null);
  const [editNota, setEditNota] = useState<FaturamentoNota | null>(null);
  const [deleteNota, setDeleteNota] = useState<FaturamentoNotaLista | null>(null);
  const [openingNotaId, setOpeningNotaId] = useState<string | null>(null);
  const [novoBancoNota, setNovoBancoNota] = useState<FaturamentoNotaLista | null>(null);
  const [visibleCount, setVisibleCount] = useState(NOTAS_POR_PAGINA);
  const [deleting, setDeleting] = useState(false);
  const [updatingIds, setUpdatingIds] = useState<Set<string>>(() => new Set());
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  // No S2 só Financeiro/Admin via bancos; aqui a tela já exige o módulo Financeiro.
  const { pode } = useAcesso();
  const canManageBancos = pode("financeiro");
  const { data: bancos = [] } = useBancos(canManageBancos);
  const [bancoFilter, setBancoFilter] = useState<string>(BANCO_FILTER_TODOS);
  const [bancosOpen, setBancosOpen] = useState(false);
  const [nomesOpen, setNomesOpen] = useState(false);
  // A user without bank access never filters by bank, whatever the state holds.
  const bancoFilterAtivo = canManageBancos ? bancoFilter : BANCO_FILTER_TODOS;

  const refreshNotas = () => {
    void queryClient.invalidateQueries({ queryKey: NOTAS_QUERY_KEY });
  };

  const {
    data: notas = [],
    isLoading: notasLoading,
    error: notasError,
    isFetching: notasFetching,
    refetch: refetchNotas,
  } = useQuery({
    queryKey: NOTAS_QUERY_KEY,
    queryFn: carregarNotasLista,
    staleTime: 60_000,
    retry: 1,
  });

  const { data: clients = [] } = useQuery({
    queryKey: ["clients-faturamento-lookup"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      // Cadastro mestre de clientes do sistema novo (no S2: tabela clients).
      const { data, error } = await db()
        .from("clientes")
        .select("id, razao_social, nome_fantasia, documento");
      if (error) throw error;
      return (data ?? []).map((c): ClienteResumo => ({
        id: c.id as string,
        corporate_name: c.razao_social as string,
        trade_name: (c.nome_fantasia as string | null) ?? null,
        cnpj: (c.documento as string | null) ?? null,
      }));
    },
  });

  const cnpjMap = useMemo(() => buildClientCnpjMap(clients), [clients]);

  const empresas = useMemo(() => {
    const set = new Set<string>();
    for (const n of notas) {
      const nome = n.empresa_emissora?.trim();
      if (nome) set.add(nome);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [notas]);

  const cnpjPorEmpresa = useMemo(() => {
    const counts = new Map<string, Map<string, number>>();
    for (const n of notas) {
      const nome = n.empresa_emissora?.trim();
      if (!nome || !n.cnpj_emissor) continue;
      const porCnpj = counts.get(nome) ?? new Map<string, number>();
      porCnpj.set(n.cnpj_emissor, (porCnpj.get(n.cnpj_emissor) ?? 0) + 1);
      counts.set(nome, porCnpj);
    }
    const result: Record<string, string> = {};
    for (const [nome, porCnpj] of counts) {
      let best = "";
      let bestCount = 0;
      for (const [cnpj, count] of porCnpj) {
        if (count > bestCount) {
          best = cnpj;
          bestCount = count;
        }
      }
      if (best) result[nome] = best;
    }
    return result;
  }, [notas]);

  const weekBounds = useMemo(() => getWeekBounds(weekRefDate), [weekRefDate]);
  const customStartIso = useMemo(() => parseDateBRToIso(customStartInput), [customStartInput]);
  const customEndIso = useMemo(() => parseDateBRToIso(customEndInput), [customEndInput]);

  const activePeriod = useMemo<PeriodFilter>(() => {
    if (periodMode === "mensal") return { mode: "mensal", month: selectedMonth };
    if (periodMode === "semanal") {
      return { mode: "semanal", start: weekBounds.start, end: weekBounds.end };
    }
    if (periodMode === "dias") {
      return { mode: "dias", start: customStartIso, end: customEndIso };
    }
    return { mode: "todos" };
  }, [periodMode, selectedMonth, weekBounds, customStartIso, customEndIso]);

  const filtered = useMemo(() => {
    return notas.filter((n) => {
      if (empresa !== "todas" && (n.empresa_emissora?.trim() ?? "") !== empresa) {
        return false;
      }
      return matchesNotaPeriod(n, activePeriod);
    });
  }, [notas, empresa, activePeriod]);

  const isSearchActive = searchQuery.trim().length > 0;

  const nfFiltered = useMemo(() => {
    if (!isSearchActive && tipoFilter === "todos" && bancoFilterAtivo === BANCO_FILTER_TODOS) {
      return filtered;
    }
    return filtered.filter(
      (n) =>
        matchesTipoNotaFilter(n, tipoFilter) &&
        matchesBancoFilter(n, bancoFilterAtivo) &&
        (!isSearchActive || matchesNotaSearch(n, searchQuery, resolveClienteNome(n, cnpjMap).nome)),
    );
  }, [filtered, isSearchActive, searchQuery, cnpjMap, tipoFilter, bancoFilterAtivo]);

  const usoPorBanco = useMemo(() => contarUsoPorBanco(notas), [notas]);
  const bancoNomePorId = useMemo(() => new Map(bancos.map((b) => [b.id, b.nome])), [bancos]);

  // The bank shows on the row at once; the save runs in the background and is undone if it fails.
  const handleBancoChange = useCallback(
    async (notaId: string, bancoId: string | null) => {
      const lista = queryClient.getQueryData<FaturamentoNotaLista[]>(NOTAS_QUERY_KEY);
      const nota = lista?.find((n) => n.id === notaId);
      if (!nota) return;
      const anterior = nota.banco_id ?? null;
      if (anterior === bancoId) return;
      const aplicar = (valor: string | null) =>
        queryClient.setQueryData<FaturamentoNotaLista[]>(NOTAS_QUERY_KEY, (prev) =>
          prev ? prev.map((n) => (n.id === notaId ? { ...n, banco_id: valor } : n)) : prev,
        );
      await queryClient.cancelQueries({ queryKey: NOTAS_QUERY_KEY });
      aplicar(bancoId);
      try {
        const { data, error } = await db()
          .from("faturamento_notas")
          .update({ banco_id: bancoId })
          .eq("id", notaId)
          .select("id");
        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error("Você não tem permissão para alterar o banco desta nota.");
        }
        const nome = bancoId
          ? queryClient.getQueryData<Banco[]>(BANCOS_QUERY_KEY)?.find((b) => b.id === bancoId)?.nome
          : null;
        toast.success(
          nome
            ? `NF ${nota.numero_nf}: banco ${nome} salvo.`
            : bancoId
              ? `NF ${nota.numero_nf}: banco salvo.`
              : `NF ${nota.numero_nf}: banco removido.`,
          { duration: 2000 },
        );
      } catch (err) {
        aplicar(anterior);
        toast.error(err instanceof Error ? err.message : "Erro ao salvar o banco da nota.");
      }
    },
    [queryClient],
  );

  const handleCadastrarNovoBanco = useCallback(
    (notaId: string) => {
      const nota = queryClient
        .getQueryData<FaturamentoNotaLista[]>(NOTAS_QUERY_KEY)
        ?.find((n) => n.id === notaId);
      if (nota) setNovoBancoNota(nota);
    },
    [queryClient],
  );

  /** Details and editing need the files and event texts the list does not load. */
  const abrirNotaCompleta = async (
    nota: FaturamentoNotaLista,
    abrir: (completa: FaturamentoNota) => void,
  ) => {
    if (openingNotaId) return;
    setOpeningNotaId(nota.id);
    try {
      abrir(await carregarNotaCompleta(nota.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao abrir a nota fiscal.");
    } finally {
      setOpeningNotaId(null);
    }
  };

  const tableCounts = useMemo(() => {
    let faturadas = 0;
    let remessas = 0;
    let canceladas = 0;
    for (const n of nfFiltered) {
      if (isNotaCancelada(n)) canceladas += 1;
      else if (isNotaFaturada(n)) faturadas += 1;
      else remessas += 1;
    }
    return { faturadas, remessas, canceladas, todas: nfFiltered.length };
  }, [nfFiltered]);

  const displayedNotas = useMemo(() => {
    return nfFiltered
      .filter((n) => matchesNotaFilter(n, tableFilter))
      .sort((a, b) => compareNumeroNf(a, b, nfSortDir));
  }, [nfFiltered, tableFilter, nfSortDir]);

  // Only a batch of rows is drawn; any change of filter starts again from the first batch.
  useEffect(() => {
    setVisibleCount(NOTAS_POR_PAGINA);
  }, [empresa, activePeriod, tableFilter, searchQuery, tipoFilter, bancoFilterAtivo, nfSortDir]);

  const pagedNotas = useMemo(
    () => displayedNotas.slice(0, visibleCount),
    [displayedNotas, visibleCount],
  );
  const notasRestantes = displayedNotas.length - pagedNotas.length;

  const selectedVisibleNotas = useMemo(() => {
    if (selectedIds.size === 0) return [];
    return displayedNotas.filter((n) => selectedIds.has(n.id));
  }, [displayedNotas, selectedIds]);

  const hasSelection = selectedVisibleNotas.length > 0;
  const allVisibleSelected =
    displayedNotas.length > 0 && selectedVisibleNotas.length === displayedNotas.length;
  const someVisibleSelected =
    selectedVisibleNotas.length > 0 && selectedVisibleNotas.length < displayedNotas.length;

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const n of displayedNotas) next.delete(n.id);
      } else {
        for (const n of displayedNotas) next.add(n.id);
      }
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  const handleToggleCategoria = async (
    ids: string[],
    targetCategoria: typeof CATEGORIA_REMESSA_ESTOQUE | typeof CATEGORIA_VENDA_FATURAMENTO,
    isBulk = false,
  ) => {
    if (ids.length === 0) return;
    if (isBulk) {
      setBulkUpdating(true);
    } else {
      setUpdatingIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.add(id);
        return next;
      });
    }
    try {
      // Service invoices return to billing as 'Prestação de Serviços', never as a sale.
      const idSet = new Set(ids);
      const categoriaPorId = new Map<string, string>();
      for (const n of notas) {
        if (!idSet.has(n.id)) continue;
        categoriaPorId.set(
          n.id,
          targetCategoria === CATEGORIA_VENDA_FATURAMENTO
            ? categoriaFaturamentoPara(n)
            : targetCategoria,
        );
      }
      const servicoIds = ids.filter(
        (id) => categoriaPorId.get(id) === CATEGORIA_PRESTACAO_SERVICOS,
      );
      const demaisIds = ids.filter((id) => categoriaPorId.get(id) !== CATEGORIA_PRESTACAO_SERVICOS);
      if (demaisIds.length > 0) {
        const { error } = await db()
          .from("faturamento_notas")
          .update({ categoria_operacao: targetCategoria })
          .in("id", demaisIds);
        if (error) throw error;
      }
      if (servicoIds.length > 0) {
        const { error } = await db()
          .from("faturamento_notas")
          .update({ categoria_operacao: CATEGORIA_PRESTACAO_SERVICOS })
          .in("id", servicoIds);
        if (error) throw error;
      }

      queryClient.setQueryData<FaturamentoNotaLista[]>(NOTAS_QUERY_KEY, (prev) => {
        if (!prev) return prev;
        return prev.map((n) =>
          idSet.has(n.id)
            ? { ...n, categoria_operacao: categoriaPorId.get(n.id) ?? targetCategoria }
            : n,
        );
      });
      void queryClient.invalidateQueries({ queryKey: NOTAS_QUERY_KEY });
      if (isBulk) clearSelection();
      const label = targetCategoria === CATEGORIA_REMESSA_ESTOQUE ? "Remessa" : "Faturamento";
      toast.success(
        ids.length === 1
          ? `Nota movida para ${label}.`
          : `${ids.length} notas movidas para ${label}.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao atualizar categoria da nota.";
      toast.error(msg);
    } finally {
      if (isBulk) {
        setBulkUpdating(false);
      } else {
        setUpdatingIds((prev) => {
          const next = new Set(prev);
          for (const id of ids) next.delete(id);
          return next;
        });
      }
    }
  };

  const handleDeleteNota = async () => {
    const nota = deleteNota;
    if (!nota) return;
    setDeleting(true);
    try {
      const { data, error } = await db()
        .from("faturamento_notas")
        .delete()
        .eq("id", nota.id)
        .select("*");
      if (error) throw error;
      const removida = data?.[0];
      if (!removida) {
        throw new Error("Você não tem permissão para excluir esta nota.");
      }

      const paths = collectNotaStoragePaths(removida);
      if (paths.length > 0) {
        // Best effort: the invoice is already gone even when a file cannot be removed.
        await db().storage.from("faturamento-documentos").remove(paths);
      }
      await logAudit(
        "EXCLUIU",
        `faturamento_notas:${nota.numero_nf}`,
        `Exclusão permanente da NF ${nota.numero_nf} (${nota.empresa_emissora ?? "sem emissora"}).`,
      );

      queryClient.setQueryData<FaturamentoNotaLista[]>(NOTAS_QUERY_KEY, (prev) =>
        prev ? prev.filter((n) => n.id !== nota.id) : prev,
      );
      setSelectedIds((prev) => {
        if (!prev.has(nota.id)) return prev;
        const next = new Set(prev);
        next.delete(nota.id);
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: NOTAS_QUERY_KEY });
      toast.success(`NF nº ${nota.numero_nf} excluída permanentemente.`);
      setDeleteNota(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao excluir a nota fiscal.");
    } finally {
      setDeleting(false);
    }
  };

  const selectedToRemessaIds = useMemo(
    () =>
      selectedVisibleNotas.filter((n) => getQuickToggleAction(n) === "to_remessa").map((n) => n.id),
    [selectedVisibleNotas],
  );

  const selectedToFaturamentoIds = useMemo(
    () =>
      selectedVisibleNotas
        .filter((n) => getQuickToggleAction(n) === "to_faturamento")
        .map((n) => n.id),
    [selectedVisibleNotas],
  );

  const empresaNotas = useMemo(() => {
    if (empresa === "todas") return notas;
    return notas.filter((n) => (n.empresa_emissora?.trim() ?? "") === empresa);
  }, [notas, empresa]);

  const reportPeriodInfo = useMemo(() => {
    if (periodMode === "mensal") {
      const [y = 2026, m = 1] = selectedMonth.split("-").map(Number);
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return {
        start: `${selectedMonth}-01`,
        end: `${selectedMonth}-${String(lastDay).padStart(2, "0")}`,
        refYearMonth: selectedMonth,
        fileSuffix: selectedMonth,
      };
    }
    if (periodMode === "semanal") {
      return {
        start: weekBounds.start,
        end: weekBounds.end,
        refYearMonth: weekBounds.end.slice(0, 7),
        fileSuffix: `${weekBounds.start}_a_${weekBounds.end}`,
      };
    }
    if (periodMode === "dias") {
      const rawStart = customStartIso ?? customEndIso ?? today;
      const rawEnd = customEndIso ?? customStartIso ?? today;
      const [start, end] = rawStart <= rawEnd ? [rawStart, rawEnd] : [rawEnd, rawStart];
      return {
        start,
        end,
        refYearMonth: end.slice(0, 7),
        fileSuffix: start === end ? start : `${start}_a_${end}`,
      };
    }
    const dates = nfFiltered
      .map((n) => (n.data_emissao ?? n.criado_em.slice(0, 10)).slice(0, 10))
      .filter(Boolean)
      .sort();
    const start = dates[0] ?? today;
    const end = dates[dates.length - 1] ?? today;
    return {
      start,
      end,
      refYearMonth: end.slice(0, 7),
      fileSuffix: "todo-periodo",
    };
  }, [periodMode, selectedMonth, weekBounds, customStartIso, customEndIso, nfFiltered, today]);

  const emailReportData = useMemo(
    () =>
      buildEmailReportData({
        notasPeriodo: nfFiltered,
        todasNotasEmpresa: empresaNotas,
        periodStart: reportPeriodInfo.start,
        periodEnd: reportPeriodInfo.end,
        refYearMonth: reportPeriodInfo.refYearMonth,
        cnpjMap,
      }),
    [nfFiltered, empresaNotas, reportPeriodInfo, cnpjMap],
  );

  const handleDownloadXlsx = async () => {
    setExportingXlsx(true);
    try {
      await downloadFaturamentoXlsx({
        notasPeriodo: nfFiltered,
        todasNotasEmpresa: empresaNotas,
        refYearMonth: reportPeriodInfo.refYearMonth,
        fileSuffix: reportPeriodInfo.fileSuffix,
        cnpjMap,
      });
      toast.success("Planilha Excel (.xlsx) baixada com sucesso.");
    } catch {
      toast.error("Não foi possível gerar a planilha Excel.");
    } finally {
      setExportingXlsx(false);
    }
  };

  const totals = useMemo(() => {
    if (hasSelection) return summarizeFaturamento(selectedVisibleNotas);
    return summarizeFaturamento(nfFiltered);
  }, [hasSelection, selectedVisibleNotas, nfFiltered]);

  const canceladasSummary = useMemo(() => {
    if (hasSelection) return summarizeCanceladas(selectedVisibleNotas);
    return summarizeCanceladas(nfFiltered);
  }, [hasSelection, selectedVisibleNotas, nfFiltered]);

  const porCategoria = useMemo(() => {
    if (hasSelection) return summarizePorCategoria(selectedVisibleNotas);
    return summarizePorCategoria(nfFiltered);
  }, [hasSelection, selectedVisibleNotas, nfFiltered]);

  const totalsContextLabel = hasSelection
    ? `${totals.count} ${totals.count === 1 ? "nota selecionada" : "notas selecionadas"}`
    : isSearchActive
      ? `${totals.count} ${totals.count === 1 ? "nota na busca" : "notas na busca"}`
      : `${totals.count} ${totals.count === 1 ? "nota fiscal" : "notas fiscais"} no período`;

  const margemLiquida =
    totals.bruto > 0 ? ((totals.liquido / totals.bruto) * 100).toFixed(1) : "0,0";

  const taxCards = [
    { label: "ICMS (+ ST)", value: totals.icms },
    { label: "IPI", value: totals.ipi },
    { label: "PIS / COFINS", value: totals.pisCofins },
    { label: "ISS", value: totals.iss },
    { label: "IBS / CBS / IS", value: totals.ibsCbs },
  ];

  return (
    <Pagina
      sobretitulo={modulo.nome}
      modulo={modulo}
      titulo={secao.nome}
      descricao="Notas fiscais emitidas, carga tributária e valor líquido por período"
      acoes={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={exportingXlsx || notasLoading}
            onClick={handleDownloadXlsx}
            className="whitespace-nowrap"
          >
            <FileSpreadsheet className="size-icone-sm" />
            {exportingXlsx ? "Gerando Excel..." : "Baixar Excel (.xlsx)"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={notasLoading}
            onClick={() => setEmailReportOpen(true)}
            className="whitespace-nowrap"
          >
            <Mail className="size-icone-sm" /> Relatório para E-mail
          </Button>
          {canManageBancos && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={notasLoading}
              onClick={() => setNomesOpen(true)}
              className="whitespace-nowrap"
            >
              <RefreshCw className="size-icone-sm" /> Atualizar Nomes (CNPJ)
            </Button>
          )}
          {canManageBancos && (
            <Button
              type="button"
              size="sm"
              variant="destaque"
              onClick={() => setBancosOpen(true)}
              className="whitespace-nowrap"
            >
              <Landmark className="size-icone-sm" /> + Cadastrar Banco
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={() => setImportOpen(true)}
            className="whitespace-nowrap"
          >
            <Plus className="size-icone-sm" /> Importar Nota (Nota Já)
          </Button>
        </div>
      }
    >
      {/* Filtros */}
      <div className="mb-6 flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap rounded-lg border border-border bg-muted/40 p-1">
            {(
              [
                { id: "mensal", label: "Mensal" },
                { id: "semanal", label: "Semanal" },
                { id: "dias", label: "Por Dias / Período" },
                { id: "todos", label: "Todo o período" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriodMode(opt.id)}
                className={`rounded-md px-3 py-1.5 texto-body peso-medio transition-colors ${
                  periodMode === opt.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {periodMode === "mensal" && (
            <Input
              type="month"
              aria-label="Selecionar mês"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-44"
            />
          )}

          {periodMode === "semanal" && (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Semana anterior"
                onClick={() => setWeekRefDate((d) => shiftDate(d, -7))}
              >
                <ChevronLeft className="size-icone-sm" />
              </Button>
              <span className="rounded-md border border-border bg-background px-3 py-1.5 texto-body peso-medio">
                {formatDateBR(weekBounds.start)} a {formatDateBR(weekBounds.end)}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Próxima semana"
                onClick={() => setWeekRefDate((d) => shiftDate(d, 7))}
              >
                <ChevronRight className="size-icone-sm" />
              </Button>
            </div>
          )}

          {periodMode === "dias" && (
            <div className="flex flex-wrap items-center gap-2">
              <DateBrPickerInput
                label="Data inicial"
                value={customStartInput}
                onChange={setCustomStartInput}
              />
              <span className="texto-body text-muted-foreground">a</span>
              <DateBrPickerInput
                label="Data final"
                value={customEndInput}
                onChange={setCustomEndInput}
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Building2 className="size-icone-sm shrink-0 text-muted-foreground" />
          <Select value={empresa} onValueChange={setEmpresa}>
            <SelectTrigger className="w-full sm:w-64" aria-label="Filtrar por Empresa Emissora">
              <SelectValue placeholder="Todas as empresas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as empresas emissoras</SelectItem>
              {empresas.map((emp) => (
                <SelectItem key={emp} value={emp}>
                  {emp}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Cards Principais */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-border bg-card p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <p className="texto-body peso-medio text-muted-foreground">Faturamento Bruto</p>
            <span className="rounded-lg bg-secondary p-2 text-secondary-foreground">
              <DollarSign className="size-icone-sm" />
            </span>
          </div>
          <p className="mt-3 texto-h2 num">{formatBRL(totals.bruto)}</p>
          <p className="mt-1 texto-small text-muted-foreground">{totalsContextLabel}</p>
        </div>

        <div className="rounded-lg border border-border bg-card p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <p className="texto-body peso-medio text-muted-foreground">Total de Impostos</p>
            <span className="rounded-lg bg-status-aguardando-bg p-2 text-status-aguardando-fg">
              <Percent className="size-icone-sm" />
            </span>
          </div>
          <p className="mt-3 texto-h2 num">{formatBRL(totals.totalImpostos)}</p>
          <p className="mt-1 texto-small text-muted-foreground">
            {totals.bruto > 0
              ? `${((totals.totalImpostos / totals.bruto) * 100).toFixed(1).replace(".", ",")}% sobre o bruto`
              : "Sem carga tributária no período"}
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <p className="texto-body peso-medio text-muted-foreground">
              Faturamento Válido (Líquido)
            </p>
            <span className="rounded-lg bg-status-concluida-bg p-2 text-status-concluida-fg">
              <Wallet className="size-icone-sm" />
            </span>
          </div>
          <p className="mt-3 texto-h2 num">{formatBRL(totals.liquido)}</p>
          <p className="mt-1 texto-small text-muted-foreground">
            Margem líquida de {margemLiquida.replace(".", ",")}%
          </p>
        </div>

        <div className="rounded-lg border border-destructive bg-card p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <p className="texto-body peso-medio text-muted-foreground">Notas Canceladas</p>
            <span className="rounded-lg bg-status-parada-bg p-2 text-destructive">
              <Ban className="size-icone-sm" />
            </span>
          </div>
          <p className="mt-3 text-2xl peso-titulo tracking-tight text-destructive md:text-3xl">
            {formatBRL(canceladasSummary.bruto)}
          </p>
          <p className="mt-1 texto-small text-muted-foreground">
            {canceladasSummary.count}{" "}
            {canceladasSummary.count === 1 ? "nota cancelada" : "notas canceladas"} (fora da soma)
          </p>
        </div>
      </div>

      {/* Resumo por Imposto */}
      <div className="mt-4">
        <h2 className="mb-2 texto-rotulo text-muted-foreground">Resumo por Imposto</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {taxCards.map((t) => (
            <div
              key={t.label}
              className="rounded-lg border border-border bg-card px-4 py-3 shadow-sm"
            >
              <p className="texto-small peso-medio text-muted-foreground">{t.label}</p>
              <p className="mt-1 texto-h3 num">{formatBRL(t.value)}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Faturamento por Categoria */}
      {porCategoria.length > 0 && (
        <div className="mt-4 rounded-lg border border-border bg-card p-4 shadow-sm">
          <h2 className="mb-3 texto-rotulo text-muted-foreground">
            Faturamento por Categoria (Notas Válidas)
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {porCategoria.map((cat) => (
              <div
                key={cat.categoria}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate texto-body peso-medio">{cat.categoria}</p>
                  <p className="texto-small text-muted-foreground">
                    {cat.count} {cat.count === 1 ? "nota" : "notas"} · Bruto {formatBRL(cat.bruto)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="texto-body peso-titulo">{formatBRL(cat.liquido)}</p>
                  <p className="texto-small text-muted-foreground">Líquido</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabela de Notas */}
      <div className="mt-6 overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border px-4 py-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="texto-body peso-titulo">Notas Fiscais ({displayedNotas.length})</h2>
            <div
              className="inline-flex flex-wrap rounded-lg border border-border bg-muted/40 p-1"
              role="group"
              aria-label="Filtrar tipo de faturamento"
            >
              {(
                [
                  { id: "faturadas", label: "Apenas Faturadas", count: tableCounts.faturadas },
                  { id: "remessas", label: "Remessas / Retiradas", count: tableCounts.remessas },
                  { id: "canceladas", label: "Canceladas", count: tableCounts.canceladas },
                  { id: "todas", label: "Todas as Notas", count: tableCounts.todas },
                ] as const
              ).map((opt) => (
                <Button
                  key={opt.id}
                  type="button"
                  variant={tableFilter === opt.id ? "primary" : "ghost"}
                  size="sm"
                  aria-pressed={tableFilter === opt.id}
                  onClick={() => setTableFilter(opt.id)}
                  className={`rounded-md px-2.5 py-1 texto-small peso-medio transition-colors ${
                    tableFilter === opt.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label} ({opt.count})
                </Button>
              ))}
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 texto-small text-muted-foreground">
            <ArrowDownToLine className="size-icone-sm" /> Atualizado automaticamente via integração
          </span>
        </div>

        <div className="flex flex-col gap-2 border-b border-border bg-muted/20 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-icone-sm -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              aria-label="Buscar por Nº da NF ou nome do cliente"
              placeholder="Buscar por Nº da NF ou nome do cliente..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-8"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Limpar busca"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-icone-sm" />
              </button>
            )}
          </div>
          <Select value={tipoFilter} onValueChange={(v) => setTipoFilter(v as TipoNotaFilter)}>
            <SelectTrigger
              aria-label="Filtrar por tipo de nota"
              className="h-9 w-full texto-small sm:w-44"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os tipos</SelectItem>
              <SelectItem value="produto">Apenas Produtos</SelectItem>
              <SelectItem value="servico">Apenas Serviços</SelectItem>
            </SelectContent>
          </Select>
          {canManageBancos && (
            <Select value={bancoFilter} onValueChange={setBancoFilter}>
              <SelectTrigger
                aria-label="Filtrar por banco"
                className="h-9 w-full texto-small sm:w-44"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={BANCO_FILTER_TODOS}>Todos os bancos</SelectItem>
                <SelectItem value={BANCO_FILTER_SEM}>Sem banco</SelectItem>
                {bancos.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.nome}
                    {b.ativo ? "" : " (inativo)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {hasSelection && (
            <div className="flex flex-wrap items-center gap-2 texto-small">
              <span className="peso-medio text-foreground">
                {selectedVisibleNotas.length}{" "}
                {selectedVisibleNotas.length === 1 ? "nota marcada" : "notas marcadas"}
              </span>
              {selectedToRemessaIds.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={bulkUpdating}
                  onClick={() =>
                    void handleToggleCategoria(
                      selectedToRemessaIds,
                      CATEGORIA_REMESSA_ESTOQUE,
                      true,
                    )
                  }
                >
                  <ArrowLeftRight className="size-icone-sm" />
                  Mover p/ Remessa ({selectedToRemessaIds.length})
                </Button>
              )}
              {selectedToFaturamentoIds.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={bulkUpdating}
                  onClick={() =>
                    void handleToggleCategoria(
                      selectedToFaturamentoIds,
                      CATEGORIA_VENDA_FATURAMENTO,
                      true,
                    )
                  }
                >
                  <ArrowLeftRight className="size-icone-sm" />
                  Mover p/ Faturamento ({selectedToFaturamentoIds.length})
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" onClick={clearSelection}>
                Limpar seleção
              </Button>
            </div>
          )}
        </div>

        {notasLoading ? (
          <div className="p-8 text-center texto-body text-muted-foreground">
            Carregando notas de faturamento...
          </div>
        ) : notasError && notas.length === 0 ? (
          <div role="alert" className="p-8 text-center texto-body">
            <p className="peso-medio text-destructive">
              Não foi possível carregar as notas fiscais.
            </p>
            <p className="mt-1 texto-small text-muted-foreground">{notasError.message}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={notasFetching}
              onClick={() => void refetchNotas()}
            >
              {notasFetching && <Loader2 className="size-icone-sm animate-spin" />}
              Tentar novamente
            </Button>
          </div>
        ) : displayedNotas.length === 0 ? (
          <div className="p-10 text-center texto-body text-muted-foreground">
            Nenhuma nota fiscal encontrada para os filtros selecionados.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left texto-body">
                <thead className="border-b border-border bg-muted/40 texto-small uppercase text-muted-foreground">
                  <tr>
                    <th className="w-9 px-2.5 py-2.5">
                      <Checkbox
                        aria-label="Selecionar todas as notas visíveis"
                        checked={
                          allVisibleSelected ? true : someVisibleSelected ? "indeterminate" : false
                        }
                        onCheckedChange={toggleSelectAllVisible}
                      />
                    </th>
                    <th className="px-2.5 py-2.5 peso-medio">Emissão</th>
                    <th className="px-2.5 py-2.5 peso-medio">
                      <button
                        type="button"
                        onClick={() => setNfSortDir((d) => (d === "asc" ? "desc" : "asc"))}
                        aria-label={`Ordenar por número da NF (${nfSortDir === "asc" ? "crescente" : "decrescente"})`}
                        className="inline-flex items-center gap-1 uppercase hover:text-foreground"
                      >
                        NF / Série
                        {nfSortDir === "asc" ? (
                          <ArrowUp className="size-icone-sm" />
                        ) : (
                          <ArrowDown className="size-icone-sm" />
                        )}
                      </button>
                    </th>
                    <th className="px-2.5 py-2.5 peso-medio">Emitente / Destinatário</th>
                    <th className="px-2.5 py-2.5 peso-medio">Categoria</th>
                    {canManageBancos && <th className="px-2.5 py-2.5 peso-medio">Banco</th>}
                    <th className="px-2.5 py-2.5 peso-medio">Imposto</th>
                    <th className="px-2.5 py-2.5 text-right peso-medio">Valor Total</th>
                    <th className="px-2.5 py-2.5 peso-medio">Status</th>
                    <th className="px-2.5 py-2.5 text-right peso-medio">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {pagedNotas.map((nota) => {
                    const cliente = resolveClienteNome(nota, cnpjMap);
                    const faturada = isNotaFaturada(nota);
                    const cancelada = isNotaCancelada(nota);
                    const isSelected = selectedIds.has(nota.id);
                    const quickAction = getQuickToggleAction(nota);
                    const isRowUpdating = updatingIds.has(nota.id) || bulkUpdating;
                    return (
                      <tr
                        key={nota.id}
                        className={`hover:bg-muted/30 ${
                          cancelada ? "bg-status-parada-bg" : isSelected ? "bg-primary/5" : ""
                        }`}
                      >
                        <td className="px-2.5 py-2.5">
                          <Checkbox
                            aria-label={`Selecionar NF ${nota.numero_nf}`}
                            checked={isSelected}
                            onCheckedChange={() => toggleSelectRow(nota.id)}
                          />
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5">
                          <div className="peso-medio">{formatDateBR(nota.data_emissao)}</div>
                          <div className="texto-small text-muted-foreground">
                            Lanç. {formatDateTimeBR(nota.criado_em)}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void abrirNotaCompleta(nota, setDetailNota)}
                              className="peso-titulo text-left hover:underline"
                            >
                              NF {normalizarNumeroNf(nota.numero_nf)}
                              {nota.serie ? ` / ${nota.serie}` : ""}
                            </button>
                            {parseCartasCorrecao(nota.cartas_correcao).length > 0 && (
                              <span className="inline-flex items-center rounded-full bg-secondary px-1.5 py-0.5 texto-small peso-titulo leading-none text-secondary-foreground">
                                CC-e
                              </span>
                            )}
                          </div>
                          <div className="texto-small text-muted-foreground">{nota.tipo_nota}</div>
                        </td>
                        <td className="max-w-52 px-2.5 py-2.5">
                          <div className="peso-medio">{nota.empresa_emissora || "—"}</div>
                          <div
                            className="truncate texto-small text-muted-foreground"
                            title={cliente.nome}
                          >
                            Dest.: {cliente.nome}
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5">
                          <div className="peso-medio">{nota.categoria_operacao || "—"}</div>
                          <div className="texto-small text-muted-foreground">
                            {nota.cfop ? `CFOP ${nota.cfop}` : ""}
                            {nota.cfop && nota.regime_tributario ? " · " : ""}
                            {nota.regime_tributario || ""}
                          </div>
                        </td>
                        {canManageBancos && (
                          <td className="px-2.5 py-2.5">
                            <select
                              aria-label={`Banco da NF ${nota.numero_nf}`}
                              value={nota.banco_id ?? ""}
                              onChange={(e) => {
                                const valor = e.target.value;
                                if (valor === OPCAO_NOVO_BANCO) handleCadastrarNovoBanco(nota.id);
                                else void handleBancoChange(nota.id, valor || null);
                              }}
                              className={`h-8 w-40 rounded-md border border-input bg-background px-2 texto-small outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                nota.banco_id
                                  ? "peso-medio text-foreground"
                                  : "text-muted-foreground"
                              }`}
                            >
                              <option value="">
                                {nota.banco_id ? "Sem banco" : "Selecionar banco..."}
                              </option>
                              {bancosSelecionaveis(bancos, nota.banco_id).map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.nome}
                                  {b.ativo ? "" : " (inativo)"}
                                </option>
                              ))}
                              <option value={OPCAO_NOVO_BANCO}>+ Cadastrar novo banco...</option>
                            </select>
                          </td>
                        )}
                        <td className="px-2.5 py-2.5">
                          <div className="peso-medio">{resolveNomeImposto(nota)}</div>
                          <div className="texto-small text-muted-foreground">
                            {formatBRL(nota.total_impostos)}
                          </div>
                        </td>
                        <td
                          className={`whitespace-nowrap px-2.5 py-2.5 text-right peso-medio ${
                            !faturada ? "text-muted-foreground" : ""
                          }`}
                        >
                          <div className={cancelada ? "line-through" : ""}>
                            {formatBRL(nota.valor_total_nf)}
                          </div>
                          <div className="texto-small text-muted-foreground">
                            Líq. {formatBRL(nota.valor_liquido)}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5">
                          {cancelada ? (
                            <span className="inline-flex items-center rounded-full bg-status-parada-bg px-2.5 py-0.5 texto-small peso-titulo text-destructive">
                              CANCELADA
                            </span>
                          ) : faturada ? (
                            <span className="inline-flex items-center rounded-full bg-status-concluida-bg px-2.5 py-0.5 texto-small peso-titulo text-status-concluida-fg">
                              ATIVA
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-status-aguardando-bg px-2.5 py-0.5 texto-small peso-medio text-status-aguardando-fg">
                              Fora da soma
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {quickAction === "to_remessa" && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isRowUpdating}
                                onClick={() =>
                                  void handleToggleCategoria([nota.id], CATEGORIA_REMESSA_ESTOQUE)
                                }
                                className="h-7 px-2 texto-small text-muted-foreground hover:text-foreground"
                              >
                                Mover p/ Remessa
                              </Button>
                            )}
                            {quickAction === "to_faturamento" && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isRowUpdating}
                                onClick={() =>
                                  void handleToggleCategoria([nota.id], CATEGORIA_VENDA_FATURAMENTO)
                                }
                                className="h-7 px-2 texto-small text-status-concluida-fg hover:text-status-concluida-fg"
                              >
                                Mover p/ Faturamento
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={openingNotaId === nota.id}
                              onClick={() => void abrirNotaCompleta(nota, setDetailNota)}
                              aria-label={`Ver detalhes da NF ${nota.numero_nf}`}
                            >
                              {openingNotaId === nota.id ? (
                                <Loader2 className="size-icone-sm animate-spin" />
                              ) : (
                                <Eye className="size-icone-sm" />
                              )}{" "}
                              Detalhes
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              disabled={openingNotaId === nota.id}
                              onClick={() => void abrirNotaCompleta(nota, setEditNota)}
                              aria-label={`Editar NF ${nota.numero_nf}`}
                              title="Editar"
                            >
                              <Pencil className="size-icone-sm" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive hover:bg-status-parada-bg hover:text-destructive"
                              onClick={() => setDeleteNota(nota)}
                              aria-label={`Excluir NF ${nota.numero_nf}`}
                              title="Excluir"
                            >
                              <Trash2 className="size-icone-sm" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 texto-small text-muted-foreground">
              <span>
                Mostrando {pagedNotas.length} de {displayedNotas.length}{" "}
                {displayedNotas.length === 1 ? "nota" : "notas"}
              </span>
              {notasRestantes > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setVisibleCount((n) => n + NOTAS_POR_PAGINA)}
                >
                  <ArrowDownToLine className="size-icone-sm" />
                  Carregar mais {Math.min(NOTAS_POR_PAGINA, notasRestantes)}
                </Button>
              )}
            </div>
          </>
        )}
      </div>

      <ImportarNotaDialog open={importOpen} onOpenChange={setImportOpen} onSaved={refreshNotas} />

      <RelatorioEmailDialog
        open={emailReportOpen}
        onOpenChange={setEmailReportOpen}
        report={emailReportData}
      />

      <NotaDetalheDialog
        nota={detailNota}
        clienteNomeResolvido={detailNota ? resolveClienteNome(detailNota, cnpjMap).nome : ""}
        onClose={() => setDetailNota(null)}
        onDeleted={refreshNotas}
        {...(canManageBancos
          ? {
              bancoNome: detailNota?.banco_id
                ? (bancoNomePorId.get(detailNota.banco_id) ?? null)
                : null,
            }
          : {})}
        onEdit={(nota) => {
          setDetailNota(null);
          setEditNota(nota);
        }}
      />

      <EditarNotaDialog
        nota={editNota}
        empresas={empresas}
        cnpjPorEmpresa={cnpjPorEmpresa}
        bancos={canManageBancos ? bancos : undefined}
        onClose={() => setEditNota(null)}
        onSaved={refreshNotas}
      />

      {canManageBancos && (
        <NovoBancoDialog
          numeroNf={novoBancoNota?.numero_nf ?? null}
          bancos={bancos}
          onClose={() => setNovoBancoNota(null)}
          onCreated={(banco) => {
            if (novoBancoNota) void handleBancoChange(novoBancoNota.id, banco.id);
          }}
        />
      )}

      {canManageBancos && (
        <AtualizarNomesDialog
          open={nomesOpen}
          onOpenChange={setNomesOpen}
          notas={notas}
          clientesPorCnpj={cnpjMap}
          onConcluido={refreshNotas}
        />
      )}

      {canManageBancos && (
        <BancosDialog
          open={bancosOpen}
          onOpenChange={setBancosOpen}
          bancos={bancos}
          usoPorBanco={usoPorBanco}
        />
      )}

      <AlertDialog
        open={Boolean(deleteNota)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteNota(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir nota fiscal</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir permanentemente a NF nº {deleteNota?.numero_nf} de{" "}
              {deleteNota ? resolveClienteNome(deleteNota, cnpjMap).nome : ""}? Esta ação não pode
              ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={() => void handleDeleteNota()}
            >
              {deleting ? (
                <Loader2 className="size-icone-sm animate-spin" />
              ) : (
                <Trash2 className="size-icone-sm" />
              )}
              Excluir permanentemente
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Pagina>
  );
}
