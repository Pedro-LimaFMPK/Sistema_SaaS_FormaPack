/** Documentos e vencimentos (S2 /documentos): licenças por empresa, versões e laudos. */
import { Fragment, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Archive,
  ChevronDown,
  ChevronRight,
  Eye,
  FolderOpen,
  Info,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { CardKpi } from "@/components/ds/Card";
import { DialogoConfirmar } from "@/components/ds/DialogoFormulario";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { logAudit } from "@/lib/s2/auditoria";
import { db } from "@/lib/s2/db";
import { docPurpose } from "@/lib/s2/doc-purpose";
import {
  CATEGORIES,
  DOC_STATUSES,
  daysUntil,
  formatCnpj,
  formatDate,
  openPdf,
  renewalLabel,
  resolverVersoes,
  useDocumentos,
  useEmissores,
  useRefreshAll,
  useSubelementos,
  useTodasVersoes,
  type Documento,
  type Emissor,
} from "@/lib/s2/gestao";
import type { PropsTela } from "@/telas/registro";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogoConteudo,
  DialogoDescricao,
  DialogoTitulo,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui";
import { IssuerDialog, StatusDoc } from "./comum";
import {
  DocumentDetailDialog,
  DocumentDialog,
  DocumentFilesPanel,
  DocumentUpdateDialog,
  ExpiryAlertDialog,
} from "./dialogos";

export default function TelaDocumentos({ modulo, secao }: PropsTela) {
  const { data: docs = [], isLoading } = useDocumentos();
  const refresh = useRefreshAll();
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState("todos");
  const [category, setCategory] = useState("todas");
  const [editing, setEditing] = useState<Documento | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [issuerOpen, setIssuerOpen] = useState(false);
  const [detail, setDetail] = useState<Documento | null>(null);
  const [updating, setUpdating] = useState<Documento | null>(null);
  const [inactivating, setInactivating] = useState<Documento | null>(null);
  const [removing, setRemoving] = useState<Documento | null>(null);
  const [reason, setReason] = useState("");
  const [changing, setChanging] = useState(false);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const { data: subelementos = [] } = useSubelementos();
  const { data: versoes = [] } = useTodasVersoes();
  const { data: emissores = [] } = useEmissores();

  const metrics = useMemo(() => {
    let ativos = 0;
    let vencendo = 0;
    let vencidos = 0;
    let renovacao = 0;
    for (const d of docs) {
      const { vigente } = resolverVersoes(
        d,
        versoes.filter((v) => v.document_id === d.id),
      );
      const dias = daysUntil(vigente ? vigente.vencimento : d.expiry_date);
      const inativo = d.status === "Inativo";
      const vencido = !inativo && (d.status === "Vencido" || (dias !== null && dias < 0));
      if (!inativo && !vencido) ativos += 1;
      if (!inativo && dias !== null && dias >= 0 && dias <= 60) vencendo += 1;
      if (vencido) vencidos += 1;
      if (["Em Cotação", "Em Análise", "Aguardando Emissão"].includes(d.status)) renovacao += 1;
    }
    return { ativos, vencendo, vencidos, renovacao };
  }, [docs, versoes]);

  const filtered = docs.filter(
    (d) =>
      d.name.toLowerCase().includes(term.toLowerCase()) &&
      (status === "todos" || d.status === status) &&
      (category === "todas" || d.category === category),
  );

  const groups = useMemo(() => {
    const map = new Map<string, { emissor: Emissor | null; docs: Documento[] }>();
    for (const d of filtered) {
      const key = d.issuer_id ?? "__sem_empresa__";
      if (!map.has(key))
        map.set(key, { emissor: emissores.find((e) => e.id === d.issuer_id) ?? null, docs: [] });
      map.get(key)?.docs.push(d);
    }
    return Array.from(map, ([key, value]) => ({ key, ...value }));
  }, [filtered, emissores]);

  async function remove(doc: Documento) {
    const { error } = await db().from("documents").delete().eq("id", doc.id);
    setRemoving(null);
    if (error) return void toast.error(error.message);
    refresh();
    await logAudit("EXCLUIU", `Documento: ${doc.name}`, `Categoria: ${doc.category}`);
    toast.success("Documento excluído.");
  }

  async function inactivate() {
    if (!inactivating || !reason.trim()) return;
    setChanging(true);
    const motivo = reason.trim();
    const { error } = await db()
      .from("documents")
      .update({ status: "Inativo", inactivation_reason: motivo })
      .eq("id", inactivating.id);
    setChanging(false);
    if (error) return void toast.error(error.message);
    await logAudit("DESATIVOU", `Documento: ${inactivating.name}`, `Motivo: ${motivo}`);
    setInactivating(null);
    setReason("");
    refresh();
    toast.success("Documento inativado.");
  }

  async function reactivate(doc: Documento) {
    const { error } = await db()
      .from("documents")
      .update({ status: "Vigente", inactivation_reason: null })
      .eq("id", doc.id);
    if (error) return void toast.error(error.message);
    await logAudit("REATIVOU", `Documento: ${doc.name}`, "Status: Vigente");
    refresh();
    toast.success("Documento reativado.");
  }

  const alternar = (lista: string[], id: string) =>
    lista.includes(id) ? lista.filter((k) => k !== id) : [...lista, id];

  return (
    <Pagina
      sobretitulo={modulo.nome}
      modulo={modulo}
      titulo={secao.nome}
      descricao="Gestão de documentações e licenças corporativas, versões e laudos."
      acoes={
        <>
          <Button asChild>
            <Link
              to="/$modulo/$secao/$id"
              params={{ modulo: "financeiro", secao: "documentos", id: "novo" }}
            >
              <Plus aria-hidden /> Cadastrar novo documento
            </Link>
          </Button>
          <Button variant="outline" onClick={() => setIssuerOpen(true)}>
            <Plus aria-hidden /> Cadastrar nova empresa
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <CardKpi rotulo="Total de documentos ativos" valor={String(metrics.ativos)} />
        <CardKpi rotulo="Vencendo nos próximos 60 dias" valor={String(metrics.vencendo)} />
        <CardKpi rotulo="Documentos vencidos" valor={String(metrics.vencidos)} />
        <CardKpi rotulo="Em processo de renovação" valor={String(metrics.renovacao)} />
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1 md:max-w-md">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label="Buscar por nome do documento"
            placeholder="Buscar por nome do documento…"
            className="pl-9"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row md:ml-auto">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger aria-label="Filtrar por status" className="sm:w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os status</SelectItem>
              {DOC_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
              <SelectItem value="Inativo">Inativo</SelectItem>
            </SelectContent>
          </Select>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger aria-label="Filtrar por categoria" className="sm:w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as categorias</SelectItem>
              {CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading ? <p className="text-muted-foreground">Carregando documentos…</p> : null}

      {groups.map((g) => {
        const fechado = collapsed.includes(g.key);
        return (
          <section
            key={g.key}
            className="overflow-hidden rounded-lg border border-border bg-card shadow-sm"
          >
            <button
              type="button"
              aria-expanded={!fechado}
              onClick={() => setCollapsed((p) => alternar(p, g.key))}
              className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 bg-sidebar px-5 py-3 text-left text-sidebar-foreground"
            >
              {fechado ? (
                <ChevronRight aria-hidden className="size-icone-sm" />
              ) : (
                <ChevronDown aria-hidden className="size-icone-sm" />
              )}
              <span className="peso-titulo uppercase">
                {g.emissor ? g.emissor.name : "Sem empresa"}
              </span>
              {g.emissor?.cnpj ? <span className="num">{formatCnpj(g.emissor.cnpj)}</span> : null}
              <span className="ml-auto rounded-full bg-sidebar-accent px-3 py-0.5 texto-small text-sidebar-accent-foreground">
                {g.docs.length} {g.docs.length === 1 ? "documento" : "documentos"}
              </span>
            </button>
            {!fechado && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-3xl texto-body">
                  <thead className="border-b border-border text-left texto-rotulo text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Nome da certificação</th>
                      <th className="px-3 py-3">Classificação</th>
                      <th className="px-3 py-3">Emissão</th>
                      <th className="px-3 py-3">Vencimento</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {g.docs.map((d) => {
                      const subs = subelementos.filter((s) => s.document_id === d.id);
                      const aberto = expanded.includes(d.id);
                      const { vigente } = resolverVersoes(
                        d,
                        versoes.filter((v) => v.document_id === d.id),
                      );
                      const emissao = vigente ? vigente.emissao : d.issue_date;
                      const vencimento = vigente ? vigente.vencimento : d.expiry_date;
                      const proximo = subs
                        .map((s) => s.expiry_date)
                        .filter((v): v is string => !!v)
                        .sort()[0];
                      const dias = daysUntil(vencimento);
                      const statusEfetivo =
                        d.status === "Inativo"
                          ? d.status
                          : dias != null && dias < 0
                            ? "Vencido"
                            : d.status;
                      const ciclo = renewalLabel(d.renewal_frequency, d.renewal_custom_days);
                      return (
                        <Fragment key={d.id}>
                          <tr className="align-middle hover:bg-muted/40">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  aria-label={aberto ? "Recolher arquivos" : "Expandir arquivos"}
                                  aria-expanded={aberto}
                                  onClick={() => setExpanded((p) => alternar(p, d.id))}
                                  className="shrink-0 text-muted-foreground hover:text-foreground"
                                >
                                  {aberto ? (
                                    <ChevronDown aria-hidden className="size-icone-sm" />
                                  ) : (
                                    <ChevronRight aria-hidden className="size-icone-sm" />
                                  )}
                                </button>
                                <span className="peso-medio">{d.name}</span>
                                {subs.length > 0 ? (
                                  <span
                                    className="rounded-full bg-muted px-2 py-0.5 texto-small"
                                    title="Laudos correlacionados"
                                  >
                                    {subs.length}
                                  </span>
                                ) : null}
                                <TooltipProvider>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <button
                                        type="button"
                                        aria-label={`Por que ${d.name} é necessário`}
                                        className="cursor-help text-muted-foreground hover:text-foreground"
                                      >
                                        <Info aria-hidden className="size-icone-sm" />
                                      </button>
                                    </TooltipTrigger>
                                    <TooltipContent className="max-w-72 whitespace-normal">
                                      {docPurpose(d)}
                                    </TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              </div>
                              {ciclo ? (
                                <span className="mt-1 ml-6 inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 texto-small whitespace-nowrap text-muted-foreground">
                                  <RefreshCw aria-hidden className="size-3" />
                                  Frequência: {ciclo}
                                </span>
                              ) : null}
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">{d.category}</td>
                            <td className="px-3 py-3 whitespace-nowrap num">
                              {formatDate(emissao)}
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap num">
                              {vencimento ? formatDate(vencimento) : "Indeterminado"}
                              {proximo && vencimento && proximo < vencimento ? (
                                <span className="mt-0.5 block texto-small whitespace-normal text-muted-foreground">
                                  laudo correlacionado vence em {formatDate(proximo)}
                                </span>
                              ) : null}
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-1.5">
                                <StatusDoc status={statusEfetivo} />
                                {d.status === "Inativo" && d.inactivation_reason ? (
                                  <span
                                    className="texto-small text-muted-foreground"
                                    title={d.inactivation_reason}
                                  >
                                    Motivo: {d.inactivation_reason}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-nowrap items-center justify-end gap-1">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setEditing(d);
                                    setFormOpen(true);
                                  }}
                                >
                                  <Pencil aria-hidden /> Editar
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => setUpdating(d)}>
                                  <Upload aria-hidden /> Incluir atualização
                                </Button>
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      aria-label={`Mais ações de ${d.name}`}
                                    >
                                      <MoreHorizontal aria-hidden />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                      onSelect={() =>
                                        void openPdf(vigente?.url ?? d.file_url).then(
                                          (ok) =>
                                            !ok &&
                                            toast.info(
                                              "Este documento ainda não possui PDF anexado.",
                                            ),
                                        )
                                      }
                                    >
                                      <Eye aria-hidden /> Visualizar PDF
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => setDetail(d)}>
                                      <FolderOpen aria-hidden /> Histórico
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onSelect={() => {
                                        if (d.status === "Inativo") void reactivate(d);
                                        else {
                                          setReason("");
                                          setInactivating(d);
                                        }
                                      }}
                                    >
                                      {d.status === "Inativo" ? (
                                        <RotateCcw aria-hidden />
                                      ) : (
                                        <Archive aria-hidden />
                                      )}
                                      {d.status === "Inativo"
                                        ? "Reativar documento"
                                        : "Inativar documento"}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      className="text-destructive"
                                      onSelect={() => setRemoving(d)}
                                    >
                                      <Trash2 aria-hidden /> Excluir documento
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </td>
                          </tr>
                          {aberto ? (
                            <tr className="bg-muted/30">
                              <td colSpan={6} className="px-5 py-3">
                                <DocumentFilesPanel
                                  documento={d}
                                  versoes={versoes.filter((v) => v.document_id === d.id)}
                                  subelementos={subs}
                                />
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
      {!isLoading && filtered.length === 0 ? (
        <p className="rounded-lg border border-border bg-card px-4 py-10 text-center text-muted-foreground">
          Nenhum documento encontrado.
        </p>
      ) : null}

      <ExpiryAlertDialog documentos={docs} />
      <IssuerDialog open={issuerOpen} onOpenChange={setIssuerOpen} />
      <DocumentDialog open={formOpen} onOpenChange={setFormOpen} documento={editing} />
      <DocumentUpdateDialog documento={updating} onOpenChange={(o) => !o && setUpdating(null)} />
      <DocumentDetailDialog documento={detail} onOpenChange={(o) => !o && setDetail(null)} />
      <DialogoConfirmar
        aberto={!!removing}
        aoFechar={() => setRemoving(null)}
        titulo="Excluir documento"
        texto={`Excluir “${removing?.name ?? ""}” com versões e laudos? Esta ação não pode ser desfeita.`}
        rotulo="Excluir documento"
        aoConfirmar={() => removing && void remove(removing)}
      />
      <Dialog
        open={!!inactivating}
        onOpenChange={(o) => {
          if (!o && !changing) {
            setInactivating(null);
            setReason("");
          }
        }}
      >
        <DialogoConteudo className="w-[min(92vw,32rem)]">
          <DialogHeader>
            <DialogoTitulo>Inativar documento</DialogoTitulo>
            <DialogoDescricao>
              Informe por que “{inactivating?.name}” será inativado.
            </DialogoDescricao>
          </DialogHeader>
          <div className="flex flex-col gap-1">
            <Label htmlFor="motivo-inativacao">Motivo da inativação</Label>
            <Textarea
              id="motivo-inativacao"
              rows={4}
              autoFocus
              placeholder="Descreva o motivo da inativação"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={changing} onClick={() => setInactivating(null)}>
              Cancelar
            </Button>
            <Button disabled={!reason.trim() || changing} onClick={() => void inactivate()}>
              {changing ? "Inativando…" : "Confirmar inativação"}
            </Button>
          </DialogFooter>
        </DialogoConteudo>
      </Dialog>
    </Pagina>
  );
}
