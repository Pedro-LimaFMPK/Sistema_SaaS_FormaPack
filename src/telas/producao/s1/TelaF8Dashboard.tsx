import { liberadosF8 } from "@/lib/s1/item-approval";
import { clientDisplayName, clientBrandKey } from "@/lib/s1/client-mapping";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { parseF8Csv, splitDims, F8_CSV_SESSION_KEY } from "@/lib/s1/f8-csv";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { listRequestsFn, saveRequestFn } from "@/lib/s1/requests.functions";
import { excluirF8Fn } from "@/lib/s1/producao.functions";
import {
  formatSodId,
  emptyClient,
  newItemId,
  newF8ManualId,
  type PackagingRequest,
  type RequestItem,
} from "@/lib/s1/requests";
import { Pagina } from "@/components/layout/Pagina";
import type { PropsTela } from "@/telas/registro";
import { AprovacaoStatusBadge, useUltimasAprovacoes } from "./AprovacaoArte";
import { ConfirmDelete, F8StatusBadge, caminhoFicha } from "./ui";
import { searchClientsFn, type ClientRecord } from "@/lib/s1/clients.functions";
import { formatCNPJ } from "@/lib/s1/client-mapping";
import {
  ChevronDown,
  FileUp,
  Folder,
  FolderOpen,
  LayoutGrid,
  LoaderCircle,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { F8ConjugadaModal } from "./F8ConjugadaModal";
import { Button } from "@/components/ui/button";

type SortOrder = "recent" | "oldest";

function formatDate(iso: string | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function norm(v: string): string {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Porte de S1 /f8-dashboard — Pré-Impressão: fichas F8 prontas para gestão e aprovação de arte.
 * Correção (plano §5): "Excluir" apaga só a F8; a S.O.D. de origem continua.
 */
export default function TelaF8Dashboard({ modulo }: PropsTela) {
  const fetchList = useServerFn(listRequestsFn);
  const saveRequest = useServerFn(saveRequestFn);
  const navigate = useNavigate();
  const [requests, setRequests] = useState<PackagingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortOrder>("recent");
  const [viewMode, setViewMode] = useState<"grouped" | "all">("grouped");
  const [openFolders, setOpenFolders] = useState<Set<string>>(new Set());
  const [showManual, setShowManual] = useState(false);
  const [showConjugada, setShowConjugada] = useState(false);
  const [creating, setCreating] = useState(false);
  const excluirF8 = useServerFn(excluirF8Fn);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  async function handleDelete() {
    const alvo = deleteTarget;
    if (!alvo) return;
    try {
      const r = await excluirF8({ data: { id: alvo } });
      setRequests((prev) =>
        r.registroApagado
          ? prev.filter((x) => x.id !== alvo)
          : prev.map((x) => (x.id === alvo ? { ...x, f8: undefined } : x)),
      );
      toast.success("Ficha F8 excluída com sucesso");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao excluir a ficha.");
    } finally {
      setDeleteTarget(null);
    }
  }
  const [manual, setManual] = useState({
    cliente: "",
    produto: "",
    largura: "",
    altura: "",
    profundidade: "",
  });
  const [selectedClient, setSelectedClient] = useState<ClientRecord | null>(null);
  const [clientQuery, setClientQuery] = useState("");
  const [clientSuggestions, setClientSuggestions] = useState<ClientRecord[]>([]);
  const [clientOpen, setClientOpen] = useState(false);
  const [clientLoading, setClientLoading] = useState(false);
  const clientWrapRef = useRef<HTMLDivElement>(null);
  const searchClients = useServerFn(searchClientsFn);

  useEffect(() => {
    const q = clientQuery.trim();
    if (q.length < 2) {
      setClientSuggestions([]);
      return;
    }
    const t = setTimeout(() => {
      setClientLoading(true);
      searchClients({ data: { query: q } })
        .then(setClientSuggestions)
        .catch(() => setClientSuggestions([]))
        .finally(() => setClientLoading(false));
    }, 200);
    return () => clearTimeout(t);
  }, [clientQuery, searchClients]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!clientWrapRef.current?.contains(e.target as Node)) setClientOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const pickClient = (c: ClientRecord) => {
    setSelectedClient(c);
    setManual((m) => ({ ...m, cliente: c.nomeFantasia || c.name }));
    setClientQuery("");
    setClientOpen(false);
  };

  const csvRef = useRef<HTMLInputElement>(null);

  async function handleCsvImport(file: File) {
    try {
      const rows = parseF8Csv(await file.text());
      const row = rows[0];
      if (!row) {
        toast.error("Nenhum dado encontrado no arquivo.");
        return;
      }
      const dims = splitDims(row.formatoFechado);
      if (row.cliente) setSelectedClient(null);
      setManual((m) => ({
        cliente: row.cliente || m.cliente,
        produto: row.produto || m.produto,
        largura: dims[0] ?? m.largura,
        altura: dims[1] ?? m.altura,
        profundidade: dims[2] ?? m.profundidade,
      }));
      sessionStorage.setItem(F8_CSV_SESSION_KEY, JSON.stringify(row));
      toast.success("CSV importado. Confira os dados e crie a ficha.");
    } catch {
      toast.error("Não foi possível ler o arquivo CSV.");
    }
  }

  async function handleCreateManual() {
    if (!manual.cliente.trim() || !manual.produto.trim()) {
      toast.error("Informe cliente e produto.");
      return;
    }
    setCreating(true);
    const now = new Date().toISOString();
    const item = {
      itemId: newItemId(),
      modelId: "outro",
      nomeProduto: manual.produto.trim(),
      length: Number(manual.profundidade) || 0,
      width: Number(manual.largura) || 0,
      height: Number(manual.altura) || 0,
      material: "",
      gramatura: "",
      cores: "",
      quantity: "",
      finishings: [],
      observations: "",
      attachments: [],
    } as unknown as RequestItem;
    const req: PackagingRequest = {
      id: newF8ManualId(),
      createdAt: now,
      updatedAt: now,
      status: "Finalizado",
      client: selectedClient
        ? {
            ...emptyClient(),
            ...Object.fromEntries(Object.entries(selectedClient).filter(([k]) => k !== "id")),
            clienteId: selectedClient.id,
            name: selectedClient.name,
          }
        : { ...emptyClient(), name: manual.cliente.trim() },
      items: [item],
      semSod: true,
      origemRegistro: "F8_MANUAL",
    };
    try {
      await saveRequest({ data: { request: req } });
      toast.success("Ficha F8 manual criada.");
      void navigate({ href: caminhoFicha(req.id) });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao criar ficha.");
    } finally {
      setCreating(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    fetchList()
      .then((data) => setRequests(data))
      .catch((e) => toast.error(e instanceof Error ? e.message : "Falha ao carregar."))
      .finally(() => setLoading(false));
  }, [fetchList]);

  const aprovacoes = useUltimasAprovacoes();
  const finalizados = useMemo(() => {
    const q = query.trim().toLowerCase();
    let base = requests.filter(
      (r) =>
        (r.origemRegistro === "F8_MANUAL" || r.status === "Finalizado") &&
        liberadosF8(r.items).length > 0,
    );
    if (q) {
      base = base.filter(
        (r) =>
          liberadosF8(r.items).some((it) => norm(it.nomeProduto ?? "").includes(norm(q))) ||
          norm(clientDisplayName(r.client)).includes(norm(q)) ||
          r.id.toLowerCase().includes(q) ||
          (r.client.name ?? "").toLowerCase().includes(q) ||
          (r.client.nomeFantasia ?? "").toLowerCase().includes(q) ||
          (r.client.cnpj ?? "").replace(/\D/g, "").includes(q.replace(/\D/g, "") || "\u0000") ||
          (r.tituloConjugacao ?? "").toLowerCase().includes(q),
      );
    }
    return [...base].sort((a, b) => {
      const da = new Date(a.createdAt ?? 0).getTime();
      const db = new Date(b.createdAt ?? 0).getTime();
      return sort === "recent" ? db - da : da - db;
    });
  }, [requests, query, sort]);

  const searching = query.trim().length > 0;
  const groups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        items: PackagingRequest[];
        latest: string;
        pendentes: number;
        aprovadas: number;
      }
    >();
    for (const r of finalizados) {
      const key = clientBrandKey(r.client) || "SEM CLIENTE";
      let g = map.get(key);
      if (!g) {
        g = { key, name: key, items: [], latest: "", pendentes: 0, aprovadas: 0 };
        map.set(key, g);
      }
      g.items.push(r);
      const d = r.updatedAt ?? r.createdAt ?? "";
      if (d > g.latest) g.latest = d;
      if (r.f8?.statusF8 === "Aprovado (Liberado produção)") g.aprovadas++;
      else g.pendentes++;
    }
    // finalizados already sorted; Map keeps first-seen order (most recent/oldest per sort)
    return [...map.values()];
  }, [finalizados]);

  const toggleFolder = (key: string) =>
    setOpenFolders((prev) => {
      const n = new Set(prev);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  const renderCard = (r: PackagingRequest) => {
    const aprov = aprovacoes[r.id];
    const liberados = liberadosF8(r.items);
    const itemCount = liberados.length;
    const nomes = liberados.map((it) => it.nomeProduto?.trim()).filter(Boolean) as string[];
    const hit =
      searching && liberados.some((it) => norm(it.nomeProduto ?? "").includes(norm(query.trim())));
    return (
      <article
        key={r.id}
        className={`flex flex-col gap-4 rounded-lg border bg-card p-5 shadow-md transition hover:border-input hover:shadow-lg ${hit ? "border-status-setup ring-2 ring-status-setup" : "border-border"}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="texto-codigo texto-body peso-titulo tracking-wider text-foreground">
            {formatSodId(r.id)}
          </div>
          <F8StatusBadge status={r.f8?.statusF8} />
        </div>
        {aprov && <AprovacaoStatusBadge a={aprov} />}

        <div className="space-y-1">
          <h2 className="line-clamp-2 texto-body peso-medio leading-tight text-foreground">
            {clientDisplayName(r.client, "Cliente sem nome")}
          </h2>
          {r.isConjugada && (
            <p className="break-words texto-small peso-medio text-primary">
              {r.tituloConjugacao} · {r.itensConjugados?.length ?? 0} produtos
            </p>
          )}
          <div className="flex items-center justify-between texto-small text-muted-foreground">
            <span>{formatDate(r.createdAt)}</span>
            <span>
              {itemCount} {itemCount === 1 ? "item" : "itens"}
            </span>
          </div>
          {nomes.length > 0 && (
            <p className="line-clamp-2 texto-small text-muted-foreground" title={nomes.join(" · ")}>
              {nomes.join(" · ")}
            </p>
          )}
        </div>

        <div className="mt-auto flex items-center gap-2">
          <a
            href={caminhoFicha(r.id)}
            className="flex-1 rounded-lg bg-primary px-3 py-2 text-center texto-body peso-medio text-primary-foreground fluido hover:bg-primary-hover"
          >
            Gerenciar Ficha F8
          </a>
          <button
            onClick={() => setDeleteTarget(r.id)}
            title="Excluir Ficha F8"
            aria-label={`Excluir ficha ${formatSodId(r.id)}`}
            type="button"
            className="shrink-0 cursor-pointer rounded-lg border border-destructive p-2 text-destructive transition hover:bg-status-parada-bg"
          >
            <Trash2 className="size-icone-sm" />
          </button>
        </div>
      </article>
    );
  };

  return (
    <Pagina
      sobretitulo={modulo.nome}
      modulo={modulo}
      titulo="Dashboard F8 — Produção"
      descricao="Acompanhe as solicitações prontas para F8 e Aprovação de Arte."
      acoes={
        <>
          <Button onClick={() => setShowManual(true)}>
            <Plus aria-hidden />
            Criar F8 Manual
          </Button>
          <Button variant="outline" onClick={() => setShowConjugada(true)}>
            <Plus aria-hidden />
            Nova F8 Conjugada
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {showConjugada && (
          <F8ConjugadaModal
            onClose={() => setShowConjugada(false)}
            onCreated={(id) => {
              setShowConjugada(false);
              void navigate({ href: caminhoFicha(id) });
            }}
          />
        )}
        {showManual && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4">
            <div className="w-full max-w-lg rounded-lg bg-card p-6 shadow-lg">
              <h2 className="texto-h3 peso-titulo text-foreground">Criar Ficha F8 Manual</h2>
              <p className="mt-1 texto-small text-muted-foreground">
                Para trabalhos antigos sem SOD de origem.
              </p>
              <div className="mt-4 grid gap-3">
                <div className="texto-small peso-medio text-muted-foreground">
                  Cliente
                  {selectedClient ? (
                    <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-border bg-muted px-3 py-2 texto-body font-normal text-foreground">
                      <span className="truncate">
                        {selectedClient.codigoCliente && (
                          <span className="mr-2 rounded-sm bg-muted px-1.5 py-0.5 texto-codigo texto-small peso-medio text-muted-foreground">
                            [{selectedClient.codigoCliente}]
                          </span>
                        )}
                        {[selectedClient.nomeFantasia, selectedClient.name]
                          .filter(Boolean)
                          .join(" / ")}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClient(null);
                          setManual((m) => ({ ...m, cliente: "" }));
                        }}
                        className="texto-small peso-medio text-muted-foreground hover:text-foreground"
                      >
                        Trocar
                      </button>
                    </div>
                  ) : (
                    <div className="relative mt-1" ref={clientWrapRef}>
                      <Search className="pointer-events-none absolute left-3 top-2.5 size-icone-sm text-muted-foreground" />
                      <input
                        value={clientQuery || manual.cliente}
                        onChange={(e) => {
                          setClientQuery(e.target.value);
                          setManual((m) => ({ ...m, cliente: e.target.value }));
                          setClientOpen(true);
                        }}
                        onFocus={() => setClientOpen(true)}
                        placeholder="Buscar por código, nome fantasia, razão social ou CNPJ"
                        autoComplete="off"
                        className="w-full rounded-lg border border-border py-2 pl-9 pr-8 texto-body font-normal text-foreground outline-none focus:border-input"
                      />
                      {clientLoading && (
                        <LoaderCircle className="absolute right-3 top-2.5 size-icone-sm animate-spin text-muted-foreground" />
                      )}
                      {clientOpen && clientQuery.trim().length >= 2 && (
                        <ul className="absolute z-30 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-border bg-card shadow-lg">
                          {clientSuggestions.map((c) => (
                            <li key={c.id}>
                              <button
                                type="button"
                                onClick={() => pickClient(c)}
                                className="block w-full px-3 py-2 text-left texto-body font-normal hover:bg-muted"
                              >
                                {c.codigoCliente && (
                                  <span className="mr-2 rounded-sm bg-muted px-1.5 py-0.5 texto-codigo texto-small peso-medio text-muted-foreground">
                                    [{c.codigoCliente}]
                                  </span>
                                )}
                                <span className="peso-medio uppercase text-foreground">
                                  {c.nomeFantasia || c.name}
                                </span>
                                {c.nomeFantasia && c.name !== c.nomeFantasia && (
                                  <span className="block texto-small text-muted-foreground">
                                    {c.name}
                                  </span>
                                )}
                                {c.cnpj && (
                                  <span className="text-muted-foreground">
                                    {" "}
                                    — CNPJ: {formatCNPJ(c.cnpj)}
                                  </span>
                                )}
                              </button>
                            </li>
                          ))}
                          {!clientLoading && clientSuggestions.length === 0 && (
                            <li className="px-3 py-3 texto-body font-normal text-muted-foreground">
                              Nenhum cliente encontrado — o nome digitado será usado como texto.
                            </li>
                          )}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
                <label className="texto-small peso-medio text-muted-foreground">
                  Produto
                  <input
                    value={manual.produto}
                    onChange={(e) => setManual((m) => ({ ...m, produto: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-border px-3 py-2 texto-body font-normal text-foreground outline-none focus:border-input"
                  />
                </label>
                <div className="grid grid-cols-3 gap-3">
                  {(["largura", "altura", "profundidade"] as const).map((k) => (
                    <label
                      key={k}
                      className="texto-small peso-medio capitalize text-muted-foreground"
                    >
                      {k} (mm)
                      <input
                        type="number"
                        value={manual[k]}
                        onChange={(e) => setManual((m) => ({ ...m, [k]: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-border px-3 py-2 texto-body font-normal text-foreground outline-none focus:border-input"
                      />
                    </label>
                  ))}
                </div>
              </div>
              <div className="mt-4">
                <input
                  ref={csvRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleCsvImport(f);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => csvRef.current?.click()}
                  className="rounded-lg border border-border px-3 py-2 texto-small peso-medio text-muted-foreground transition hover:bg-muted"
                >
                  <FileUp aria-hidden className="mr-1 inline size-icone-sm" />
                  Importar Dados via CSV
                </button>
                <p className="mt-1 texto-small text-muted-foreground">
                  Colunas aceitas: cliente, produto, substrato, formato_aberto, formato_fechado,
                  codigo_faca, aproveitamento, tipo_impressao, lados, pantones.
                </p>
              </div>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  onClick={() => setShowManual(false)}
                  className="rounded-lg border border-border px-4 py-2 texto-body peso-medio text-muted-foreground"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleCreateManual}
                  disabled={creating}
                  className="rounded-lg bg-primary px-4 py-2 texto-body peso-medio text-primary-foreground disabled:opacity-60"
                >
                  {creating ? "Criando..." : "Criar e abrir F8"}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[16.25rem] flex-1 max-w-md">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="pointer-events-none absolute left-3 top-1/2 size-icone-sm -translate-y-1/2 text-muted-foreground"
            >
              <circle cx={11} cy={11} r={7} />
              <path d="m20 20-3.5-3.5" strokeLinecap="round" />
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por cliente, produto ou código SOD/F8..."
              className="w-full rounded-lg border border-border bg-card pl-9 pr-3 py-2 texto-body text-foreground outline-none transition focus:border-input focus:ring-2 focus:ring-border"
            />
          </div>
          <p className="texto-small text-muted-foreground">
            {finalizados.length} de {finalizados.length} ficha(s)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOrder)}
            className="rounded-lg border border-border bg-card px-3 py-2 texto-body text-foreground outline-none transition focus:border-input focus:ring-2 focus:ring-border"
          >
            <option value="recent">Mais recentes</option>
            <option value="oldest">Mais antigas</option>
          </select>
          <div className="inline-flex rounded-lg border border-border bg-card p-0.5 texto-body">
            <button
              type="button"
              onClick={() => setViewMode("grouped")}
              aria-pressed={viewMode === "grouped"}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${viewMode === "grouped" ? "bg-foreground text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
            >
              <Folder className="size-icone-sm" /> Agrupado por Cliente
            </button>
            <button
              type="button"
              onClick={() => setViewMode("all")}
              aria-pressed={viewMode === "all"}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${viewMode === "all" ? "bg-foreground text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
            >
              <LayoutGrid className="size-icone-sm" /> Todos os Cards
            </button>
          </div>
        </div>
      </div>

      {!loading && finalizados.length === 0 && (
        <div className="rounded-lg border border-border bg-card p-8 text-center text-muted-foreground">
          Nenhuma solicitação finalizada no momento.
        </div>
      )}

      {viewMode === "all" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {finalizados.map(renderCard)}
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => {
            const open = searching || openFolders.has(g.key);
            return (
              <section key={g.key} className="rounded-lg border border-border bg-card shadow-sm">
                <button
                  type="button"
                  onClick={() => toggleFolder(g.key)}
                  aria-expanded={open}
                  className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left sm:flex sm:justify-between"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {open ? (
                      <FolderOpen className="size-icone-md shrink-0 text-status-setup-fg" />
                    ) : (
                      <Folder className="size-icone-md shrink-0 text-status-setup-fg" />
                    )}
                    <span className="truncate texto-body peso-titulo tracking-wide text-foreground">
                      {g.name}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center justify-end gap-1.5 texto-small">
                    <span className="rounded-full bg-muted px-2 py-0.5 peso-medio text-muted-foreground">
                      {g.items.length} {g.items.length === 1 ? "ficha" : "fichas"}
                    </span>
                    {g.pendentes > 0 && (
                      <span className="rounded-full bg-status-setup-bg px-2 py-0.5 peso-medio text-status-setup-fg">
                        {g.pendentes} pendente{g.pendentes === 1 ? "" : "s"}
                      </span>
                    )}
                    {g.aprovadas > 0 && (
                      <span className="rounded-full bg-status-concluida-bg px-2 py-0.5 peso-medio text-status-concluida-fg">
                        {g.aprovadas} aprovada{g.aprovadas === 1 ? "" : "s"}
                      </span>
                    )}
                    <span className="hidden text-muted-foreground sm:inline">
                      Atualizado {formatDate(g.latest)}
                    </span>
                    <ChevronDown
                      className={`size-icone-sm shrink-0 text-muted-foreground transition ${open ? "rotate-180" : ""}`}
                    />
                  </span>
                </button>
                {open && (
                  <div className="grid grid-cols-1 gap-4 border-t border-border p-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                    {g.items.map(renderCard)}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <ConfirmDelete
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Excluir Ficha F8"
        description="Deseja realmente excluir esta Ficha F8? Os dados técnicos da ficha serão removidos; a S.O.D. de origem e o pedido continuam (a ficha manual, sem S.O.D., é apagada por inteiro)."
        confirmLabel="Sim, excluir"
      />
    </Pagina>
  );
}
