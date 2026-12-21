/** Porte de S1 src/components/OrdensProducao.tsx — O.P. por pedido, subelementos e anexos. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileText,
  LoaderCircle,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger, caminhoFicha } from "./ui";
import { supabase } from "@/lib/supabase/client";
import { getRequestFn } from "@/lib/s1/requests.functions";
import {
  SUB_STATUSES,
  SUB_TIPOS,
  addAnexoFn,
  addSubelementoFn,
  deleteAnexoFn,
  deleteSubelementoFn,
  generateSubelementosFn,
  listAnexosFn,
  listOrdensFn,
  updateSubelementoFn,
  type OpAnexo,
  type OrdemProducao,
  type SubStatus,
  type SubTipo,
  type Subelemento,
} from "@/lib/s1/op-subelementos.functions";

const STATUS_CLS: Record<SubStatus, string> = {
  PENDENTE: "bg-status-parada text-status-on",
  ESTOQUE: "bg-status-producao text-status-on",
  SOLICITADO: "bg-status-setup text-status-setup-on",
  CONFERIDO: "bg-status-concluida text-status-on",
};
const TIPO_LABEL: Record<SubTipo, string> = {
  materia_prima: "Matéria-prima",
  ferramental: "Ferramental",
  tinta: "Tinta",
  acabamento: "Acabamento",
  checklist: "Checklist",
};

const fmt = (v?: string) => {
  if (!v) return "—";
  const [y, m, d] = v.slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : v;
};

export function OrdensProducaoList() {
  const [ordens, setOrdens] = useState<OrdemProducao[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const list = useServerFn(listOrdensFn);

  useEffect(() => {
    list()
      .then(setOrdens)
      .catch((e) => toast.error(e instanceof Error ? e.message : "Falha ao carregar OPs"))
      .finally(() => setLoading(false));
  }, [list]);

  const groups = useMemo(() => {
    const t = query.trim().toLowerCase();
    const vis = t
      ? ordens.filter((o) =>
          [o.numeroPedido, o.guiaOP, o.cliente, o.produto, o.componente]
            .join(" ")
            .toLowerCase()
            .includes(t),
        )
      : ordens;
    const map = new Map<string, OrdemProducao[]>();
    for (const o of vis) map.set(o.requestId, [...(map.get(o.requestId) ?? []), o]);
    return [...map.values()];
  }, [ordens, query]);

  return (
    <div>
      <div className="relative mb-4">
        <Search className="absolute left-3 top-3 size-icone-sm text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por pedido, guia O.P., cliente ou produto"
          className="w-full rounded-md border border-border bg-background py-2.5 pl-9 pr-3 texto-body outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </div>
      <div className="space-y-4">
        {loading && (
          <p className="rounded-lg border border-border bg-card px-6 py-14 text-center texto-body text-muted-foreground">
            Carregando ordens...
          </p>
        )}
        {!loading && groups.length === 0 && (
          <p className="rounded-lg border border-border bg-card px-6 py-14 text-center texto-body text-muted-foreground">
            Nenhuma ordem de produção encontrada. As OPs aparecem quando um pedido é cadastrado.
          </p>
        )}
        {groups.map((g) => (
          <div
            key={g[0].requestId}
            className="overflow-hidden rounded-lg border border-border bg-card shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/50 px-4 py-2 texto-small">
              <span className="peso-titulo text-foreground">
                Pedido {g[0].numeroPedido} · {g[0].cliente}
              </span>
              <span className="text-muted-foreground">
                {g[0].statusPedido} · Entrega {fmt(g[0].previsaoEntrega)}
              </span>
            </div>
            {g.map((o) => {
              const isOpen = open === o.opId;
              return (
                <div key={o.opId} className="border-b border-border last:border-0">
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? null : o.opId)}
                    className="grid w-full grid-cols-[1.5rem_1fr] items-center gap-3 px-4 py-3 text-left hover:bg-muted/30 sm:grid-cols-[1.5rem_8.75rem_1fr]"
                  >
                    {isOpen ? (
                      <ChevronDown className="size-icone-sm text-primary" />
                    ) : (
                      <ChevronRight className="size-icone-sm text-muted-foreground" />
                    )}
                    <span className="texto-codigo texto-body peso-titulo text-primary">
                      {o.guiaOP ? `O.P. ${o.guiaOP}` : "O.P. —"}
                    </span>
                    <span className="min-w-0">
                      <strong className="block truncate texto-body text-foreground">
                        {o.produto}
                      </strong>
                      {o.componente !== o.produto && (
                        <span className="block truncate texto-small text-muted-foreground">
                          {o.componente}
                        </span>
                      )}
                    </span>
                  </button>
                  {isOpen && (
                    <Tabs defaultValue="sub" className="bg-muted/20 px-4 pb-4 pt-2 sm:pl-10">
                      <TabsList>
                        <TabsTrigger value="sub">
                          <ClipboardList aria-hidden className="size-icone-sm" /> Subelementos
                        </TabsTrigger>
                        <TabsTrigger value="files">
                          <Paperclip aria-hidden className="size-icone-sm" /> Arquivos e Anexos
                        </TabsTrigger>
                      </TabsList>
                      <TabsContent value="sub">
                        <SubTable op={o} />
                      </TabsContent>
                      <TabsContent value="files">
                        <OpAnexos op={o} />
                      </TabsContent>
                    </Tabs>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function SubTable({ op }: { op: OrdemProducao }) {
  const [rows, setRows] = useState<Subelemento[] | null>(null);
  const [newNome, setNewNome] = useState("");
  const [newTipo, setNewTipo] = useState<SubTipo>("checklist");
  const [regen, setRegen] = useState(false);
  const generate = useServerFn(generateSubelementosFn);
  const update = useServerFn(updateSubelementoFn);
  const add = useServerFn(addSubelementoFn);
  const del = useServerFn(deleteSubelementoFn);

  useEffect(() => {
    generate({ data: { opId: op.opId } })
      .then(setRows)
      .catch((e) => {
        toast.error(e instanceof Error ? e.message : "Falha ao carregar subelementos");
        setRows([]);
      });
  }, [generate, op.opId]);

  const patch = async (row: Subelemento, p: Partial<Subelemento>) => {
    setRows((r) => r?.map((x) => (x.id === row.id ? { ...x, ...p } : x)) ?? null);
    try {
      const saved = await update({ data: { id: row.id, patch: p } });
      setRows((r) => r?.map((x) => (x.id === row.id ? saved : x)) ?? null);
    } catch (e) {
      setRows((r) => r?.map((x) => (x.id === row.id ? row : x)) ?? null);
      toast.error(e instanceof Error ? e.message : "Falha ao salvar");
    }
  };
  const cycle = (s: SubStatus): SubStatus =>
    SUB_STATUSES[(SUB_STATUSES.indexOf(s) + 1) % SUB_STATUSES.length];

  const onAdd = async () => {
    if (!newNome.trim()) return;
    try {
      const row = await add({ data: { opId: op.opId, nome: newNome, tipo: newTipo } });
      setRows((r) => [...(r ?? []), row]);
      setNewNome("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao adicionar");
    }
  };

  const onRegen = async () => {
    if (
      !confirm(
        "Recriar os subelementos a partir da F8? Datas, observações e status atuais serão perdidos.",
      )
    )
      return;
    setRegen(true);
    try {
      setRows(await generate({ data: { opId: op.opId, force: true } }));
      toast.success("Subelementos recriados a partir da F8.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao recriar");
    } finally {
      setRegen(false);
    }
  };

  const cell =
    "w-full rounded-sm border border-transparent bg-transparent px-1.5 py-1 texto-small outline-none hover:border-border focus:border-primary focus:bg-background";

  if (!rows)
    return (
      <div className="flex items-center gap-2 py-6 texto-body text-muted-foreground">
        <LoaderCircle className="size-icone-sm animate-spin" /> Carregando subelementos...
      </div>
    );

  return (
    <div className="pt-2">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="texto-small peso-medio uppercase text-muted-foreground">
          Subelementos {!op.hasF8 && "· sem F8 — só os itens fixos foram criados"}
        </p>
        {op.hasF8 && (
          <Button variant="ghost" size="sm" onClick={onRegen} disabled={regen}>
            <RefreshCw className={regen ? "animate-spin" : ""} /> Recriar a partir da F8
          </Button>
        )}
      </div>
      <div className="overflow-x-auto rounded-md border border-border bg-card">
        <table className="w-full min-w-[61.25rem] texto-small">
          <thead>
            <tr className="border-b border-border bg-muted/60 text-left peso-medio text-muted-foreground">
              <th className="px-2 py-2">Subelemento</th>
              <th className="px-2 py-2">Tipo</th>
              <th className="px-2 py-2 text-center">Status</th>
              <th className="px-2 py-2">Solicitação</th>
              <th className="px-2 py-2">Data Prevista</th>
              <th className="px-2 py-2">Data de Chegada</th>
              <th className="px-2 py-2">Conferido por</th>
              <th className="px-2 py-2">Observação</th>
              <th className="px-2 py-2">Nº de OS</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0">
                <td className="px-2 py-1 peso-medio text-foreground">{r.nome}</td>
                <td className="px-2 py-1 text-muted-foreground">{TIPO_LABEL[r.tipo] ?? r.tipo}</td>
                <td className="px-2 py-1 text-center">
                  <button
                    type="button"
                    title="Clique para alternar o status"
                    onClick={() => patch(r, { status: cycle(r.status) })}
                    className={`min-w-24 rounded-sm px-2 py-1 texto-small peso-titulo ${STATUS_CLS[r.status]}`}
                  >
                    {r.status}
                  </button>
                </td>
                <td className="px-2 py-1">
                  <input
                    type="date"
                    className={cell}
                    value={r.data_solicitacao ?? ""}
                    onChange={(e) => patch(r, { data_solicitacao: e.target.value || null })}
                  />
                </td>
                <td className="px-2 py-1">
                  <input
                    type="date"
                    className={cell}
                    value={r.data_prevista ?? ""}
                    onChange={(e) => patch(r, { data_prevista: e.target.value || null })}
                  />
                </td>
                <td className="px-2 py-1">
                  <input
                    type="date"
                    className={cell}
                    value={r.data_chegada ?? ""}
                    onChange={(e) => patch(r, { data_chegada: e.target.value || null })}
                  />
                </td>
                <td className="px-2 py-1">
                  <BlurInput
                    className={cell}
                    value={r.conferido_por}
                    onCommit={(v) => patch(r, { conferido_por: v })}
                  />
                </td>
                <td className="px-2 py-1">
                  <BlurInput
                    className={cell}
                    value={r.observacao}
                    onCommit={(v) => patch(r, { observacao: v })}
                  />
                </td>
                <td className="px-2 py-1">
                  <BlurInput
                    className={cell}
                    value={r.numero_os}
                    onCommit={(v) => patch(r, { numero_os: v })}
                  />
                </td>
                <td className="px-1">
                  <button
                    type="button"
                    aria-label={`Remover ${r.nome}`}
                    onClick={async () => {
                      try {
                        await del({ data: { id: r.id } });
                        setRows((x) => x?.filter((y) => y.id !== r.id) ?? null);
                      } catch (e) {
                        toast.error(e instanceof Error ? e.message : "Falha ao remover");
                      }
                    }}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-icone-sm" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          value={newNome}
          onChange={(e) => setNewNome(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onAdd()}
          placeholder="Nome do subelemento (ex.: CORDÃO)"
          className="min-w-56 flex-1 rounded-md border border-border bg-background px-3 py-1.5 texto-small outline-none focus:border-primary"
        />
        <select
          value={newTipo}
          onChange={(e) => setNewTipo(e.target.value as SubTipo)}
          className="rounded-md border border-border bg-background px-2 py-1.5 texto-small"
        >
          {SUB_TIPOS.map((t) => (
            <option key={t} value={t}>
              {TIPO_LABEL[t]}
            </option>
          ))}
        </select>
        <Button size="sm" variant="outline" onClick={onAdd}>
          <Plus /> Adicionar Subelemento
        </Button>
      </div>
    </div>
  );
}

function BlurInput({
  value,
  onCommit,
  className,
}: {
  value: string | null;
  onCommit: (v: string | null) => void;
  className: string;
}) {
  const [v, setV] = useState(value ?? "");
  useEffect(() => setV(value ?? ""), [value]);
  return (
    <input
      className={className}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        if ((value ?? "") !== v) onCommit(v.trim() || null);
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

function OpAnexos({ op }: { op: OrdemProducao }) {
  const [rows, setRows] = useState<OpAnexo[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [drag, setDrag] = useState(false);
  const [doc, setDoc] = useState<string | null>(null);
  const listA = useServerFn(listAnexosFn);
  const addA = useServerFn(addAnexoFn);
  const delA = useServerFn(deleteAnexoFn);
  const getReq = useServerFn(getRequestFn);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listA({ data: { opId: op.opId } })
      .then(setRows)
      .catch((e) => {
        toast.error(e instanceof Error ? e.message : "Falha ao carregar anexos");
        setRows([]);
      });
  }, [listA, op.opId]);

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return;
    setUploading(true);
    try {
      for (const f of list) {
        if (f.size > 20 * 1024 * 1024) {
          toast.error(`${f.name}: máximo 20 MB.`);
          continue;
        }
        const path = `op-anexos/${op.requestId}/${crypto.randomUUID()}-${f.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const { error } = await supabase()
          .storage.from("request-files")
          .upload(path, f, { contentType: f.type || undefined });
        if (error) throw error;
        const row = await addA({
          data: { opId: op.opId, nome: f.name, path, mime: f.type, size: f.size },
        });
        setRows((r) => [row, ...(r ?? [])]);
      }
      toast.success("Arquivo(s) anexado(s).");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no upload");
    } finally {
      setUploading(false);
    }
  };

  const open = async (a: OpAnexo) => {
    const { data } = await supabase()
      .storage.from("request-files")
      .createSignedUrl(a.path, 3600, { download: a.nome });
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
    else toast.error("Não foi possível abrir o arquivo.");
  };

  const genDoc = async (kind: "sod" | "pedido") => {
    setDoc(kind);
    try {
      const req = await getReq({ data: { id: op.requestId } });
      if (kind === "sod") {
        const { generateBriefingPDF } = await import("@/lib/s1/pdf");
        await generateBriefingPDF(req);
      } else {
        const { generatePedidoPDF } = await import("@/lib/s1/pedido-pdf");
        await generatePedidoPDF({ client: req.client, pedido: req.pedido!, items: req.items });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao gerar documento");
    } finally {
      setDoc(null);
    }
  };

  const docBtn =
    "inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 texto-small peso-medio text-foreground hover:border-primary hover:text-primary disabled:opacity-50";

  return (
    <div className="space-y-4 pt-2">
      <div>
        <p className="mb-2 texto-small peso-medio uppercase text-muted-foreground">
          Documentos do sistema
        </p>
        <div className="flex flex-wrap gap-2">
          {op.hasF8 ? (
            <a href={caminhoFicha(op.requestId)} className={docBtn}>
              <FileText className="size-icone-sm" /> Ficha Técnica F8
            </a>
          ) : (
            <span
              className={`${docBtn} cursor-not-allowed opacity-50`}
              title="Este pedido ainda não tem F8"
            >
              <FileText className="size-icone-sm" /> Ficha Técnica F8 (sem F8)
            </span>
          )}
          <button
            type="button"
            className={docBtn}
            disabled={!op.hasSod || !!doc}
            title={op.hasSod ? "" : "Pedido sem SOD de origem"}
            onClick={() => genDoc("sod")}
          >
            {doc === "sod" ? (
              <LoaderCircle className="size-icone-sm animate-spin" />
            ) : (
              <FileText className="size-icone-sm" />
            )}{" "}
            Ficha de SOD
          </button>
          <button
            type="button"
            className={docBtn}
            disabled={!!doc}
            onClick={() => genDoc("pedido")}
          >
            {doc === "pedido" ? (
              <LoaderCircle className="size-icone-sm animate-spin" />
            ) : (
              <FileText className="size-icone-sm" />
            )}{" "}
            Pedido de Produção Comercial
          </button>
        </div>
      </div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          upload(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-8 text-center texto-body transition ${drag ? "border-primary bg-primary/5" : "border-border bg-card hover:border-primary/50"}`}
      >
        {uploading ? (
          <LoaderCircle className="size-icone-md animate-spin text-primary" />
        ) : (
          <Upload className="size-icone-md text-muted-foreground" />
        )}
        <p className="peso-medio text-foreground">Arraste arquivos aqui ou clique para enviar</p>
        <p className="texto-small text-muted-foreground">
          Comprovantes de pagamento, e-mails aprovados, facas em PDF… (até 20 MB)
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) upload(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      <div className="rounded-md border border-border bg-card">
        {!rows && (
          <p className="px-4 py-4 texto-small text-muted-foreground">Carregando anexos...</p>
        )}
        {rows?.length === 0 && (
          <p className="px-4 py-4 texto-small text-muted-foreground">Nenhum anexo manual ainda.</p>
        )}
        {rows?.map((a) => (
          <div
            key={a.id}
            className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 texto-small last:border-0"
          >
            <button
              type="button"
              onClick={() => open(a)}
              className="flex min-w-0 items-center gap-2 text-left peso-medio text-foreground hover:text-primary"
            >
              <Paperclip className="size-icone-sm shrink-0" />
              <span className="truncate">{a.nome}</span>
            </button>
            <span className="flex shrink-0 items-center gap-3 text-muted-foreground">
              {a.size ? `${(a.size / 1024 / 1024).toFixed(2)} MB` : ""} ·{" "}
              {new Date(a.created_at).toLocaleDateString("pt-BR")}
              <button
                type="button"
                aria-label={`Remover ${a.nome}`}
                onClick={async () => {
                  if (!confirm(`Remover ${a.nome}?`)) return;
                  try {
                    await delA({ data: { id: a.id } });
                    setRows((r) => r?.filter((x) => x.id !== a.id) ?? null);
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "Falha ao remover");
                  }
                }}
                className="hover:text-destructive"
              >
                <Trash2 className="size-icone-sm" />
              </button>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
