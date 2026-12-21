/**
 * Porte de S1 /ficha-f8/$id — Ficha técnica F8 (detalhe da Pré-Impressão).
 * Mudanças: Excluir apaga só a F8 (não a S.O.D.); Aprovar/Reprovar da visão do
 * cliente gravam a decisão; QR gerado no navegador com link de token longo.
 */
import { liberadosF8 } from "@/lib/s1/item-approval";
import { clientDisplayName } from "@/lib/s1/client-mapping";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  CircleCheck,
  Download,
  FileUp,
  Hourglass,
  Upload,
  X,
  ZoomIn,
  ChevronRight,
  Copy,
  GripVertical,
  Package,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";

import { useServerFn } from "@tanstack/react-start";
import { getRequestFn, updateRequestF8Fn } from "@/lib/s1/requests.functions";
import { excluirF8Fn, linkPublicoF8Fn } from "@/lib/s1/producao.functions";
import { decisaoInternaArteFn } from "@/lib/s1/aprovacoes.functions";
import { qrDataUrl } from "@/lib/s1/qr";
import type { FinishingId } from "@/lib/s1/pricing";
import type { PropsDetalhe } from "@/telas/registro";
import { Checkbox, ConfirmDelete, F8StatusBadge, caminhoFicha } from "./ui";
import {
  formatSodId,
  getEngineeringComponents,
  type F8Doc,
  type PackagingRequest,
} from "@/lib/s1/requests";

import { resolveSwatch, searchPantonePalette } from "@/lib/s1/pantone";
import { parseF8Csv, splitDims, F8_CSV_SESSION_KEY, type F8CsvRow } from "@/lib/s1/f8-csv";
import { supabase } from "@/lib/supabase/client";
import logo from "@/assets/formapack-logo.png";
import { instrucaoConjugada } from "@/lib/s1/f8-conjugada";
import { AprovacaoArteButton } from "./AprovacaoArte";
import { useQuery } from "@tanstack/react-query";
import { acabamentosQuery, buildF8AcabamentoGroups, normAcabamento } from "@/lib/s1/acabamentos";

import {
  MODELO_OPTIONS,
  FECHAMENTO_OPTIONS,
  IMPRESSAO_OPTIONS,
  REFERENCIA_COR_OPTIONS,
  LADOS_OPTIONS,
  normalizeLados,
  ACOPLAMENTO_PARANA,
  ACOPLAMENTO_ESPESSURAS,
  ACABAMENTO_GROUPS,
  HOT_OPTIONS,
  CORDAO_OPTIONS,
  HOTSTAMPING_COR_OPTIONS,
  type ArtSlot,
  LEGENDAS_PADRAO,
  type F8ColorState,
  type F8FormState,
  type F8Revisao,
  type F8Produto,
  DEFAULT_ITEM_ID,
  keyOf,
  produtoIdOf,
  compName,
  sanitizeCompName,
  STATUS_PRODUCAO_OPTIONS,
  EMPTY_F8,
  slugifyKey,
  sanitizeFileName,
  isDuplex,
  buildSwatches,
  tintasList,
  modelLabel,
  materialLabel,
  FINISHING_ID_TO_F8,
  isFaceAcabamento,
  withVersoSuffix,
  appendVersoLine,
  sanitizeAcabamentos,
  readSodExtras,
  appendSodLines,
  hotstampingBadgeLabel,
  mapFinishings,
  deriveFechamento,
  deriveModeloOption,
  signAsset,
  NOVA_LEGENDA_COR,
  SWATCH_PADRAO,
} from "@/lib/s1/f8-ficha";

export default function FichaF8({ id }: PropsDetalhe) {
  const busca = useLocation({ select: (l) => l.search as Record<string, unknown> });
  const isClient = busca["mode"] === "client" || busca["view"] === "client";
  const navigate = useNavigate();
  const fetchRequest = useServerFn(getRequestFn);
  const saveF8 = useServerFn(updateRequestF8Fn);
  const [saving, setSaving] = useState(false);
  const excluirF8 = useServerFn(excluirF8Fn);
  const decidirArte = useServerFn(decisaoInternaArteFn);
  const linkPublico = useServerFn(linkPublicoF8Fn);
  const [tokenPublico, setTokenPublico] = useState<string | null>(null);
  const [decidindo, setDecidindo] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  async function handleDeleteFicha() {
    try {
      await excluirF8({ data: { id } });
      toast.success("Ficha F8 excluída com sucesso");
      navigate({ href: "/producao/pre-impressao" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao excluir a ficha.");
    }
  }

  const [request, setRequest] = useState<PackagingRequest | null>(null);
  const [loading, setLoading] = useState(true);

  /** Estrutura em cascata: produtos (embalagens da SOD) → componentes. */
  const [produtos, setProdutos] = useState<F8Produto[]>([
    { itemId: DEFAULT_ITEM_ID, nome: "Produto", comps: ["Principal"] },
  ]);
  const [activeComp, setActiveComp] = useState<string>(keyOf(DEFAULT_ITEM_ID, "Principal"));
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  /** Arrastar e soltar: embalagem (Nível 1) e componente (Nível 2) em movimento. */
  const [dragProduto, setDragProduto] = useState<string | null>(null);
  const [dragComp, setDragComp] = useState<{ itemId: string; index: number } | null>(null);
  /** Um formulário F8 por chave produto::componente. */
  const [forms, setForms] = useState<Record<string, F8FormState>>({
    [keyOf(DEFAULT_ITEM_ID, "Principal")]: EMPTY_F8,
  });
  /** Previews de arte por chave produto::componente. */
  const [previews, setPreviews] = useState<
    Record<
      string,
      {
        frente: string | null;
        verso: string | null;
        suporte?: string | null;
        desenho?: string | null;
        ferramental?: string | null;
        /** URL do arquivo original (PDF/imagem) para download. */
        frenteOrig?: string | null;
        versoOrig?: string | null;
        suporteOrig?: string | null;
        desenhoOrig?: string | null;
        ferramentalOrig?: string | null;
      }
    >
  >({});
  /** Arte ampliada no modal de zoom. */
  const [zoomArt, setZoomArt] = useState<{ url: string; titulo: string } | null>(null);
  /** Modal de replicação de especificações técnicas entre produtos. */
  const [replicarOpen, setReplicarOpen] = useState(false);
  const [replicarAlvos, setReplicarAlvos] = useState<string[]>([]);
  const [replicarGrupos, setReplicarGrupos] = useState({
    substrato: true,
    impressao: true,
    acabamentos: true,
    artes: false,
  });

  /** Edição inline do nome de um componente (chave em edição). */
  const [editingComp, setEditingComp] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const allKeys = useMemo(
    () => produtos.flatMap((p) => p.comps.map((c) => keyOf(p.itemId, c))),
    [produtos],
  );
  const activeProduto =
    produtos.find((p) => p.comps.some((c) => keyOf(p.itemId, c) === activeComp)) ?? produtos[0]!;
  const activeCompName = compName(activeComp);

  function startRename(key: string) {
    setEditingComp(key);
    setEditingName(compName(key));
  }
  function commitRename() {
    if (editingComp) renameComponente(editingComp, editingName);
    setEditingComp(null);
  }

  const form = forms[activeComp] ?? EMPTY_F8;
  const { data: catalogoAcabamentos = [] } = useQuery(acabamentosQuery(true));
  const acabamentoGroups = useMemo(
    () =>
      buildF8AcabamentoGroups(ACABAMENTO_GROUPS, catalogoAcabamentos, (a) =>
        a.codigo ? (FINISHING_ID_TO_F8[a.codigo as FinishingId] ?? a.nome) : a.nome,
      ),
    [catalogoAcabamentos],
  );
  const previewUrl = previews[activeComp]?.frente ?? null;
  const previewUrlVerso = previews[activeComp]?.verso ?? null;
  const previewUrlSuporte = previews[activeComp]?.suporte ?? null;
  const duplex = isDuplex(form.ladosImpressao);
  /** PG 02 (Ferramentais) ativa quando há arquivo técnico ou acabamento especial. */
  const hasPg2 = !!form.ferramentalPath || !!form.desenhoTecnicoPath;

  const revisoes = form.revisoes ?? [];
  const ultimaRevisao = revisoes.length ? revisoes[revisoes.length - 1]! : null;
  const revNumero = ultimaRevisao?.num || "REV 00";
  const revData = ultimaRevisao?.data || "";

  function setForm(updater: (prev: F8FormState) => F8FormState) {
    setForms((all) => ({ ...all, [activeComp]: updater(all[activeComp] ?? EMPTY_F8) }));
  }

  /** Componente concluído = arte final anexada + ficha técnica preenchida */
  function isCompConcluido(key: string) {
    const f = forms[key];
    if (!f) return false;
    const temArte = Boolean(f.artAssetPath);
    const temFicha =
      Boolean(f.substratoReal) &&
      Boolean(f.tipoImpressao) &&
      Boolean(f.formatoFechadoX || f.formatoAbertoX);
    return temArte && temFicha;
  }

  /** Produto concluído só quando TODOS os componentes internos estão concluídos. */
  function isProdutoConcluido(p: F8Produto) {
    return p.comps.length > 0 && p.comps.every((c) => isCompConcluido(keyOf(p.itemId, c)));
  }

  const concluidosCount = allKeys.filter((k) => isCompConcluido(k)).length;

  function selectComp(key: string) {
    setActiveComp(key);
    setExpanded((prev) => ({ ...prev, [produtoIdOf(key)]: true }));
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function addComponente(itemId: string) {
    const alvo = produtos.find((p) => p.itemId === itemId);
    if (!alvo) return;
    const sugestao = `#${alvo.comps.length + 1} Componente`;
    const input =
      typeof window !== "undefined"
        ? window.prompt(
            `Nome do novo componente para "${alvo.nome}" (ex: Tampa e Base, Berço, Divisória):`,
            sugestao,
          )
        : sugestao;
    if (input === null) return;
    let nome = sanitizeCompName(input) || sugestao;
    if (alvo.comps.includes(nome)) {
      let n = 2;
      while (alvo.comps.includes(`${nome} (${n})`)) n++;
      nome = `${nome} (${n})`;
    }
    const novaKey = keyOf(itemId, nome);
    setProdutos((prev) =>
      prev.map((p) => (p.itemId === itemId ? { ...p, comps: [...p.comps, nome] } : p)),
    );
    setForms((all) => ({
      ...all,
      [novaKey]: { ...EMPTY_F8, produto: alvo.nome, statusProducao: form.statusProducao },
    }));
    setPreviews((all) => ({ ...all, [novaKey]: { frente: null, verso: null } }));
    selectComp(novaKey);
  }

  /** Renomeia um componente dentro do seu produto, preservando forms/previews. */
  function renameComponente(key: string, bruto: string) {
    const novo = sanitizeCompName(bruto);
    const antigo = compName(key);
    const itemId = produtoIdOf(key);
    if (!novo || novo === antigo) return;
    const alvo = produtos.find((p) => p.itemId === itemId);
    if (!alvo) return;
    if (alvo.comps.includes(novo)) {
      toast.error("Já existe um componente com esse nome neste produto.");
      return;
    }
    const novaKey = keyOf(itemId, novo);
    setProdutos((prev) =>
      prev.map((p) =>
        p.itemId === itemId ? { ...p, comps: p.comps.map((c) => (c === antigo ? novo : c)) } : p,
      ),
    );
    setForms((all) => {
      const next: typeof all = {};
      for (const [k, val] of Object.entries(all)) next[k === key ? novaKey : k] = val;
      return next;
    });
    setPreviews((all) => {
      const next: typeof all = {};
      for (const [k, val] of Object.entries(all)) next[k === key ? novaKey : k] = val;
      return next;
    });
    setActiveComp((cur) => (cur === key ? novaKey : cur));
  }

  function removeComponente(key: string) {
    const itemId = produtoIdOf(key);
    const nome = compName(key);
    const alvo = produtos.find((p) => p.itemId === itemId);
    if (!alvo || alvo.comps.length <= 1) {
      toast.error("Cada produto precisa ter ao menos um componente.");
      return;
    }
    if (typeof window !== "undefined" && !window.confirm(`Remover o componente "${nome}"?`)) return;
    const restantes = alvo.comps.filter((c) => c !== nome);
    setProdutos((prev) => prev.map((p) => (p.itemId === itemId ? { ...p, comps: restantes } : p)));
    setForms((all) => {
      const next = { ...all };
      delete next[key];
      return next;
    });
    setPreviews((all) => {
      const next = { ...all };
      delete next[key];
      return next;
    });
    if (activeComp === key) selectComp(keyOf(itemId, restantes[0]!));
  }

  /** Reordena as embalagens (Nível 1) e persiste a nova sequência. */
  function moveProduto(fromId: string, toId: string) {
    if (fromId === toId) return;
    const from = produtos.findIndex((p) => p.itemId === fromId);
    const to = produtos.findIndex((p) => p.itemId === toId);
    if (from < 0 || to < 0) return;
    const next = [...produtos];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved!);
    setProdutos(next);
    void handleSaveFicha(undefined, next);
  }

  /** Reordena os componentes dentro de uma mesma embalagem (Nível 2). */
  function moveComponente(itemId: string, from: number, to: number) {
    if (from === to) return;
    const next = produtos.map((p) => {
      if (p.itemId !== itemId) return p;
      const comps = [...p.comps];
      if (from < 0 || to < 0 || from >= comps.length || to >= comps.length) return p;
      const [moved] = comps.splice(from, 1);
      comps.splice(to, 0, moved!);
      return { ...p, comps };
    });
    setProdutos(next);
    void handleSaveFicha(undefined, next);
  }

  /** NÍVEL 1 — cria uma nova embalagem/produto com o componente padrão "Principal". */
  function addProduto() {
    const sugestao = `Produto ${produtos.length + 1}`;
    const input =
      typeof window !== "undefined"
        ? window.prompt(
            'Nome do novo produto / embalagem (ex: "Cartucho 15ml", "Caixa Rígida", "Luva Externa"):',
            sugestao,
          )
        : sugestao;
    if (input === null) return;
    const nome = input.trim() || sugestao;
    const itemId = `produto-manual-${Math.random().toString(36).slice(2, 8)}-${Date.now()
      .toString(36)
      .slice(-4)}`;
    const compPadrao = "Principal";
    const novaKey = keyOf(itemId, compPadrao);
    setProdutos((prev) => [...prev, { itemId, nome, comps: [compPadrao] }]);
    setForms((all) => ({
      ...all,
      [novaKey]: { ...EMPTY_F8, produto: nome, statusProducao: form.statusProducao },
    }));
    setPreviews((all) => ({ ...all, [novaKey]: { frente: null, verso: null } }));
    const nextProdutos = [...produtos, { itemId, nome, comps: [compPadrao] }];
    const nextForms = {
      ...forms,
      [novaKey]: { ...EMPTY_F8, produto: nome, statusProducao: form.statusProducao },
    };
    setExpanded({ [itemId]: true });
    selectComp(novaKey);
    // Persiste imediatamente o novo produto + componente "Principal" no banco.
    void handleSaveFicha(nextForms, nextProdutos, { structural: true });
  }

  /** Clique no card do produto: ativa o produto, seleciona o 1º componente e foca o acordeão. */
  function selectProduto(p: F8Produto, aberto: boolean, temAtivo: boolean) {
    if (temAtivo) {
      setExpanded((prev) => ({ ...prev, [p.itemId]: !aberto }));
      return;
    }
    const first = p.comps[0];
    if (first) setActiveComp(keyOf(p.itemId, first));
    setExpanded({ [p.itemId]: true });
  }

  /** Remove uma embalagem inteira (só quando houver mais de uma). */
  function removeProduto(itemId: string) {
    if (produtos.length <= 1) {
      toast.error("A ficha precisa ter ao menos uma embalagem.");
      return;
    }
    const alvo = produtos.find((p) => p.itemId === itemId);
    if (!alvo) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Remover o produto "${alvo.nome}" e todos os seus componentes?`)
    )
      return;
    const chaves = new Set(alvo.comps.map((c) => keyOf(itemId, c)));
    const restantes = produtos.filter((p) => p.itemId !== itemId);
    setProdutos(restantes);
    setForms((all) => {
      const next = { ...all };
      for (const k of chaves) delete next[k];
      return next;
    });
    setPreviews((all) => {
      const next = { ...all };
      for (const k of chaves) delete next[k];
      return next;
    });
    if (chaves.has(activeComp)) {
      const primeiro = restantes[0]!;
      selectComp(keyOf(primeiro.itemId, primeiro.comps[0] ?? "Principal"));
    }
  }

  /** Renomeia um produto/embalagem inteiro. */
  function renameProduto(itemId: string) {
    const alvo = produtos.find((p) => p.itemId === itemId);
    if (!alvo || typeof window === "undefined") return;
    const input = window.prompt("Nome do produto / embalagem:", alvo.nome);
    if (input === null) return;
    const nome = input.trim();
    if (!nome || nome === alvo.nome) return;
    setProdutos((prev) => prev.map((p) => (p.itemId === itemId ? { ...p, nome } : p)));
    setForms((all) => {
      const next = { ...all };
      for (const c of alvo.comps) {
        const k = keyOf(itemId, c);
        if (next[k]) next[k] = { ...next[k]!, produto: nome };
      }
      return next;
    });
  }

  /** Abre o modal de replicação a partir de um produto de origem. */
  function openReplicar(itemId?: string) {
    const origem = itemId ?? activeProduto.itemId;
    if (origem !== produtoIdOf(activeComp)) {
      const alvo = produtos.find((p) => p.itemId === origem);
      if (alvo) setActiveComp(keyOf(origem, alvo.comps[0] ?? "Principal"));
    }
    if (produtos.length <= 1) {
      toast.error("Adicione outra embalagem para replicar as especificações.");
      return;
    }
    setReplicarAlvos([]);
    setReplicarOpen(true);
  }

  /** Copia os grupos de campos selecionados do form de origem para o destino. */
  function mergeReplicado(origem: F8FormState, destino: F8FormState): F8FormState {
    let next = { ...destino };
    if (replicarGrupos.substrato) {
      next = {
        ...next,
        substratoReal: origem.substratoReal,
        formatoAbertoX: origem.formatoAbertoX,
        formatoAbertoY: origem.formatoAbertoY,
        formatoFechadoX: origem.formatoFechadoX,
        formatoFechadoY: origem.formatoFechadoY,
        formatoFechadoZ: origem.formatoFechadoZ,
        facaFormatoLargura: origem.facaFormatoLargura,
        facaFormatoAltura: origem.facaFormatoAltura,
        facaRefileLargura: origem.facaRefileLargura,
        facaRefileAltura: origem.facaRefileAltura,
        aproveitamento: origem.aproveitamento,
        codigoFaca: origem.codigoFaca,
        faca_existente: origem.faca_existente === true,
        desenhoTecnicoPath: origem.desenhoTecnicoPath,
      };
    }
    if (replicarGrupos.impressao) {
      next = {
        ...next,
        tipoImpressao: origem.tipoImpressao,
        ladosImpressao: origem.ladosImpressao,
        referenciaCor: origem.referenciaCor,
        frente: JSON.parse(JSON.stringify(origem.frente)) as F8ColorState,
        verso: JSON.parse(JSON.stringify(origem.verso)) as F8ColorState,
      };
    }
    if (replicarGrupos.acabamentos) {
      next = {
        ...next,
        acabamentos: [...origem.acabamentos],
        hotstampingCores: [...origem.hotstampingCores],
        hotstampingOutro: origem.hotstampingOutro,
        acoplamentoParanaEspessura: origem.acoplamentoParanaEspessura,
        acoplamentoParanaOutra: origem.acoplamentoParanaOutra,
        acabamentosObs: origem.acabamentosObs,
      };
    }
    if (replicarGrupos.artes) {
      next = {
        ...next,
        artproLink: origem.artproLink,
        artAssetPath: origem.artAssetPath,
        artVersoPath: origem.artVersoPath,
        artSuportePath: origem.artSuportePath,
        ferramentalPath: origem.ferramentalPath,
      };
    }
    return next;
  }

  /** Aplica a replicação nos produtos marcados e salva tudo no banco. */
  async function aplicarReplicacao() {
    const origemKey = activeComp;
    const origem = forms[origemKey] ?? EMPTY_F8;
    const algumGrupo = Object.values(replicarGrupos).some(Boolean);
    if (!replicarAlvos.length) {
      toast.error("Selecione ao menos um produto de destino.");
      return;
    }
    if (!algumGrupo) {
      toast.error("Selecione ao menos um grupo de informações para replicar.");
      return;
    }
    const alvoIds = new Set(replicarAlvos);
    const nextForms: Record<string, F8FormState> = { ...forms };
    const chavesArte: string[] = [];
    for (const p of produtos) {
      if (!alvoIds.has(p.itemId)) continue;
      for (const c of p.comps) {
        const k = keyOf(p.itemId, c);
        if (k === origemKey) continue;
        nextForms[k] = mergeReplicado(origem, nextForms[k] ?? { ...EMPTY_F8, produto: p.nome });
        if (replicarGrupos.artes) chavesArte.push(k);
      }
    }
    setForms(nextForms);
    if (chavesArte.length) {
      setPreviews((all) => {
        const base = all[origemKey] ?? { frente: null, verso: null };
        const next = { ...all };
        for (const k of chavesArte) next[k] = { ...base };
        return next;
      });
    }
    setReplicarOpen(false);
    await handleSaveFicha(nextForms);
    toast.success(
      `Especificações técnicas replicadas com sucesso para ${replicarAlvos.length} produto(s)!`,
    );
  }

  function addRevisao() {
    setForm((prev) => {
      const list = prev.revisoes ?? [];
      const next = String(list.length).padStart(2, "0");
      return {
        ...prev,
        revisoes: [
          ...list,
          { data: new Date().toISOString().slice(0, 10), num: `REV ${next}`, descricao: "" },
        ],
      };
    });
  }

  function updateRevisao(i: number, patch: Partial<F8Revisao>) {
    setForm((prev) => ({
      ...prev,
      revisoes: (prev.revisoes ?? []).map((r, idx) => (idx === i ? { ...r, ...patch } : r)),
    }));
  }

  function removeRevisao(i: number) {
    setForm((prev) => ({
      ...prev,
      revisoes: (prev.revisoes ?? []).filter((_, idx) => idx !== i),
    }));
  }

  const [pantoneInput, setPantoneInput] = useState("");
  const [approvalNote, setApprovalNote] = useState("");
  const [uploadingArt, setUploadingArt] = useState<ArtSlot | null>(null);
  const [dragOver, setDragOver] = useState<ArtSlot | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputVersoRef = useRef<HTMLInputElement>(null);
  const fileInputSuporteRef = useRef<HTMLInputElement>(null);
  const fileInputDesenhoRef = useRef<HTMLInputElement>(null);
  const fileInputFerramentalRef = useRef<HTMLInputElement>(null);
  const fileInputCsvRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLoading(true);
    fetchRequest({ data: { id } })
      .then(async (r) => {
        setRequest(r);
        const saved = r.f8;
        const itens = liberadosF8(Array.isArray(r.items) ? r.items : []);

        // ---- 1. Estrutura em cascata: um nó por embalagem da SOD ----
        const savedProdutos = (saved as { produtos?: F8Produto[] } | undefined)?.produtos;
        const legacyFlat =
          !savedProdutos?.length &&
          !!saved?.componentes?.length &&
          saved.componentes.every((c) => !c.includes("::"));

        const estrutura: F8Produto[] = itens.length
          ? itens.map((it, i) => {
              const itemId = it.itemId || `produto-${i + 1}`;
              const nome = `#${i + 1} ${it.nomeProduto || modelLabel(it.modelId) || "Embalagem"}`;
              const salvo = savedProdutos?.find((p) => p.itemId === itemId);
              if (salvo?.comps?.length)
                return { itemId, nome: salvo.nome || nome, comps: salvo.comps };
              if (legacyFlat && i === 0) return { itemId, nome, comps: saved!.componentes };
              const nomes = getEngineeringComponents(it.engineering)
                .map((c) => c.nome?.trim())
                .filter(Boolean) as string[];
              return {
                itemId,
                nome,
                comps: nomes.length ? Array.from(new Set(nomes)) : ["Principal"],
              };
            })
          : [];
        // Produtos criados na própria F8 (ex.: fichas manuais) não existem na SOD — mantém todos os salvos.
        for (const sp of savedProdutos ?? []) {
          if (sp?.itemId && sp.comps?.length && !estrutura.some((e) => e.itemId === sp.itemId)) {
            estrutura.push({ itemId: sp.itemId, nome: sp.nome || "Produto", comps: sp.comps });
          }
        }
        if (!estrutura.length)
          estrutura.push({ itemId: DEFAULT_ITEM_ID, nome: "Produto", comps: ["Principal"] });

        setProdutos(estrutura);
        setExpanded({});
        const primeiraKey = keyOf(estrutura[0]!.itemId, estrutura[0]!.comps[0]!);
        setActiveComp(primeiraKey);

        // ---- 2. Formulários salvos (migrando chaves antigas quando preciso) ----
        const savedFormsRaw = (saved?.forms ?? {}) as unknown as Record<string, F8FormState>;
        const savedForms: Record<string, F8FormState> = {};
        for (const [k, v] of Object.entries(savedFormsRaw)) {
          savedForms[k.includes("::") ? k : keyOf(estrutura[0]!.itemId, k)] = {
            ...EMPTY_F8,
            ...v,
            acabamentos: sanitizeAcabamentos(v.acabamentos ?? []),
          };
        }
        if (Object.keys(savedForms).length) {
          const { artDisplayUrl } = await import("@/lib/s1/pdf-preview");
          const entries = await Promise.all(
            Object.entries(savedForms).map(async ([k, f]) => {
              const frenteOrig = f.artAssetPath ? await signAsset(f.artAssetPath) : null;
              const versoOrig = f.artVersoPath ? await signAsset(f.artVersoPath) : null;
              const suporteOrig = f.artSuportePath ? await signAsset(f.artSuportePath) : null;
              const desenhoOrig = f.desenhoTecnicoPath
                ? await signAsset(f.desenhoTecnicoPath)
                : null;
              const ferramentalOrig = f.ferramentalPath ? await signAsset(f.ferramentalPath) : null;
              const frente = await artDisplayUrl(frenteOrig);
              const verso = await artDisplayUrl(versoOrig);
              const suporte = await artDisplayUrl(suporteOrig);
              const desenho = await artDisplayUrl(desenhoOrig);
              const ferramental = await artDisplayUrl(ferramentalOrig);
              return [
                k,
                {
                  frente,
                  verso,
                  suporte,
                  desenho,
                  ferramental,
                  frenteOrig,
                  versoOrig,
                  suporteOrig,
                  desenhoOrig,
                  ferramentalOrig,
                },
              ] as const;
            }),
          );
          setPreviews((prev) => ({ ...prev, ...Object.fromEntries(entries) }));
        }

        // ---- 3. Defaults vindos da SOD para CADA embalagem/componente ----
        setForms(() => {
          const next: Record<string, F8FormState> = { ...savedForms };
          estrutura.forEach((p, i) => {
            const item = itens[i];
            if (!item) {
              p.comps.forEach((c) => {
                const k = keyOf(p.itemId, c);
                next[k] = next[k] ?? { ...EMPTY_F8 };
              });
              return;
            }
            const { acabamentos: mappedAcab, hotCores } = mapFinishings(
              (item.finishings ?? []) as FinishingId[],
              readSodExtras(item).corHot,
            );
            const fechamentoFromSod = deriveFechamento(item.modelId);
            const modeloFromSod = deriveModeloOption(item.modelId);
            const coresStr = item.cores ?? "";
            const ladosFromSod = normalizeLados(coresStr);
            const impressaoFromSod = ladosFromSod === "Sem impressão" ? "Sem impressão" : "Offset";
            const pantoneMatches = (coresStr.match(/\b\d{2,4}\s?[CcUu]\b/g) ?? []).map((x) =>
              x.toUpperCase(),
            );
            const comps = getEngineeringComponents(item.engineering);
            const sodExtras = readSodExtras(item);
            const versoAcab = mapFinishings(
              ((item as { finishingsVerso?: FinishingId[] }).finishingsVerso ??
                []) as FinishingId[],
            ).acabamentos.filter(isFaceAcabamento);
            const substrato = item.papelEspecialDetalhe?.trim()
              ? `${materialLabel(item.material)} — ${item.papelEspecialDetalhe.trim()}`
              : materialLabel(item.material);

            p.comps.forEach((nomeComp) => {
              const k = keyOf(p.itemId, nomeComp);
              const prev = next[k] ?? EMPTY_F8;
              const comp = comps.find((c) => c.nome?.trim() === nomeComp);
              next[k] = {
                ...prev,
                produto: prev.produto || item.nomeProduto || "",
                representante: prev.representante || r.client.representante || "",
                modeloEmbalagem: prev.modeloEmbalagem || modeloFromSod,
                fechamento: prev.fechamento || fechamentoFromSod,
                substratoReal:
                  prev.substratoReal ||
                  (comp?.papelEspecialDetalhe?.trim()
                    ? `${materialLabel(item.material)} — ${comp.papelEspecialDetalhe.trim()}`
                    : substrato),
                aproveitamento:
                  prev.aproveitamento || comp?.aproveitamento?.trim() || item.aproveitamento || "",
                codigoFaca: prev.codigoFaca || comp?.codigoFaca?.trim() || "",
                faca_existente: savedForms[k]?.faca_existente ?? comp?.faca_existente ?? false,
                // Herança automática do desenho técnico cadastrado na SOD.
                desenhoTecnicoPath:
                  prev.desenhoTecnicoPath ||
                  comp?.desenhoTecnicoPath ||
                  item.engineering?.desenhoTecnicoPath ||
                  "",
                tipoImpressao: prev.tipoImpressao || impressaoFromSod,
                ladosImpressao: prev.ladosImpressao || ladosFromSod,
                frente: {
                  ...prev.frente,
                  cromia: prev.frente.cromia || /^[34]x/i.test(ladosFromSod),
                  pantoneAtivo: prev.frente.pantoneAtivo || pantoneMatches.length > 0,
                  pantoneList: prev.frente.pantoneList.length
                    ? prev.frente.pantoneList
                    : pantoneMatches,
                },
                formatoFechadoX: prev.formatoFechadoX || (item.width ? String(item.width) : ""),
                formatoFechadoY: prev.formatoFechadoY || (item.height ? String(item.height) : ""),
                formatoFechadoZ: prev.formatoFechadoZ || (item.length ? String(item.length) : ""),
                acabamentos: sanitizeAcabamentos([...prev.acabamentos, ...mappedAcab]),
                acabamentosVerso: Array.from(
                  new Set([...(prev.acabamentosVerso ?? []), ...versoAcab]),
                ),
                hotstampingCores: hotCores.length ? hotCores : prev.hotstampingCores,
                hotstampingOutro:
                  hotCores[0] === "Outro" && sodExtras.corHot
                    ? sodExtras.corHot
                    : prev.hotstampingOutro,
                corHotstamping: sodExtras.corHot || prev.corHotstamping,
                formatoHotRelevo: prev.formatoHotRelevo || sodExtras.formatoHot,
                especificacaoCordao: prev.especificacaoCordao || sodExtras.cordao,
                observacoesGerais: appendVersoLine(
                  appendSodLines(prev.observacoesGerais, sodExtras),
                  versoAcab,
                ),
                statusProducao: prev.statusProducao || saved?.statusF8 || "Aguardando Fechamento",
              };
            });
          });
          return next;
        });
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : "Falha ao carregar SOD."))
      .finally(() => setLoading(false));
  }, [id, fetchRequest]);

  /** Assina previews de desenho/ferramental herdados ou recém-preenchidos. */
  useEffect(() => {
    let ativo = true;
    void (async () => {
      const { artDisplayUrl } = await import("@/lib/s1/pdf-preview");
      for (const [k, f] of Object.entries(forms)) {
        for (const slot of ["desenho", "ferramental"] as const) {
          const path = slot === "desenho" ? f.desenhoTecnicoPath : f.ferramentalPath;
          if (!path) continue;
          if (previews[k]?.[slot]) continue;
          const orig = await signAsset(path);
          const display = await artDisplayUrl(orig);
          if (!ativo || !display) continue;
          setPreviews((prev) => ({
            ...prev,
            [k]: {
              ...(prev[k] ?? { frente: null, verso: null }),
              [slot]: display,
              [`${slot}Orig`]: orig,
            },
          }));
        }
      }
    })();
    return () => {
      ativo = false;
    };
  }, [forms, previews]);

  const clientShareUrl = useMemo(
    () =>
      typeof window !== "undefined"
        ? `${window.location.origin}${caminhoFicha(id, "client")}`
        : caminhoFicha(id, "client"),
    [id],
  );

  // Link público do QR (token longo, plano §4). Só na visão interna.
  useEffect(() => {
    if (isClient) return;
    linkPublico({ data: { id } })
      .then((r) => setTokenPublico(r.token))
      .catch(() => setTokenPublico(null));
  }, [id, isClient, linkPublico]);

  /**
   * URL pública do Visualizador de Chão de Fábrica (sem login), granular:
   * aponta para o produto e componente indicados pela chave.
   */
  const factoryUrlFor = useCallback(
    (key: string) => {
      const item = produtos.findIndex((p) => p.itemId === produtoIdOf(key));
      const comp = produtos[item]?.comps.indexOf(compName(key)) ?? -1;
      const origem = typeof window !== "undefined" ? window.location.origin : "";
      const codigo = encodeURIComponent(tokenPublico ?? id);
      const busca = item >= 0 && comp >= 0 ? `?item=${item}&component=${comp}` : "";
      return `${origem}/f8-view/${codigo}${busca}`;
    },
    [id, produtos, tokenPublico],
  );

  const factoryUrl = useMemo(() => factoryUrlFor(activeComp), [factoryUrlFor, activeComp]);

  const [qrSrc, setQrSrc] = useState<string>("");
  useEffect(() => {
    let vivo = true;
    void qrDataUrl(factoryUrl, 160).then((u) => {
      if (vivo) setQrSrc(u);
    });
    return () => {
      vivo = false;
    };
  }, [factoryUrl]);

  function handleCopyClientLink() {
    navigator.clipboard
      .writeText(clientShareUrl)
      .then(() => toast.success("Link de aprovação (cliente) copiado!"))
      .catch(() => toast.error("Não foi possível copiar o link."));
  }

  function toggleView() {
    void navigate({ href: caminhoFicha(id, isClient ? undefined : "client") });
  }

  function updateField<K extends keyof F8FormState>(key: K, value: F8FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  /** Preenche o formulário ativo com os dados de uma linha de CSV. */
  function applyCsvRow(row: F8CsvRow) {
    const ab = splitDims(row.formatoAberto);
    const fe = splitDims(row.formatoFechado);
    setForm((prev) => ({
      ...prev,
      produto: row.produto || prev.produto,
      substratoReal: row.substrato || prev.substratoReal,
      formatoAbertoX: ab[0] ?? prev.formatoAbertoX,
      formatoAbertoY: ab[1] ?? prev.formatoAbertoY,
      formatoFechadoX: fe[0] ?? prev.formatoFechadoX,
      formatoFechadoY: fe[1] ?? prev.formatoFechadoY,
      formatoFechadoZ: fe[2] ?? prev.formatoFechadoZ,
      codigoFaca: row.codigoFaca || prev.codigoFaca,
      aproveitamento: row.aproveitamento || prev.aproveitamento,
      tipoImpressao: row.tipoImpressao || prev.tipoImpressao,
      ladosImpressao: normalizeLados(row.lados ?? "") || prev.ladosImpressao,
      frente: row.pantones?.length
        ? { ...prev.frente, pantoneAtivo: true, pantoneList: row.pantones }
        : prev.frente,
    }));
  }

  // Aplica dados de CSV enviados pelo Dashboard F8 (criação manual).
  const csvApplied = useRef(false);
  useEffect(() => {
    if (csvApplied.current || !activeComp) return;
    const raw = sessionStorage.getItem(F8_CSV_SESSION_KEY);
    if (!raw) return;
    csvApplied.current = true;
    sessionStorage.removeItem(F8_CSV_SESSION_KEY);
    try {
      applyCsvRow(JSON.parse(raw) as F8CsvRow);
      toast.success("Dados do CSV aplicados à ficha.");
    } catch {
      /* ignora payload inválido */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeComp]);

  async function handleCsvFile(file: File) {
    try {
      const rows = parseF8Csv(await file.text());
      const row = rows[0];
      if (!row) {
        toast.error("Nenhum dado encontrado no arquivo.");
        return;
      }
      applyCsvRow(row);
      toast.success("Dados importados do CSV.");
    } catch {
      toast.error("Não foi possível ler o arquivo CSV.");
    }
  }
  function toggleAcabamentoVerso(name: string) {
    setForm((prev) => {
      const list = prev.acabamentosVerso ?? [];
      return {
        ...prev,
        acabamentosVerso: list.includes(name) ? list.filter((a) => a !== name) : [...list, name],
      };
    });
  }
  function toggleAcabamento(name: string) {
    const existente = form.acabamentos.find((a) => normAcabamento(a) === normAcabamento(name));
    if (existente && existente !== name) {
      setForm((prev) => ({
        ...prev,
        acabamentos: prev.acabamentos.filter((a) => a !== existente),
      }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      acabamentos: prev.acabamentos.includes(name)
        ? prev.acabamentos.filter((a) => a !== name)
        : [...prev.acabamentos, name],
    }));
  }
  function toggleHotCor(name: string) {
    setForm((prev) => ({
      ...prev,
      hotstampingCores: prev.hotstampingCores.includes(name)
        ? prev.hotstampingCores.filter((c) => c !== name)
        : [...prev.hotstampingCores, name],
    }));
  }
  function updateColor(lado: "frente" | "verso", patch: Partial<F8ColorState>) {
    setForm((prev) => ({ ...prev, [lado]: { ...prev[lado], ...patch } }));
  }
  function toggleCmyk(lado: "frente" | "verso", k: keyof F8ColorState["cmyk"]) {
    setForm((prev) => ({
      ...prev,
      [lado]: { ...prev[lado], cmyk: { ...prev[lado].cmyk, [k]: !prev[lado].cmyk[k] } },
    }));
  }
  function addPantone(lado: "frente" | "verso", selectedValue?: string) {
    const val = (selectedValue ?? pantoneInput).trim().toUpperCase();
    if (!val) return;
    setForm((prev) =>
      prev[lado].pantoneList.includes(val)
        ? prev
        : { ...prev, [lado]: { ...prev[lado], pantoneList: [...prev[lado].pantoneList, val] } },
    );
    setPantoneInput("");
  }
  function removePantone(lado: "frente" | "verso", p: string) {
    setForm((prev) => ({
      ...prev,
      [lado]: { ...prev[lado], pantoneList: prev[lado].pantoneList.filter((x) => x !== p) },
    }));
  }

  function handleArtRemove(lado: ArtSlot) {
    const fieldBySlot = {
      frente: "artAssetPath",
      verso: "artVersoPath",
      suporte: "artSuportePath",
      desenho: "desenhoTecnicoPath",
      ferramental: "ferramentalPath",
    } as const;
    updateField(fieldBySlot[lado], "");
    const comp = activeComp;
    setPreviews((prev) => ({
      ...prev,
      [comp]: {
        ...(prev[comp] ?? { frente: null, verso: null }),
        [lado]: null,
        [`${lado}Orig`]: null,
      },
    }));
    toast.success("Anexo removido — clique em Salvar para confirmar");
  }

  async function handleArtUpload(file: File, lado: ArtSlot = "frente") {
    if (!file) return;
    setUploadingArt(lado);
    try {
      const safe = sanitizeFileName(file.name);
      const compKey = slugifyKey(activeComp) || "componente";
      const path = `f8/${slugifyKey(id)}/${compKey}-${lado}-${Date.now()}-${safe}`;

      const { error } = await supabase()
        .storage.from("system-assets")
        .upload(path, file, {
          cacheControl: "3600",
          upsert: true,
          contentType: file.type || undefined,
        });
      if (error) throw error;
      const { data, error: signErr } = await supabase()
        .storage.from("system-assets")
        .createSignedUrl(path, 3600);
      if (signErr || !data?.signedUrl) throw signErr ?? new Error("Falha ao assinar URL");
      const comp = activeComp;
      const { artDisplayFromFile } = await import("@/lib/s1/pdf-preview");
      const display = await artDisplayFromFile(file, data.signedUrl);
      setPreviews((prev) => ({
        ...prev,
        [comp]: {
          ...(prev[comp] ?? { frente: null, verso: null }),
          [lado]: display,
          [`${lado}Orig`]: data.signedUrl,
        },
      }));
      const fieldBySlot = {
        frente: "artAssetPath",
        verso: "artVersoPath",
        suporte: "artSuportePath",
        desenho: "desenhoTecnicoPath",
        ferramental: "ferramentalPath",
      } as const;
      updateField(fieldBySlot[lado], path);

      toast.success(`Arte (${lado}) enviada e disponível no preview.`);

      // Desmembramento automático de PDF multipáginas (apenas na Frente)
      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      if (lado === "frente" && isPdf) {
        const { pdfNumPages, pdfPageToPngFile } = await import("@/lib/s1/pdf-preview");
        const n = await pdfNumPages(file);
        const base = file.name.replace(/\.pdf$/i, "");
        const umLado = form.ladosImpressao === "Frente";
        if (n === 2 && umLado) {
          const ferr = await pdfPageToPngFile(file, 2, `${base}_pg2_ferramental.png`);
          if (ferr) await handleArtUpload(ferr, "ferramental");
          toast.info(
            "PDF de 2 páginas detectado em item de 1 Lado! Página 1 atribuída à Frente e Página 2 aos Ferramentais.",
          );
        } else if (n >= 2) {
          const verso = await pdfPageToPngFile(file, 2, `${base}_pg2_verso.png`);
          if (verso) await handleArtUpload(verso, "verso");
          if (n >= 3) {
            const ferr = await pdfPageToPngFile(file, 3, `${base}_pg3_ferramental.png`);
            if (ferr) await handleArtUpload(ferr, "ferramental");
          }
          toast.info(
            n >= 3
              ? `PDF de ${n} páginas detectado! Página 1 atribuída à Frente, Página 2 ao Verso e Página 3 aos Ferramentais.`
              : "PDF de 2 páginas detectado! Página 1 atribuída à Frente e Página 2 ao Verso.",
          );
        }
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao enviar arte.");
    } finally {
      setUploadingArt(null);
    }
  }

  /** Garante uma sessão válida (auto-refresh silencioso) antes de gravar. */
  async function ensureSession() {
    const { data } = await supabase().auth.getSession();
    const exp = data.session?.expires_at ? data.session.expires_at * 1000 : 0;
    if (!data.session || exp - Date.now() < 60_000) {
      const { data: refreshed, error } = await supabase().auth.refreshSession();
      if (error || !refreshed.session) {
        throw new Error("Sessão expirada. Faça login novamente para salvar.");
      }
    }
  }

  async function handleSaveFicha(
    overrideForms?: Record<string, F8FormState>,
    overrideProdutos?: F8Produto[],
    opts?: { structural?: boolean },
  ) {
    if (saving && !opts?.structural) return;
    const activeForms = overrideForms ?? forms;
    const activeProdutos = overrideProdutos ?? produtos;
    const referenciaPendente = Object.entries(activeForms).find(
      ([, f]) => !/sem\s*impress/i.test(f.tipoImpressao) && !f.referenciaCor?.trim(),
    );
    if (referenciaPendente && !opts?.structural) {
      setActiveComp(referenciaPendente[0]);
      toast.error(
        `Preencha a Referência de Cor do componente “${compName(referenciaPendente[0])}”.`,
      );
      return;
    }
    setSaving(true);
    const statusHeader = activeForms[activeComp]?.statusProducao ?? form.statusProducao;

    // Estrutura limpa: produtos (embalagens) e componentes como arrays JSON puros,
    // com nomes livres de IDs internos e um formulário por chave produto::componente.
    const produtosLimpos = activeProdutos.map((p) => ({
      itemId: String(p.itemId),
      nome: String(p.nome ?? "").trim(),
      comps: (p.comps ?? []).map((c) => sanitizeCompName(c)).filter(Boolean),
    }));
    const chavesValidas = produtosLimpos.flatMap((p) => p.comps.map((c) => keyOf(p.itemId, c)));
    const formsLimpos: Record<string, F8FormState> = {};
    for (const k of chavesValidas) {
      const f = activeForms[k];
      if (f)
        formsLimpos[k] = request?.isConjugada
          ? {
              ...f,
              observacoesGerais: [
                instrucaoConjugada(request.itensConjugados ?? []),
                ...f.observacoesGerais
                  .split("\n")
                  .filter((line) => !line.startsWith("CONJUGADO -")),
              ].join("\n"),
            }
          : f;
    }
    const payload = {
      id,
      f8: {
        componentes: chavesValidas,
        produtos: produtosLimpos,
        forms: formsLimpos,
        statusF8: statusHeader,
        updatedAt: new Date().toISOString(),
      },
      statusF8: statusHeader,
    };

    try {
      // Serialização defensiva: remove undefined/refs e garante JSON puro.
      const clean = JSON.parse(JSON.stringify(payload)) as typeof payload;
      console.log("Payload F8 enviado:", clean);
      await ensureSession();
      await saveF8({
        data: {
          id: clean.id,
          f8: clean.f8 as unknown as F8Doc,
          statusF8: clean.statusF8,
        },
      });
      const fresh = await fetchRequest({ data: { id } });
      setRequest(fresh);
      setSavedAt(new Date());
      if (opts?.structural) toast.success("Produto salvo no banco ✓");
      else
        toast.success(
          request?.origemRegistro === "F8_MANUAL"
            ? "Ficha F8 Manual salva com sucesso!"
            : "Ficha F8 salva com sucesso!",
        );
    } catch (e) {
      const detalhe =
        e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
      console.error("[F8] Falha ao salvar:", e);
      toast.error(`Erro ao salvar: ${detalhe}`, { duration: 8000 });
    } finally {
      setSaving(false);
    }
  }

  async function registrarDecisao(status: "aprovado" | "reprovado") {
    if (status === "reprovado" && !approvalNote.trim()) {
      toast.error("Descreva o motivo da reprovação no campo de comentários.");
      return;
    }
    const f = forms[activeComp] ?? EMPTY_F8;
    const ultima = (f.revisoes ?? [])[(f.revisoes ?? []).length - 1];
    setDecidindo(true);
    try {
      await decidirArte({
        data: {
          requestId: id,
          formKey: activeComp,
          produto: f.produto || activeCompName,
          revisao: ultima?.num || "REV 00",
          status,
          comentario: approvalNote.trim(),
        },
      });
      toast.success(
        status === "aprovado"
          ? "Arte aprovada! Equipe Formapack notificada."
          : "Reprovação registrada. PCP irá revisar.",
      );
      setApprovalNote("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível registrar a decisão.");
    } finally {
      setDecidindo(false);
    }
  }
  function handleApprove() {
    void registrarDecisao("aprovado");
  }
  function handleReject() {
    void registrarDecisao("reprovado");
  }

  const inputCls =
    "w-full rounded-lg border border-border bg-card px-3 py-2 texto-body peso-medio text-foreground shadow-sm transition focus:border-foreground focus:outline-none focus:ring-2 focus:ring-foreground/10";
  const labelCls =
    "mb-1 block texto-small peso-medio uppercase tracking-wide text-muted-foreground";
  const cardCls = "rounded-lg border border-border bg-card p-5 shadow-sm";
  const cardTitleCls = "mb-4 flex items-center gap-2 texto-body peso-titulo text-foreground";
  const cardBadgeCls =
    "inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary texto-small peso-titulo text-primary-foreground";

  const [exporting, setExporting] = useState(false);
  const [formatoConjugadaPdf, setFormatoConjugadaPdf] = useState<"A3" | "A4">("A3");
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);

  async function buildPdfData(nome: string) {
    const f = forms[nome] ?? EMPTY_F8;
    const p = previews[nome] ?? { frente: null, verso: null, suporte: null, desenho: null };
    const dup = isDuplex(f.ladosImpressao);
    return {
      sodId: id,
      isConjugada: request?.isConjugada,
      tituloConjugacao: request?.tituloConjugacao,
      itensConjugados: request?.itensConjugados,
      maquinaImpressao: f.maquinaImpressao,
      formatoPdf: formatoConjugadaPdf,
      cliente: clientDisplayName(request?.client),
      emissao: request?.createdAt ?? "",
      produto: f.produto,
      representante: f.representante,
      modeloEmbalagem: f.modeloEmbalagem,
      fechamento: f.fechamento,
      substratoReal: f.substratoReal,
      aproveitamento: f.aproveitamento,
      codigoFaca: f.codigoFaca,
      faca_existente: f.faca_existente === true,
      formatoAbertoX: f.formatoAbertoX,
      formatoAbertoY: f.formatoAbertoY,
      formatoFechadoX: f.formatoFechadoX,
      formatoFechadoY: f.formatoFechadoY,
      formatoFechadoZ: f.formatoFechadoZ,
      facaFormatoLargura: f.facaFormatoLargura,
      facaFormatoAltura: f.facaFormatoAltura,
      facaRefileLargura: f.facaRefileLargura,
      facaRefileAltura: f.facaRefileAltura,
      tipoImpressao: f.tipoImpressao,
      ladosImpressao: f.ladosImpressao,
      referenciaCor: f.referenciaCor ?? "",
      duplex: dup,
      frente: {
        ...f.frente,
        tintasEspeciais: tintasList(f.frente),
        swatches: buildSwatches(f.frente),
      },
      verso: {
        ...f.verso,
        tintasEspeciais: tintasList(f.verso),
        swatches: buildSwatches(f.verso),
      },
      acabamentos: withVersoSuffix(sanitizeAcabamentos(f.acabamentos), f.acabamentosVerso).map(
        (a) =>
          a === ACOPLAMENTO_PARANA && f.acoplamentoParanaEspessura
            ? `${a} — ${
                f.acoplamentoParanaEspessura === "Outra espessura"
                  ? f.acoplamentoParanaOutra || "Outra espessura"
                  : f.acoplamentoParanaEspessura
              }`
            : a,
      ),
      hotstampingCores: f.hotstampingCores,
      hotstampingOutro: f.hotstampingOutro,
      corHotstamping: f.corHotstamping ?? "",
      formatoHotRelevo: f.formatoHotRelevo ?? "",
      especificacaoCordao: f.especificacaoCordao ?? "",
      acabamentosObs: f.acabamentosObs,
      observacoesGerais: request?.isConjugada
        ? [
            instrucaoConjugada(request.itensConjugados ?? []),
            ...f.observacoesGerais.split("\n").filter((line) => !line.startsWith("CONJUGADO -")),
          ].join("\n")
        : f.observacoesGerais,
      necessitaMockup: request?.items?.some((it) => it.necessitaMockup) ?? false,
      componentes: (produtos.find((p) => p.itemId === produtoIdOf(nome))?.comps ?? []).map((c) => ({
        nome: c,
        ativo: keyOf(produtoIdOf(nome), c) === nome,
      })),
      componenteAtivo: compName(nome),

      artproLink: f.artproLink,
      statusProducao: f.statusProducao,
      revisoes: f.revisoes ?? [],
      revNumero: (f.revisoes ?? []).length
        ? f.revisoes[f.revisoes.length - 1]!.num || "REV 00"
        : "REV 00",
      revData: (f.revisoes ?? []).length ? f.revisoes[f.revisoes.length - 1]!.data || "" : "",

      artFrenteUrl: p.frente,
      artVersoUrl: dup ? p.verso : null,
      artSuporteUrl: p.suporte ?? null,
      desenhoTecnicoUrl: p.desenho ?? null,
      ferramentalUrl: p.ferramental ?? null,
      hasFerramentalPage: !!f.ferramentalPath || !!f.desenhoTecnicoPath,
      legendas: (f.legendas ?? LEGENDAS_PADRAO).filter((l) => l.label.trim()),
      qrUrl: await qrDataUrl(factoryUrlFor(nome), 240),
      qrTarget: factoryUrlFor(nome),
      logoUrl: logo,
    };
  }

  async function handleExportPdf(lote = false) {
    if (exporting) return;
    const chavesExportadas = lote ? allKeys : [activeComp];
    const referenciaPendente = chavesExportadas.find((key) => {
      const ficha = forms[key] ?? EMPTY_F8;
      return !/sem\s*impress/i.test(ficha.tipoImpressao) && !ficha.referenciaCor?.trim();
    });
    if (referenciaPendente) {
      setActiveComp(referenciaPendente);
      toast.error(
        `Preencha a Referência de Cor do componente “${compName(referenciaPendente)}” antes de exportar.`,
      );
      return;
    }
    setExporting(true);
    const t = toast.loading(lote ? "Gerando lote de fichas..." : "Gerando PDF (SRA3)...");
    try {
      if (!lote) {
        const { generateF8Pdf } = await import("@/lib/s1/f8-pdf");
        await generateF8Pdf([await buildPdfData(activeComp)]);
        toast.success("PDF gerado com sucesso!", { id: t });
        return;
      }

      const { buildF8PdfBlob } = await import("@/lib/s1/f8-pdf");
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      const total = allKeys.length;
      setBatchProgress({ done: 0, total });

      const usados = new Set<string>();
      for (let i = 0; i < total; i++) {
        const nome = allKeys[i]!;
        const { name, blob } = await buildF8PdfBlob((await buildPdfData(nome)) as never);
        let finalName = name;
        let n = 2;
        while (usados.has(finalName)) finalName = name.replace(/\.pdf$/i, `_${n++}.pdf`);
        usados.add(finalName);
        zip.file(finalName, blob);
        setBatchProgress({ done: i + 1, total });
        toast.loading(`Gerando ${i + 1}/${total} fichas...`, { id: t });
      }

      const zipBlob = await zip.generateAsync({ type: "blob" });
      const cliente =
        clientDisplayName(request?.client, "CLIENTE")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-zA-Z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .toUpperCase() || "CLIENTE";
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `F8_LOTE_${id}_${cliente}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);

      toast.success(`Lote de ${total} fichas técnicas exportado com sucesso!`, { id: t });
    } catch (e) {
      console.error("[F8] erro ao gerar PDF", e);
      toast.error(e instanceof Error ? e.message : "Falha ao gerar PDF.", { id: t });
    } finally {
      setBatchProgress(null);
      setExporting(false);
    }
  }

  return (
    <>
      <style>{`[data-ficha-view="client"] .internal-only { display: none !important; }`}</style>

      <div
        data-ficha-view={isClient ? "client" : "internal"}
        className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8"
      >
        {/* ============== HEADER FIXO ============== */}
        <div className="sticky top-0 z-30 -mx-4 mb-6 border-b border-border/80 bg-muted/95 px-4 py-3 shadow-sm backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="texto-codigo texto-small uppercase tracking-wider text-muted-foreground">
                  {formatSodId(id)}
                </span>
                <F8StatusBadge status={form.statusProducao} />
                <span className="rounded-full border border-border bg-card px-2 py-0.5 texto-codigo texto-small peso-titulo uppercase tracking-wider text-muted-foreground">
                  {hasPg2 ? "F8 - PG 01 / 02" : "F8 - PG 01 / 01"}
                </span>
              </div>
              <div className="truncate texto-body peso-titulo text-foreground">
                {request ? clientDisplayName(request.client, "—") : "Carregando..."}
              </div>
              {request?.isConjugada && (
                <div className="mt-2 max-w-xl break-words border border-border bg-muted px-3 py-1 texto-body peso-titulo text-foreground">
                  {request.tituloConjugacao}
                </div>
              )}
              <div className="mt-0.5 flex flex-wrap items-center gap-3 texto-small peso-medio uppercase tracking-wide text-muted-foreground">
                <span>
                  Última revisão:{" "}
                  <span className="text-foreground">
                    {revData ? new Date(`${revData}T00:00:00`).toLocaleDateString("pt-BR") : "—"}
                  </span>
                </span>
                <span>
                  Nº revisão: <span className="text-foreground">{revNumero}</span>
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => navigate({ href: "/producao/pre-impressao" })}
                className="internal-only rounded-lg border border-border px-3 py-1.5 texto-small peso-medio text-muted-foreground transition hover:bg-muted"
              >
                <ArrowLeft aria-hidden className="mr-1 inline size-icone-sm" />
                Voltar
              </button>
              <button
                onClick={() => setConfirmDeleteOpen(true)}
                className="internal-only rounded-lg border border-destructive px-3 py-1.5 texto-small peso-medio text-destructive transition hover:bg-status-parada-bg"
              >
                Excluir Ficha
              </button>
              <ConfirmDelete
                open={confirmDeleteOpen}
                onOpenChange={setConfirmDeleteOpen}
                onConfirm={handleDeleteFicha}
                title="Excluir Ficha F8"
                description="Deseja realmente excluir esta Ficha F8? Os dados técnicos da ficha serão removidos; a S.O.D. de origem e o pedido continuam (a ficha manual, sem S.O.D., é apagada por inteiro)."
                confirmLabel="Sim, excluir"
              />
              <div className="flex items-center rounded-full border border-border bg-muted p-0.5 texto-small peso-medio">
                <button
                  onClick={() => !isClient || toggleView()}
                  className={`rounded-full px-3 py-1 transition ${
                    !isClient
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Interno
                </button>
                <button
                  onClick={() => isClient || toggleView()}
                  className={`rounded-full px-3 py-1 transition ${
                    isClient
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Cliente
                </button>
              </div>
              <select
                value={form.statusProducao}
                disabled={isClient}
                onChange={(e) => {
                  const next = {
                    ...forms,
                    [activeComp]: { ...form, statusProducao: e.target.value },
                  };
                  setForms(next);
                  void handleSaveFicha(next);
                }}
                className="internal-only rounded-lg border border-border bg-card px-3 py-1.5 texto-small peso-medio text-foreground shadow-sm outline-none transition focus:border-foreground"
                aria-label="Status da Ficha F8"
              >
                {STATUS_PRODUCAO_OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
              <input
                ref={fileInputCsvRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleCsvFile(f);
                  e.target.value = "";
                }}
              />
              <button
                onClick={() => fileInputCsvRef.current?.click()}
                title="Importar dados técnicos de um arquivo CSV"
                className="internal-only rounded-lg border border-border bg-card px-3 py-1.5 texto-small peso-medio text-muted-foreground transition hover:bg-muted"
              >
                <FileUp aria-hidden className="mr-1 inline size-icone-sm" />
                Importar Dados via CSV
              </button>
              {request?.isConjugada && (
                <select
                  aria-label="Formato do PDF conjugado"
                  className="rounded-md border border-input bg-background px-2 py-1.5 texto-body text-foreground"
                  value={formatoConjugadaPdf}
                  onChange={(e) => setFormatoConjugadaPdf(e.target.value === "A4" ? "A4" : "A3")}
                >
                  <option>A3</option>
                  <option>A4</option>
                </select>
              )}
              <button
                onClick={() => void handleExportPdf(false)}
                disabled={exporting}
                title="Exportar Ficha em PDF (Super A3 / SRA3 480×330mm)"
                className="internal-only rounded-lg bg-status-concluida px-3 py-1.5 texto-small peso-medio text-primary-foreground transition hover:bg-status-concluida disabled:opacity-60"
              >
                {exporting ? "Gerando PDF..." : "Exportar PDF"}
              </button>
              {request && (
                <AprovacaoArteButton
                  requestId={request.id}
                  formKey={activeComp}
                  produto={form.produto || activeProduto.nome || activeCompName}
                  revisao={revNumero}
                />
              )}
              {allKeys.length > 1 && (
                <button
                  onClick={() => void handleExportPdf(true)}
                  disabled={exporting}
                  title="Exportar lote com todos os produtos e componentes da SOD"
                  className="internal-only inline-flex items-center gap-1.5 rounded-lg border border-status-concluida px-3 py-1.5 texto-small peso-medio text-status-concluida-fg transition hover:bg-status-concluida-bg disabled:opacity-60"
                >
                  {batchProgress ? (
                    <>
                      <span className="h-3 w-3 animate-spin rounded-full border-2 border-status-concluida border-t-transparent" />
                      ⏳ Gerando {batchProgress.done}/{batchProgress.total} Fichas...
                    </>
                  ) : (
                    `Exportar Lote (${allKeys.length})`
                  )}
                </button>
              )}

              <button
                onClick={handleCopyClientLink}
                className="internal-only rounded-lg bg-primary px-3 py-1.5 texto-small peso-medio text-primary-foreground transition hover:brightness-110"
              >
                Compartilhar Link
              </button>
            </div>
          </div>
        </div>

        {loading && (
          <div
            className="grid animate-pulse gap-6 lg:grid-cols-[16.875rem_minmax(0,1fr)]"
            aria-label="Carregando ficha"
          >
            <div className="space-y-3 rounded-lg border border-border bg-card p-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-10 rounded-lg bg-muted" />
              ))}
            </div>
            <div className="space-y-4">
              <div className="h-24 rounded-lg bg-muted" />
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-48 rounded-lg bg-muted" />
              ))}
            </div>
          </div>
        )}

        {!loading && request && (
          <div className="grid items-start gap-6 lg:grid-cols-[16.875rem_minmax(0,1fr)]">
            {/* ===== SIDEBAR EM CASCATA: PRODUTOS → COMPONENTES ===== */}
            <aside className="lg:sticky lg:top-28 lg:z-20">
              <div className="max-h-[75vh] overflow-y-auto rounded-lg border border-border bg-card p-3 shadow-md">
                <div className="mb-2 px-1">
                  <p className="texto-small peso-medio uppercase tracking-wide text-muted-foreground">
                    Embalagens ({produtos.length})
                  </p>
                  <p className="mt-0.5 texto-small peso-medio text-muted-foreground">
                    {concluidosCount}/{allKeys.length} componentes concluídos
                  </p>
                  <button
                    onClick={addProduto}
                    title="Criar uma nova embalagem completa (Nível 1)"
                    className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-2 py-2 texto-small peso-titulo text-primary-foreground shadow-sm transition hover:bg-primary-hover"
                  >
                    <Plus className="h-3.5 w-3.5" /> Adicionar Novo Produto
                  </button>
                </div>

                <nav className="flex flex-col gap-2">
                  {produtos.map((p, pi) => {
                    const aberto = expanded[p.itemId] === true;
                    const prodDone = isProdutoConcluido(p);
                    const feitos = p.comps.filter((c) =>
                      isCompConcluido(keyOf(p.itemId, c)),
                    ).length;
                    const temAtivo = produtoIdOf(activeComp) === p.itemId;
                    return (
                      <div
                        key={p.itemId}
                        onDragOver={(e) => {
                          if (dragProduto) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          if (!dragProduto) return;
                          e.preventDefault();
                          moveProduto(dragProduto, p.itemId);
                          setDragProduto(null);
                        }}
                        className={`rounded-lg transition ${
                          dragProduto === p.itemId
                            ? "border border-primary opacity-60"
                            : temAtivo
                              ? "border-2 border-primary bg-muted shadow-sm"
                              : "border border-border bg-card"
                        }`}
                      >
                        {/* NÍVEL 1 — PRODUTO */}
                        <div
                          className={`group/prod flex flex-col gap-1 rounded-t-lg px-2.5 py-2 transition ${
                            prodDone
                              ? "bg-status-concluida-bg text-status-concluida-fg"
                              : temAtivo
                                ? "bg-muted text-primary"
                                : "bg-card text-muted-foreground"
                          }`}
                        >
                          {/* Linha superior: arraste + ícone + nome completo (quebra suave) */}
                          <div className="flex w-full items-start gap-1.5">
                            <span
                              draggable
                              onDragStart={() => setDragProduto(p.itemId)}
                              onDragEnd={() => setDragProduto(null)}
                              title="Arraste para reordenar a embalagem"
                              aria-label={`Reordenar ${p.nome}`}
                              className="mt-0.5 flex-shrink-0 cursor-grab rounded-sm p-0.5 text-muted-foreground transition hover:text-muted-foreground active:cursor-grabbing"
                            >
                              <GripVertical className="h-3.5 w-3.5" />
                            </span>
                            <button
                              onClick={() => selectProduto(p, aberto, temAtivo)}
                              onDoubleClick={() => renameProduto(p.itemId)}
                              className="flex min-w-0 flex-1 items-start gap-2 text-left"
                              title={p.nome}
                            >
                              {aberto ? (
                                <ChevronDown className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                              ) : (
                                <ChevronRight className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                              )}
                              <Package className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                              <span className="min-w-0 flex-1 break-words texto-body peso-medio leading-snug text-foreground">
                                <span className="mr-1 text-muted-foreground">#{pi + 1}</span>
                                {p.nome}
                                {temAtivo && (
                                  <span className="ml-1.5 inline-block rounded-full bg-primary px-1.5 py-0.5 align-middle texto-small peso-titulo uppercase tracking-wide text-primary-foreground">
                                    Editando
                                  </span>
                                )}
                              </span>
                            </button>
                          </div>

                          {/* Linha inferior: progresso + ações */}
                          <div className="flex items-center justify-end gap-1">
                            <span
                              className={`mr-auto flex-shrink-0 rounded-full px-1.5 py-0.5 texto-small peso-titulo ${
                                prodDone
                                  ? "bg-status-concluida text-primary-foreground"
                                  : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {prodDone ? (
                                <CircleCheck
                                  aria-label="Concluído"
                                  className="inline size-icone-sm text-status-concluida-fg"
                                />
                              ) : (
                                <Hourglass
                                  aria-label="Pendente"
                                  className="inline size-icone-sm text-status-setup-fg"
                                />
                              )}{" "}
                              {feitos}/{p.comps.length}
                            </span>
                            {produtos.length > 1 && (
                              <button
                                onClick={() => openReplicar(p.itemId)}
                                title={`Replicar especificações de ${p.nome}`}
                                aria-label={`Replicar especificações de ${p.nome}`}
                                className="flex-shrink-0 rounded-lg p-1.5 text-muted-foreground transition hover:bg-card hover:text-primary"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => renameProduto(p.itemId)}
                              title={`Renomear ${p.nome}`}
                              aria-label={`Renomear ${p.nome}`}
                              className="flex-shrink-0 rounded-lg p-1.5 text-muted-foreground transition hover:bg-card hover:text-muted-foreground"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {produtos.length > 1 && (
                              <button
                                onClick={() => removeProduto(p.itemId)}
                                title={`Remover ${p.nome}`}
                                aria-label={`Remover ${p.nome}`}
                                className="flex-shrink-0 rounded-lg p-1.5 text-muted-foreground transition hover:bg-status-parada-bg hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* NÍVEL 2 — COMPONENTES */}
                        {aberto && (
                          <div className="flex flex-col gap-1.5 border-t border-border p-2">
                            {p.comps.map((c, i) => {
                              const k = keyOf(p.itemId, c);
                              const ativo = k === activeComp;
                              const done = isCompConcluido(k);
                              const cls = ativo
                                ? "bg-primary text-primary-foreground ring-2 ring-primary/20"
                                : done
                                  ? "bg-status-concluida text-primary-foreground hover:bg-status-concluida"
                                  : "bg-card border border-border text-muted-foreground hover:bg-muted";
                              if (editingComp === k) {
                                return (
                                  <input
                                    key={k}
                                    autoFocus
                                    value={editingName}
                                    onChange={(e) => setEditingName(e.target.value)}
                                    onBlur={commitRename}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") commitRename();
                                      if (e.key === "Escape") setEditingComp(null);
                                    }}
                                    className="w-full rounded-lg border border-primary px-3 py-2 texto-small peso-medio text-foreground outline-none"
                                  />
                                );
                              }
                              return (
                                <div
                                  key={k}
                                  onDragOver={(e) => {
                                    if (dragComp?.itemId === p.itemId) e.preventDefault();
                                  }}
                                  onDrop={(e) => {
                                    if (dragComp?.itemId !== p.itemId) return;
                                    e.preventDefault();
                                    moveComponente(p.itemId, dragComp.index, i);
                                    setDragComp(null);
                                  }}
                                  className={`group flex items-center gap-1 rounded-lg transition ${
                                    dragComp?.itemId === p.itemId && dragComp.index === i
                                      ? "opacity-60 ring-1 ring-primary"
                                      : ""
                                  }`}
                                >
                                  <span
                                    draggable
                                    onDragStart={() => setDragComp({ itemId: p.itemId, index: i })}
                                    onDragEnd={() => setDragComp(null)}
                                    title="Arraste para reordenar o componente"
                                    aria-label={`Reordenar ${c}`}
                                    className="flex-shrink-0 cursor-grab rounded-sm p-0.5 text-muted-foreground transition hover:text-muted-foreground active:cursor-grabbing"
                                  >
                                    <GripVertical className="h-3.5 w-3.5" />
                                  </span>
                                  <button
                                    onClick={() => selectComp(k)}
                                    onDoubleClick={() => startRename(k)}
                                    className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left texto-small peso-medio transition ${cls}`}
                                    title={
                                      done ? "Componente concluído" : "Aguardando preenchimento"
                                    }
                                  >
                                    <span className="opacity-70">#{i + 1}</span>
                                    <span className="min-w-0 flex-1 break-words">{c}</span>
                                    <span aria-hidden>
                                      {done ? (
                                        <Check className="inline size-icone-sm" />
                                      ) : (
                                        <Hourglass className="inline size-icone-sm" />
                                      )}
                                    </span>
                                  </button>
                                  <button
                                    onClick={() => startRename(k)}
                                    title="Renomear componente"
                                    aria-label={`Renomear ${c}`}
                                    className="flex-shrink-0 rounded-lg p-1.5 text-muted-foreground opacity-0 transition hover:bg-muted hover:text-muted-foreground focus:opacity-100 group-hover:opacity-100"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  {p.comps.length > 1 && (
                                    <button
                                      onClick={() => removeComponente(k)}
                                      title="Remover componente"
                                      aria-label={`Remover ${c}`}
                                      className="flex-shrink-0 rounded-lg p-1.5 text-muted-foreground transition hover:bg-status-parada-bg hover:text-destructive"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                            <button
                              onClick={() => addComponente(p.itemId)}
                              className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border px-2 py-1.5 texto-small peso-medio text-muted-foreground transition hover:border-input hover:bg-muted"
                            >
                              <Plus className="h-3 w-3" /> Adicionar Componente neste Produto
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </nav>
              </div>
            </aside>

            <div className="space-y-5">
              {/* NOME DO COMPONENTE ATIVO */}
              <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
                <label
                  htmlFor="nome-componente"
                  className="texto-small peso-medio uppercase tracking-wide text-muted-foreground"
                >
                  Nome do Componente
                </label>
                <input
                  id="nome-componente"
                  key={activeComp}
                  defaultValue={activeCompName}
                  readOnly={isClient}
                  onBlur={(e) => renameComponente(activeComp, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  placeholder="Ex.: Tampa e Base, Berço, Forro Externo, Caixa"
                  className="mt-1 w-full rounded-lg border border-border px-3 py-2 texto-body peso-medio text-foreground outline-none focus:border-primary"
                />
              </div>

              {/* QR CODE (interno) */}
              {!request?.isConjugada && (
                <div className="internal-only flex flex-wrap items-center gap-4 rounded-lg border border-border bg-card p-4 shadow-sm">
                  <img
                    src={qrSrc}
                    alt="QR Code da arte final"
                    width={120}
                    height={120}
                    className="rounded-lg border border-border"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="texto-body peso-medio text-foreground">
                      QR — Validação Interna
                    </h3>
                    <p className="mt-1 texto-small text-muted-foreground">
                      Aponte a câmera para abrir a amostra digital ou compartilhe o link de
                      aprovação.
                    </p>
                    <code className="mt-2 block truncate rounded-sm bg-muted px-2 py-1 texto-small text-muted-foreground">
                      {clientShareUrl}
                    </code>
                  </div>
                </div>
              )}

              {/* AMOSTRA DIGITAL — arte final (frente / verso conforme lados de impressão) */}
              <section className={cardCls}>
                <h2 className="mb-3 texto-body peso-medio uppercase tracking-wide text-muted-foreground">
                  Preview da Arte — {activeCompName}
                </h2>
                {previewUrl || (duplex && previewUrlVerso) || previewUrlSuporte ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {[
                      {
                        url: previewUrl,
                        orig: previews[activeComp]?.frenteOrig ?? previewUrl,
                        selo: "ARTE — FRENTE",
                        show: true,
                      },
                      {
                        url: previewUrlVerso,
                        orig: previews[activeComp]?.versoOrig ?? previewUrlVerso,
                        selo: "ARTE — VERSO",
                        show: duplex,
                      },
                      {
                        url: previewUrlSuporte,
                        orig: previews[activeComp]?.suporteOrig ?? previewUrlSuporte,
                        selo: "ARTE — SUPORTE",
                        show: true,
                      },
                    ]
                      .filter((a) => a.show && a.url)
                      .map((a) => (
                        <figure
                          key={a.selo}
                          className="overflow-hidden rounded-lg border border-border bg-muted"
                        >
                          <figcaption className="bg-primary px-3 py-1 texto-small peso-titulo uppercase tracking-wider text-primary-foreground">
                            {a.selo}
                          </figcaption>
                          <img
                            src={a.url as string}
                            alt={a.selo}
                            loading="lazy"
                            decoding="async"
                            className="mx-auto h-full max-h-[26.25rem] w-full bg-card object-contain p-2"
                          />
                          <figcaption className="flex flex-wrap items-center gap-2 border-t border-border bg-card px-3 py-2">
                            <button
                              type="button"
                              onClick={() =>
                                setZoomArt({
                                  url: a.url as string,
                                  titulo: `${activeCompName} — ${a.selo}`,
                                })
                              }
                              className="rounded-lg bg-foreground px-3 py-1.5 texto-small peso-medio text-primary-foreground hover:bg-foreground"
                            >
                              <ZoomIn aria-hidden className="mr-1 inline size-icone-sm" />
                              Expandir Zoom
                            </button>
                            {a.orig && (
                              <a
                                href={a.orig}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-lg border border-border px-3 py-1.5 texto-small peso-medio text-muted-foreground hover:bg-muted"
                              >
                                <Download aria-hidden className="mr-1 inline size-icone-sm" />
                                Baixar PDF Original
                              </a>
                            )}
                          </figcaption>
                        </figure>
                      ))}
                  </div>
                ) : (
                  <p className="texto-body text-muted-foreground">
                    Nenhuma arte final enviada. Faça o upload na seção "Pré-Impressão e Arte".
                  </p>
                )}
              </section>

              {/* ============== BLOCO 1 — Informações do Produto ============== */}
              <section className={cardCls}>
                <h3 className={cardTitleCls}>
                  <span className={cardBadgeCls}>1</span>
                  Informações do Produto
                </h3>
                <dl className="mb-4 grid gap-3 sm:grid-cols-3">
                  <Info label="Cliente" value={clientDisplayName(request.client, "—")} />
                  <Info label="Razão Social" value={request.client.name || "—"} />
                  <Info label="CNPJ" value={request.client.cnpj || "—"} />
                  <Info
                    label="Emissão"
                    value={new Date(request.createdAt).toLocaleDateString("pt-BR")}
                  />
                </dl>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Produto">
                    <input
                      className={inputCls}
                      value={form.produto}
                      readOnly={isClient}
                      onChange={(e) => updateField("produto", e.target.value)}
                    />
                  </Field>
                  <Field label="Representante">
                    <input
                      className={inputCls}
                      value={form.representante}
                      readOnly={isClient}
                      onChange={(e) => updateField("representante", e.target.value)}
                    />
                  </Field>
                  <Field label="Modelo da Embalagem">
                    <select
                      className={inputCls}
                      value={form.modeloEmbalagem}
                      disabled={isClient}
                      onChange={(e) => updateField("modeloEmbalagem", e.target.value)}
                    >
                      <option value="">Selecione...</option>
                      {MODELO_OPTIONS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Fechamento">
                    <select
                      className={inputCls}
                      value={form.fechamento}
                      disabled={isClient}
                      onChange={(e) => updateField("fechamento", e.target.value)}
                    >
                      <option value="">Selecione...</option>
                      {FECHAMENTO_OPTIONS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              </section>

              {/* ============== BLOCO 2 — Substrato, Corte e Aproveitamento ============== */}
              <section className={cardCls}>
                <h3 className={`${cardTitleCls} justify-between`}>
                  <span className="flex items-center gap-2">
                    <span className={cardBadgeCls}>2</span>
                    Substrato, Corte e Aproveitamento
                  </span>
                  {!isClient && produtos.length > 1 && (
                    <button
                      type="button"
                      onClick={() => openReplicar()}
                      title="Replicar especificações técnicas para outros produtos"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/5 px-3 py-1.5 texto-small peso-titulo text-primary transition hover:bg-primary/10"
                    >
                      <Copy className="h-3.5 w-3.5" /> Replicar Especificações
                    </button>
                  )}
                </h3>

                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Substrato">
                    <input
                      className={inputCls}
                      value={form.substratoReal}
                      readOnly={isClient}
                      onChange={(e) => updateField("substratoReal", e.target.value)}
                      placeholder="Ex.: Triplex 350g"
                    />
                  </Field>
                  <Field label="Aproveitamento">
                    <input
                      className={inputCls}
                      value={form.aproveitamento}
                      readOnly={isClient}
                      onChange={(e) => updateField("aproveitamento", e.target.value)}
                      placeholder="Ex.: 6 em 660x960mm"
                    />
                  </Field>
                  <Field label="Código da Faca">
                    <input
                      className={inputCls}
                      value={form.codigoFaca}
                      readOnly={isClient}
                      onChange={(e) => updateField("codigoFaca", e.target.value)}
                      placeholder="Ex.: FC-1234"
                    />
                    <label className="mt-2 flex items-start gap-2 texto-small text-foreground">
                      <Checkbox
                        checked={form.faca_existente === true}
                        disabled={isClient}
                        onCheckedChange={(checked) =>
                          updateField("faca_existente", checked === true)
                        }
                      />
                      Faca Existente (Não orçar ferramental novo)
                    </label>
                  </Field>
                </div>

                {!isClient && (
                  <div className="mt-5">
                    <span className={labelCls}>Imagem do Desenho Técnico / Montagem da Chapa</span>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        ref={fileInputDesenhoRef}
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.ai"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleArtUpload(f, "desenho");
                          e.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputDesenhoRef.current?.click()}
                        className="rounded-lg border border-border px-3 py-2 texto-small peso-medio text-muted-foreground transition hover:bg-muted"
                      >
                        {uploadingArt === "desenho" ? "Enviando..." : "Enviar esquema de montagem"}
                      </button>
                      {previews[activeComp]?.desenho && (
                        <img
                          src={previews[activeComp]!.desenho as string}
                          alt="Montagem da chapa"
                          loading="lazy"
                          decoding="async"
                          className="h-24 w-auto rounded-lg border border-border bg-card object-contain p-1"
                        />
                      )}
                    </div>
                  </div>
                )}

                <div className="mt-5">
                  <h4 className={labelCls}>Formato Aberto (mm)</h4>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Largura">
                      <input
                        type="number"
                        className={inputCls}
                        value={form.formatoAbertoX}
                        readOnly={isClient}
                        onChange={(e) => updateField("formatoAbertoX", e.target.value)}
                      />
                    </Field>
                    <Field label="Altura">
                      <input
                        type="number"
                        className={inputCls}
                        value={form.formatoAbertoY}
                        readOnly={isClient}
                        onChange={(e) => updateField("formatoAbertoY", e.target.value)}
                      />
                    </Field>
                  </div>
                </div>

                <div className="mt-5">
                  <h4 className={labelCls}>Formato Fechado (mm)</h4>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Largura">
                      <input
                        type="number"
                        className={inputCls}
                        value={form.formatoFechadoX}
                        readOnly={isClient}
                        onChange={(e) => updateField("formatoFechadoX", e.target.value)}
                      />
                    </Field>
                    <Field label="Altura">
                      <input
                        type="number"
                        className={inputCls}
                        value={form.formatoFechadoY}
                        readOnly={isClient}
                        onChange={(e) => updateField("formatoFechadoY", e.target.value)}
                      />
                    </Field>
                    <Field label="Profundidade">
                      <input
                        type="number"
                        className={inputCls}
                        value={form.formatoFechadoZ}
                        readOnly={isClient}
                        onChange={(e) => updateField("formatoFechadoZ", e.target.value)}
                      />
                    </Field>
                  </div>
                </div>

                <div className="mt-5">
                  <h4 className={labelCls}>Formato da Faca (mm)</h4>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Largura">
                      <input
                        type="number"
                        className={inputCls}
                        value={form.facaFormatoLargura}
                        readOnly={isClient}
                        onChange={(e) => updateField("facaFormatoLargura", e.target.value)}
                      />
                    </Field>
                    <Field label="Altura">
                      <input
                        type="number"
                        className={inputCls}
                        value={form.facaFormatoAltura}
                        readOnly={isClient}
                        onChange={(e) => updateField("facaFormatoAltura", e.target.value)}
                      />
                    </Field>
                  </div>
                </div>

                <div className="mt-5">
                  <h4 className={labelCls}>Formato de Refile (mm)</h4>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Largura">
                      <input
                        type="number"
                        className={inputCls}
                        value={form.facaRefileLargura}
                        readOnly={isClient}
                        onChange={(e) => updateField("facaRefileLargura", e.target.value)}
                      />
                    </Field>
                    <Field label="Altura">
                      <input
                        type="number"
                        className={inputCls}
                        value={form.facaRefileAltura}
                        readOnly={isClient}
                        onChange={(e) => updateField("facaRefileAltura", e.target.value)}
                      />
                    </Field>
                  </div>
                </div>
              </section>

              {/* ============== BLOCO 3 — Impressão ============== */}
              <section className={cardCls}>
                <h3 className={cardTitleCls}>
                  <span className={cardBadgeCls}>3</span>
                  Impressão
                </h3>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Tipo de Impressão">
                    <select
                      className={inputCls}
                      value={form.tipoImpressao}
                      disabled={isClient}
                      onChange={(e) => updateField("tipoImpressao", e.target.value)}
                    >
                      {IMPRESSAO_OPTIONS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {request?.isConjugada && (
                    <Field label="Máquina">
                      <input
                        className={inputCls}
                        value={form.maquinaImpressao ?? ""}
                        readOnly={isClient}
                        onChange={(e) => updateField("maquinaImpressao", e.target.value)}
                      />
                    </Field>
                  )}
                  <Field label="Lados">
                    <select
                      className={inputCls}
                      value={form.ladosImpressao}
                      disabled={isClient}
                      onChange={(e) => {
                        const novo = e.target.value;
                        const moverVerso =
                          form.ladosImpressao === "Frente e Verso" &&
                          novo === "Frente" &&
                          !!form.artVersoPath &&
                          /_pg2_verso\.png$/i.test(form.artVersoPath);
                        updateField("ladosImpressao", novo);
                        if (moverVerso) {
                          const path = form.artVersoPath;
                          updateField("ferramentalPath", path);
                          updateField("artVersoPath", "");
                          const comp = activeComp;
                          setPreviews((prev) => {
                            const p = {
                              ...(prev[comp] ?? { frente: null, verso: null }),
                            } as Record<string, string | null>;
                            p.ferramental = p.verso ?? null;
                            p.ferramentalOrig = p.versoOrig ?? null;
                            p.verso = null;
                            p.versoOrig = null;
                            return { ...prev, [comp]: p as (typeof prev)[string] };
                          });
                          toast.info("Página 2 do PDF movida do Verso para os Ferramentais.");
                        }
                      }}
                    >
                      <option value="">Selecione...</option>
                      {LADOS_OPTIONS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Referência de Cor *">
                    <select
                      className={inputCls}
                      value={form.referenciaCor ?? ""}
                      disabled={isClient || /sem\s*impress/i.test(form.tipoImpressao)}
                      required={!/sem\s*impress/i.test(form.tipoImpressao)}
                      aria-required={!/sem\s*impress/i.test(form.tipoImpressao)}
                      onChange={(e) => updateField("referenciaCor", e.target.value)}
                    >
                      <option value="">Selecione...</option>
                      {REFERENCIA_COR_OPTIONS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                {/* ----- Cores (por lado) ----- */}
                <div className="mt-5 space-y-4">
                  <h4 className={labelCls}>
                    Cores {duplex ? "(Frente e Verso)" : "(Somente Frente)"}
                  </h4>

                  <ColorEditor
                    titulo={duplex ? "Frente" : undefined}
                    spec={form.frente}
                    disabled={isClient}
                    pantoneInput={pantoneInput}
                    onPantoneInput={setPantoneInput}
                    onChange={(patch) => updateColor("frente", patch)}
                    onToggleCmyk={(k) => toggleCmyk("frente", k)}
                    onAddPantone={() => addPantone("frente")}
                    onRemovePantone={(p) => removePantone("frente", p)}
                  />

                  {duplex && (
                    <ColorEditor
                      titulo="Verso"
                      spec={form.verso}
                      disabled={isClient}
                      pantoneInput={pantoneInput}
                      onPantoneInput={setPantoneInput}
                      onChange={(patch) => updateColor("verso", patch)}
                      onToggleCmyk={(k) => toggleCmyk("verso", k)}
                      onAddPantone={() => addPantone("verso")}
                      onRemovePantone={(p) => removePantone("verso", p)}
                    />
                  )}
                </div>
              </section>

              {/* ============== BLOCO 4 — Acabamentos ============== */}
              <section className={cardCls}>
                <h3 className={cardTitleCls}>
                  <span className={cardBadgeCls}>4</span>
                  Acabamentos
                </h3>

                <div className="space-y-4">
                  {acabamentoGroups.map((grupo) => (
                    <div key={grupo.label}>
                      <h4 className="mb-2 texto-small peso-medio uppercase tracking-wider text-muted-foreground">
                        {grupo.label}
                      </h4>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {grupo.options.map((opt) => {
                          const checked = form.acabamentos.some(
                            (a) => normAcabamento(a) === normAcabamento(opt),
                          );
                          return (
                            <label
                              key={opt}
                              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 texto-body transition ${
                                checked
                                  ? "border-primary bg-primary/5 text-foreground"
                                  : "border-border bg-card text-muted-foreground hover:border-input"
                              } ${isClient ? "pointer-events-none opacity-80" : ""}`}
                            >
                              <input
                                type="checkbox"
                                className="h-4 w-4 accent-primary"
                                checked={checked}
                                disabled={isClient}
                                onChange={() => toggleAcabamento(opt)}
                              />
                              <span className="flex flex-col">
                                <span className="peso-medio">
                                  {checked && /^hotstamping/i.test(opt)
                                    ? hotstampingBadgeLabel(
                                        form.hotstampingCores,
                                        form.corHotstamping || form.hotstampingOutro,
                                        opt,
                                      )
                                    : opt}
                                </span>
                                {checked && isFaceAcabamento(opt) && (
                                  <span
                                    className="pointer-events-auto mt-1 inline-flex items-center gap-1.5 texto-small text-muted-foreground"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      if (!isClient) toggleAcabamentoVerso(opt);
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      readOnly
                                      className="h-3 w-3 accent-primary"
                                      checked={(form.acabamentosVerso ?? []).includes(opt)}
                                      disabled={isClient}
                                    />
                                    Aplicar no Verso / Interno
                                  </span>
                                )}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {form.acabamentos.includes(ACOPLAMENTO_PARANA) && (
                  <div className="mt-5 rounded-lg border border-border bg-muted/60 p-4">
                    <Field label="Espessura do Papel Paraná">
                      <select
                        className={inputCls}
                        value={form.acoplamentoParanaEspessura}
                        disabled={isClient}
                        onChange={(e) => updateField("acoplamentoParanaEspessura", e.target.value)}
                      >
                        <option value="">Selecione...</option>
                        {ACOPLAMENTO_ESPESSURAS.map((esp) => (
                          <option key={esp} value={esp}>
                            {esp}
                          </option>
                        ))}
                      </select>
                    </Field>
                    {form.acoplamentoParanaEspessura === "Outra espessura" && (
                      <div className="mt-3">
                        <Field label="Informe a espessura">
                          <input
                            className={inputCls}
                            value={form.acoplamentoParanaOutra}
                            readOnly={isClient}
                            onChange={(e) => updateField("acoplamentoParanaOutra", e.target.value)}
                            placeholder="Ex.: 2.5mm"
                          />
                        </Field>
                      </div>
                    )}
                  </div>
                )}

                {form.acabamentos.some(
                  (a) => HOT_OPTIONS.includes(a) || /hotstamping/i.test(a),
                ) && (
                  <div className="mt-5 rounded-lg border border-border bg-muted/60 p-4">
                    <h4 className={labelCls}>Cores do Hotstamping</h4>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {HOTSTAMPING_COR_OPTIONS.map((cor) => {
                        const checked = form.hotstampingCores.includes(cor);
                        return (
                          <label
                            key={cor}
                            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 texto-body transition ${
                              checked
                                ? "border-primary bg-card text-foreground"
                                : "border-border bg-card text-muted-foreground hover:border-input"
                            } ${isClient ? "pointer-events-none opacity-80" : ""}`}
                          >
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-primary"
                              checked={checked}
                              disabled={isClient}
                              onChange={() => toggleHotCor(cor)}
                            />
                            <span className="peso-medio">{cor}</span>
                          </label>
                        );
                      })}
                    </div>
                    {form.hotstampingCores.includes("Outro") && (
                      <div className="mt-3">
                        <Field label="Descrição da cor / código do filme">
                          <input
                            className={inputCls}
                            value={form.hotstampingOutro}
                            readOnly={isClient}
                            onChange={(e) => updateField("hotstampingOutro", e.target.value)}
                            placeholder="Ex.: Kurz Luxor 220, Rose Gold..."
                          />
                        </Field>
                      </div>
                    )}
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <Field label="Cor do Hotstamping (SOD)">
                        <input
                          className={inputCls}
                          value={form.corHotstamping ?? ""}
                          readOnly={isClient}
                          onChange={(e) => updateField("corHotstamping", e.target.value)}
                          placeholder="Ex.: Café 990"
                        />
                      </Field>
                      <Field label="Formato do Clichê">
                        <input
                          className={inputCls}
                          value={form.formatoHotRelevo ?? ""}
                          readOnly={isClient}
                          onChange={(e) => updateField("formatoHotRelevo", e.target.value)}
                          placeholder="Ex.: 87x27,5mm"
                        />
                      </Field>
                    </div>
                  </div>
                )}

                {form.acabamentos.some((a) => CORDAO_OPTIONS.includes(a)) && (
                  <div className="mt-5 rounded-lg border border-border bg-muted/60 p-4">
                    <Field label="Especificação do Cordão / Alça">
                      <input
                        className={inputCls}
                        value={form.especificacaoCordao ?? ""}
                        readOnly={isClient}
                        onChange={(e) => updateField("especificacaoCordao", e.target.value)}
                        placeholder="Ex.: Gorgurão Doce de Leite 153 / 700,0x38,0mm"
                      />
                    </Field>
                  </div>
                )}

                <div className="mt-5">
                  <Field label="Observações de Acabamento (preenchimento manual)">
                    <textarea
                      className={`${inputCls} min-h-[4.375rem]`}
                      value={form.acabamentosObs}
                      readOnly={isClient}
                      onChange={(e) => updateField("acabamentosObs", e.target.value)}
                      placeholder="Campo livre para a engenharia de produção."
                    />
                  </Field>
                </div>
              </section>

              {/* ============== BLOCO 5 — Observações Gerais ============== */}
              <section className={cardCls}>
                <h3 className={cardTitleCls}>
                  <span className={cardBadgeCls}>5</span>
                  Observações Gerais
                </h3>
                {request?.isConjugada && (
                  <p className="mb-3 break-words border-l-4 border-primary bg-muted p-3 peso-titulo text-foreground">
                    {instrucaoConjugada(request.itensConjugados ?? [])}
                  </p>
                )}
                <Field label="Instruções para a Produção">
                  <textarea
                    className={`${inputCls} min-h-[7.5rem]`}
                    value={form.observacoesGerais}
                    readOnly={isClient}
                    onChange={(e) => updateField("observacoesGerais", e.target.value)}
                    placeholder="Campo livre — preenchido manualmente pela engenharia. Ex.: posicionar logo na aba frontal, atenção ao registro do verniz reserva, vincos reforçados no fundo automático..."
                  />
                </Field>
              </section>

              {/* ============== BLOCO 6 — Produtos e Componentes ============== */}
              <section className={cardCls}>
                <h3 className={cardTitleCls}>
                  <span className={cardBadgeCls}>6</span>
                  Lista de Componentes — {activeProduto.nome}
                </h3>
                {request?.isConjugada && (
                  <div className="mb-4 divide-y divide-border">
                    {request.itensConjugados?.map((item, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-3 py-2 texto-body text-foreground"
                      >
                        <Package className="size-5 shrink-0 text-primary" />
                        <span className="break-words">
                          {item.poses}X {item.produto_nome} · {item.tipo || "Produto"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <p className="mb-3 texto-small peso-medio uppercase tracking-wide text-muted-foreground">
                  {activeProduto.comps.length} componente(s) nesta embalagem
                </p>
                <div className="space-y-4">
                  {[activeProduto].map((p) => (
                    <div key={p.itemId} className="rounded-lg border border-border p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="texto-body peso-titulo text-foreground">{p.nome}</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => addComponente(p.itemId)}
                            className="flex items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-1.5 texto-small peso-medio text-muted-foreground transition hover:border-input hover:bg-muted"
                          >
                            <Plus className="h-3.5 w-3.5" /> Adicionar Componente neste Produto
                          </button>
                          <button
                            onClick={addProduto}
                            title="Criar uma nova embalagem completa (Nível 1)"
                            className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 texto-small peso-titulo text-primary-foreground transition hover:bg-primary-hover"
                          >
                            <Plus className="h-3.5 w-3.5" /> Adicionar Novo Produto
                          </button>
                        </div>
                      </div>
                      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {p.comps.map((c, i) => {
                          const k = keyOf(p.itemId, c);
                          return editingComp === k ? (
                            <li key={k}>
                              <input
                                autoFocus
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                onBlur={commitRename}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") commitRename();
                                  if (e.key === "Escape") setEditingComp(null);
                                }}
                                className="w-full rounded-lg border border-primary px-3 py-2 texto-body peso-medio text-foreground outline-none"
                              />
                            </li>
                          ) : (
                            <li key={k} className="group flex items-center gap-1">
                              <button
                                onClick={() => selectComp(k)}
                                onDoubleClick={() => startRename(k)}
                                className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg border px-3 py-2 text-left texto-body transition ${
                                  k === activeComp
                                    ? "border-primary bg-primary/5 peso-medio text-primary"
                                    : "border-border text-muted-foreground hover:bg-muted"
                                }`}
                              >
                                <span className="texto-small peso-titulo text-muted-foreground">
                                  #{i + 1}
                                </span>
                                <span className="min-w-0 flex-1 break-words">{c}</span>
                                {k === activeComp && (
                                  <span className="rounded-full bg-primary px-2 py-0.5 texto-small peso-titulo uppercase text-primary-foreground">
                                    Exibindo
                                  </span>
                                )}
                              </button>
                              <button
                                onClick={() => startRename(k)}
                                title="Renomear componente"
                                aria-label={`Renomear ${c}`}
                                className="rounded-lg p-2 text-muted-foreground opacity-0 transition hover:bg-muted hover:text-muted-foreground focus:opacity-100 group-hover:opacity-100"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              {p.comps.length > 1 && (
                                <button
                                  onClick={() => removeComponente(k)}
                                  title="Remover componente"
                                  aria-label={`Remover ${c}`}
                                  className="rounded-lg p-2 text-muted-foreground transition hover:bg-status-parada-bg hover:text-destructive"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>

              {/* ============== ANOTAÇÕES DE REVISÕES ============== */}
              <section className={cardCls}>
                <h3 className={cardTitleCls}>
                  <span className={cardBadgeCls}>R</span>
                  Anotações de Revisões
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[35rem] texto-body">
                    <thead>
                      <tr className="border-b border-border text-left texto-small peso-titulo uppercase tracking-wide text-muted-foreground">
                        <th className="w-32 py-2 pr-2">Data Rev.</th>
                        <th className="w-24 py-2 pr-2">Rev. Nº</th>
                        <th className="py-2 pr-2">Descrição da Alteração</th>
                        {!isClient && <th className="w-10 py-2" />}
                      </tr>
                    </thead>
                    <tbody>
                      {revisoes.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-3 texto-small text-muted-foreground">
                            Nenhuma revisão registrada.
                          </td>
                        </tr>
                      )}
                      {revisoes.map((r, i) => (
                        <tr key={i} className="border-b border-border align-top">
                          <td className="py-2 pr-2">
                            <input
                              type="date"
                              className={inputCls}
                              value={r.data}
                              readOnly={isClient}
                              onChange={(e) => updateRevisao(i, { data: e.target.value })}
                            />
                          </td>
                          <td className="py-2 pr-2">
                            <input
                              className={inputCls}
                              value={r.num}
                              readOnly={isClient}
                              onChange={(e) => updateRevisao(i, { num: e.target.value })}
                              placeholder="REV 00"
                            />
                          </td>
                          <td className="py-2 pr-2">
                            <textarea
                              className={`${inputCls} min-h-[2.625rem]`}
                              value={r.descricao}
                              readOnly={isClient}
                              onChange={(e) => updateRevisao(i, { descricao: e.target.value })}
                              placeholder="Ex.: Alteração do Pantone Interno: Anterior Black 2 C → Novo Black 4 C"
                            />
                          </td>
                          {!isClient && (
                            <td className="py-2">
                              <button
                                onClick={() => removeRevisao(i)}
                                className="rounded-lg border border-border px-2 py-1 texto-small text-muted-foreground transition hover:bg-status-parada-bg hover:text-destructive"
                                title="Remover linha"
                              >
                                ✕
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!isClient && (
                  <button
                    onClick={addRevisao}
                    className="mt-3 rounded-lg border border-primary px-3 py-1.5 texto-small peso-medio text-primary transition hover:bg-primary/5"
                  >
                    + Adicionar Linha de Revisão
                  </button>
                )}
              </section>

              {/* ============== Pré-Impressão e Arte ============== */}
              <section className={cardCls}>
                <h3 className={cardTitleCls}>
                  <span className={cardBadgeCls}>A</span>
                  Pré-Impressão e Arte
                </h3>

                <div className="space-y-4">
                  <Field label="Link Externo ArtPro+">
                    <input
                      className={inputCls}
                      value={form.artproLink}
                      readOnly={isClient}
                      onChange={(e) => updateField("artproLink", e.target.value)}
                      placeholder="https://artpro.esko.com/..."
                    />
                  </Field>

                  {!isClient && !duplex && (
                    <p className="rounded-lg border border-border bg-muted px-3 py-2 texto-small text-muted-foreground">
                      Impressão configurada como 1 lado (Sem Verso)
                    </p>
                  )}

                  {!isClient && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {[
                        {
                          lado: "frente" as const,
                          label: "Upload da Arte — Frente (PDF/JPG/PNG/AI)",
                          ref: fileInputRef,
                          path: form.artAssetPath,
                        },
                        ...(duplex
                          ? [
                              {
                                lado: "verso" as const,
                                label: "Upload da Arte — Verso (Opcional)",
                                ref: fileInputVersoRef,
                                path: form.artVersoPath,
                              },
                            ]
                          : []),
                        {
                          lado: "suporte" as const,
                          label: "Upload da Arte — Componente Conjugado / Suporte (Opcional)",
                          ref: fileInputSuporteRef,
                          path: form.artSuportePath,
                        },
                        {
                          lado: "ferramental" as const,
                          label: "Upload do Arquivo Técnico / Ferramentais (PDF/PNG)",
                          ref: fileInputFerramentalRef,
                          path: form.ferramentalPath,
                        },
                      ].map((cfg) => (
                        <div key={cfg.lado}>
                          <div className="flex items-start justify-between gap-2">
                            <span className={labelCls}>{cfg.label}</span>
                            {cfg.path && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm("Remover este anexo da ficha?"))
                                    handleArtRemove(cfg.lado);
                                }}
                                className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 texto-small peso-medio text-destructive hover:bg-status-parada-bg"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Excluir
                              </button>
                            )}
                          </div>
                          <div
                            onDragOver={(e) => {
                              e.preventDefault();
                              setDragOver(cfg.lado);
                            }}
                            onDragLeave={() => setDragOver(null)}
                            onDrop={(e) => {
                              e.preventDefault();
                              setDragOver(null);
                              const f = e.dataTransfer.files?.[0];
                              if (f) void handleArtUpload(f, cfg.lado);
                            }}
                            onClick={() => cfg.ref.current?.click()}
                            className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition ${
                              dragOver === cfg.lado
                                ? "border-primary bg-primary/5"
                                : "border-border bg-muted hover:border-input hover:bg-muted"
                            }`}
                          >
                            <input
                              ref={cfg.ref}
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png,.ai"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleArtUpload(f, cfg.lado);
                                e.target.value = "";
                              }}
                            />
                            <Upload aria-hidden className="mx-auto size-icone-md" />
                            <div className="mt-2 texto-body peso-medio text-foreground">
                              {uploadingArt === cfg.lado
                                ? "Enviando..."
                                : "Arraste o arquivo aqui ou clique para selecionar"}
                            </div>
                            <div className="mt-1 texto-small text-muted-foreground">
                              Selo: ARTE — {cfg.lado.toUpperCase()}
                            </div>
                            {cfg.path && (
                              <div className="mt-3 truncate texto-small text-status-concluida-fg">
                                ✓ {cfg.path}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {!isClient && hasPg2 && (
                    <div className="rounded-lg border border-border bg-muted p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={labelCls}>
                          Legendas da PG 02 — Especificação Técnica / Ferramentais
                        </span>
                        {previews[activeComp]?.ferramental && (
                          <img
                            src={previews[activeComp]!.ferramental as string}
                            alt="Máscara de ferramentais"
                            loading="lazy"
                            decoding="async"
                            className="h-20 w-auto rounded-lg border border-border bg-card object-contain p-1"
                          />
                        )}
                      </div>
                      <div className="mt-2 space-y-2">
                        {(form.legendas ?? LEGENDAS_PADRAO).map((l, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <input
                              type="color"
                              value={l.cor}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  legendas: (prev.legendas ?? LEGENDAS_PADRAO).map((x, idx) =>
                                    idx === i ? { ...x, cor: e.target.value } : x,
                                  ),
                                }))
                              }
                              className="h-8 w-10 cursor-pointer rounded-sm border border-border bg-card"
                              aria-label={`Cor da legenda ${l.label}`}
                            />
                            <input
                              className={inputCls}
                              value={l.label}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  legendas: (prev.legendas ?? LEGENDAS_PADRAO).map((x, idx) =>
                                    idx === i ? { ...x, label: e.target.value } : x,
                                  ),
                                }))
                              }
                              placeholder="Descrição da legenda"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setForm((prev) => ({
                                  ...prev,
                                  legendas: (prev.legendas ?? LEGENDAS_PADRAO).filter(
                                    (_, idx) => idx !== i,
                                  ),
                                }))
                              }
                              className="rounded-lg border border-border px-2 py-1 texto-small text-muted-foreground transition hover:bg-status-parada-bg hover:text-destructive"
                              title="Remover legenda"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            legendas: [
                              ...(prev.legendas ?? LEGENDAS_PADRAO),
                              { cor: NOVA_LEGENDA_COR, label: "" },
                            ],
                          }))
                        }
                        className="mt-3 rounded-lg border border-primary px-3 py-1.5 texto-small peso-medio text-primary transition hover:bg-primary/5"
                      >
                        + Adicionar Legenda
                      </button>
                    </div>
                  )}
                </div>
              </section>

              {/* Salvar (interno) */}
              <div className="internal-only flex justify-end">
                {savedAt && !saving && (
                  <span className="self-center texto-small peso-medio text-status-concluida-fg">
                    Salvo no banco ✓{" "}
                    {savedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                )}
                <button
                  onClick={() => void handleSaveFicha()}
                  disabled={saving}
                  className="rounded-lg bg-primary px-4 py-2 texto-body peso-medio text-primary-foreground transition hover:brightness-110 disabled:opacity-60"
                >
                  {saving ? "Salvando..." : "Salvar Ficha"}
                </button>
              </div>

              {/* PAINEL DE APROVAÇÃO (cliente) */}
              {isClient && (
                <section className="mt-2 rounded-lg border-2 border-status-setup bg-status-setup-bg p-5 shadow-sm">
                  <h3 className="texto-body peso-titulo text-status-setup-fg">
                    Painel de Aprovação da Arte
                  </h3>
                  <p className="mt-1 texto-body text-status-setup-fg">
                    Revise os blocos acima. Sua aprovação libera a arte para produção.
                  </p>
                  <label className="mt-4 block">
                    <span className={labelCls}>Comentários</span>
                    <textarea
                      className={`${inputCls} min-h-[6.25rem]`}
                      value={approvalNote}
                      onChange={(e) => setApprovalNote(e.target.value)}
                      placeholder="Observações ou solicitações de ajuste (obrigatório para reprovar)."
                    />
                  </label>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      onClick={handleApprove}
                      disabled={decidindo}
                      className="rounded-lg bg-status-concluida px-5 py-2.5 texto-body peso-medio text-primary-foreground shadow-sm transition hover:bg-status-concluida"
                    >
                      <Check aria-hidden className="mr-1 inline size-icone-sm" />
                      Aprovar Arte
                    </button>
                    <button
                      onClick={handleReject}
                      disabled={decidindo}
                      className="rounded-lg bg-destructive px-5 py-2.5 texto-body peso-medio text-primary-foreground shadow-sm transition hover:bg-destructive"
                    >
                      <X aria-hidden className="mr-1 inline size-icone-sm" />
                      Reprovar Arte
                    </button>
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </div>

      {replicarOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/60 p-4"
          role="dialog"
          aria-label="Replicar especificações técnicas"
        >
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-lg bg-card p-5 shadow-lg">
            <h4 className="texto-body peso-titulo text-foreground">
              Replicar dados de {activeProduto.nome} para outros produtos da solicitação
            </h4>
            <p className="mt-1 texto-small text-muted-foreground">
              Origem: componente “{activeCompName}”.
            </p>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="texto-small peso-titulo uppercase tracking-wide text-muted-foreground">
                  Produtos de destino
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const outros = produtos
                      .filter((p) => p.itemId !== activeProduto.itemId)
                      .map((p) => p.itemId);
                    setReplicarAlvos((cur) => (cur.length === outros.length ? [] : outros));
                  }}
                  className="texto-small peso-titulo text-primary underline"
                >
                  Marcar todos
                </button>
              </div>
              <div className="flex flex-col gap-1.5">
                {produtos
                  .filter((p) => p.itemId !== activeProduto.itemId)
                  .map((p) => (
                    <label
                      key={p.itemId}
                      className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 texto-body peso-medio text-foreground"
                    >
                      <input
                        type="checkbox"
                        checked={replicarAlvos.includes(p.itemId)}
                        onChange={(e) =>
                          setReplicarAlvos((cur) =>
                            e.target.checked
                              ? [...cur, p.itemId]
                              : cur.filter((x) => x !== p.itemId),
                          )
                        }
                      />
                      <span className="min-w-0 flex-1 break-words">{p.nome}</span>
                      <span className="texto-small text-muted-foreground">
                        {p.comps.length} comp.
                      </span>
                    </label>
                  ))}
              </div>
            </div>

            <div className="mt-4">
              <p className="mb-2 texto-small peso-titulo uppercase tracking-wide text-muted-foreground">
                O que replicar
              </p>
              {(
                [
                  ["substrato", "Substrato, Corte e Aproveitamento"],
                  ["impressao", "Especificações de Impressão (cromia e Pantones)"],
                  ["acabamentos", "Acabamentos e Estruturais"],
                  ["artes", "Artes e Previews"],
                ] as const
              ).map(([chave, rotulo]) => (
                <label
                  key={chave}
                  className="flex items-center gap-2 rounded-lg px-1 py-1.5 texto-body peso-medio text-foreground"
                >
                  <input
                    type="checkbox"
                    checked={replicarGrupos[chave]}
                    onChange={(e) =>
                      setReplicarGrupos((cur) => ({ ...cur, [chave]: e.target.checked }))
                    }
                  />
                  {rotulo}
                </label>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplicarOpen(false)}
                className="rounded-lg border border-border px-4 py-2 texto-body peso-medio text-muted-foreground"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void aplicarReplicacao()}
                className="rounded-lg bg-primary px-4 py-2 texto-body peso-titulo text-primary-foreground disabled:opacity-60"
              >
                Aplicar Replicação
              </button>
            </div>
          </div>
        </div>
      )}

      {zoomArt && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-foreground/95 p-4"
          role="dialog"
          aria-label={zoomArt.titulo}
        >
          <div className="mb-3 flex items-center justify-between gap-3 text-primary-foreground">
            <span className="texto-body peso-medio">{zoomArt.titulo}</span>
            <button
              type="button"
              onClick={() => setZoomArt(null)}
              className="rounded-lg bg-card/10 px-3 py-1.5 texto-small peso-medio hover:bg-card/20"
            >
              <X aria-hidden className="mr-1 inline size-icone-sm" />
              Fechar
            </button>
          </div>
          <div className="flex-1 overflow-auto rounded-lg bg-card p-2">
            <img
              src={zoomArt.url}
              alt={zoomArt.titulo}
              className="mx-auto max-w-none"
              style={{ width: "160%" }}
            />
          </div>
        </div>
      )}
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="texto-small peso-medio uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5 texto-body peso-medio text-foreground">{value}</dd>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block texto-small peso-medio uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  );
}

function ColorEditor({
  titulo,
  spec,
  disabled,
  pantoneInput,
  onPantoneInput,
  onChange,
  onToggleCmyk,
  onAddPantone,
  onRemovePantone,
}: {
  titulo?: string;
  spec: F8ColorState;
  disabled: boolean;
  pantoneInput: string;
  onPantoneInput: (v: string) => void;
  onChange: (patch: Partial<F8ColorState>) => void;
  onToggleCmyk: (k: keyof F8ColorState["cmyk"]) => void;
  onAddPantone: (value?: string) => void;
  onRemovePantone: (p: string) => void;
}) {
  const input =
    "w-full rounded-lg border border-border bg-card px-3 py-2 texto-body text-foreground outline-none focus:border-primary";
  const suggestions = useMemo(() => searchPantonePalette(pantoneInput), [pantoneInput]);
  const showSuggestions = !disabled && pantoneInput.trim().length > 0 && suggestions.length > 0;
  return (
    <div className="space-y-4 rounded-lg border border-border bg-muted/60 p-4">
      {titulo && (
        <span className="inline-block rounded-full bg-primary px-3 py-1 texto-small peso-titulo uppercase tracking-wider text-primary-foreground">
          {titulo}
        </span>
      )}
      <div>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={spec.cromia}
            disabled={disabled}
            onChange={(e) => onChange({ cromia: e.target.checked })}
          />
          <span className="texto-body peso-medio text-foreground">Cromia (CMYK)</span>
        </label>
        {spec.cromia && (
          <div className="mt-2 flex flex-wrap gap-3">
            {(["c", "m", "y", "k"] as const).map((k) => (
              <label key={k} className="flex cursor-pointer items-center gap-1.5 texto-body">
                <input
                  type="checkbox"
                  checked={spec.cmyk[k]}
                  disabled={disabled}
                  onChange={() => onToggleCmyk(k)}
                />
                <span className="peso-titulo uppercase text-muted-foreground">{k}</span>
              </label>
            ))}
          </div>
        )}
      </div>
      <div>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={spec.pantoneAtivo}
            disabled={disabled}
            onChange={(e) => onChange({ pantoneAtivo: e.target.checked })}
          />
          <span className="texto-body peso-medio text-foreground">Pantone</span>
        </label>
        {spec.pantoneAtivo && (
          <div className="mt-2 space-y-2">
            {!disabled && (
              <div className="relative flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <input
                    className={input}
                    value={pantoneInput}
                    placeholder="Ex.: 485 C ou PANTONE 300 U"
                    autoComplete="off"
                    onChange={(e) => onPantoneInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        onAddPantone();
                      }
                    }}
                  />
                  {showSuggestions && (
                    <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded-lg border border-border bg-card p-1 shadow-lg">
                      {suggestions.map((entry) => (
                        <button
                          key={entry.code}
                          type="button"
                          className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-muted"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => onAddPantone(entry.code)}
                        >
                          <span
                            className="h-5 w-5 shrink-0 rounded-sm border border-input"
                            style={{ backgroundColor: entry.hex }}
                          />
                          <span className="min-w-0">
                            <span className="block texto-small peso-titulo text-foreground">
                              {entry.code}
                            </span>
                            <span className="block truncate texto-small text-muted-foreground">
                              {entry.name}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onAddPantone()}
                  className="rounded-lg bg-primary px-3 py-2 texto-small peso-medio text-primary-foreground"
                >
                  Adicionar
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {spec.pantoneList.map((p) => (
                <span
                  key={p}
                  className="inline-flex w-auto max-w-full items-center gap-1.5 whitespace-normal break-words rounded-full border border-border bg-card px-3 py-1 texto-small peso-medio text-foreground"
                >
                  <Swatch
                    code={p}
                    spec={spec}
                    disabled={disabled}
                    onPick={(hex) =>
                      onChange({ swatchHex: { ...(spec.swatchHex ?? {}), [p]: hex } })
                    }
                  />
                  PANTONE {p.replace(/^PANTONE\s+/i, "").trim() || p}
                  {!disabled && (
                    <button
                      type="button"
                      onClick={() => onRemovePantone(p)}
                      className="text-muted-foreground"
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
      <div>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={spec.tintaEspecialAtiva}
            disabled={disabled}
            onChange={(e) => onChange({ tintaEspecialAtiva: e.target.checked })}
          />
          <span className="texto-body peso-medio text-foreground">
            Tinta Especial / Cor Adicional
          </span>
        </label>
        {spec.tintaEspecialAtiva && (
          <div className="mt-2 space-y-2">
            <label className="flex cursor-pointer items-center gap-2 texto-body">
              <input
                type="checkbox"
                checked={spec.tintaBrancaSilk}
                disabled={disabled}
                onChange={(e) => onChange({ tintaBrancaSilk: e.target.checked })}
              />
              <span className="text-muted-foreground">Tinta Branca (Silk)</span>
            </label>
            <input
              className={input}
              value={spec.tintaEspecialOutra}
              readOnly={disabled}
              placeholder="Outra tinta especial (Ex.: Prata, Ouro)"
              onChange={(e) => onChange({ tintaEspecialOutra: e.target.value })}
            />
            <div className="flex flex-wrap gap-2">
              {tintasList(spec).map((t) => (
                <span
                  key={t}
                  className="inline-flex w-auto max-w-full items-center gap-1.5 whitespace-normal break-words rounded-full border border-border bg-card px-3 py-1 texto-small peso-medio text-foreground"
                >
                  <Swatch
                    code={t}
                    spec={spec}
                    disabled={disabled}
                    onPick={(hex) =>
                      onChange({ swatchHex: { ...(spec.swatchHex ?? {}), [t]: hex } })
                    }
                  />
                  TINTA ESPECIAL: {t}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Amostra visual da cor. Usa o dicionário Pantone; para aproximações permite ajuste manual. */
function Swatch({
  code,
  spec,
  disabled,
  onPick,
}: {
  code: string;
  spec: F8ColorState;
  disabled: boolean;
  onPick: (hex: string) => void;
}) {
  const hex = resolveSwatch(code, spec.swatchHex);
  if (disabled && hex) {
    return (
      <span
        title={`${code} — ${hex}`}
        className="inline-block h-4 w-4 shrink-0 rounded-sm border border-input"
        style={{ backgroundColor: hex }}
      />
    );
  }
  if (disabled) {
    return (
      <span className="inline-block h-4 w-4 shrink-0 rounded-sm border border-dashed border-input" />
    );
  }
  return (
    <input
      type="color"
      title={`Clique para ajustar o tom de ${code}${hex ? ` (${hex})` : ""}`}
      value={hex ?? SWATCH_PADRAO}
      onChange={(e) => onPick(e.target.value)}
      className="h-5 w-5 shrink-0 cursor-pointer rounded-sm border border-input bg-transparent p-0"
    />
  );
}
