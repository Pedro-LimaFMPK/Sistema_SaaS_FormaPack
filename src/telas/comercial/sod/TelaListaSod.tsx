import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  List,
  Pencil,
  Plus,
  Repeat,
  Search,
  Trash2,
  Calculator,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ds/Card";
import { DialogoConfirmar } from "@/components/ds/DialogoFormulario";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Selo } from "@/components/ds/Selo";
import { CarregandoConteudo } from "@/components/layout/CarregandoConteudo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { clientDisplayName, clientFiscalLine } from "@/lib/s1/client-mapping";
import {
  deleteRequestFn,
  listRequestsFn,
  updateRequestStatusFn,
} from "@/lib/s1/requests.functions";
import {
  putClone,
  SOD_STATUSES,
  type PackagingRequest,
  type RequestStatus,
} from "@/lib/s1/requests";
import type { PropsTela } from "@/telas/registro";
import { cn } from "@/lib/utils";
import { exportarCsv, gerarPdfBriefing } from "./AcoesSod";
import { baixarTodosAnexos, totalAnexos } from "./arquivos";
import {
  STATUS_FILTRO,
  STATUS_TRAVADOS,
  TAMANHO_PAGINA,
  agruparPorCliente,
  chaveMes,
  editavel,
  filtrarSolicitacoes,
  indicadores,
  nomesProdutos,
  norm,
  rotuloMes,
  somenteSod,
} from "./regras";
import { StatusSod } from "./StatusSod";

/**
 * Porte de S1 /solicitacoes ("Histórico de Solicitações") e /historico-sod
 * (que só redirecionava para cá). /comercial/sod?q=…&status=… mantém os filtros
 * vindos de outras telas.
 */
const dataBR = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");

export default function TelaListaSod({ modulo }: PropsTela) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const busca0 = useRouterState({ select: (s) => s.location.search as Record<string, unknown> });
  const listar = useServerFn(listRequestsFn);
  const mudarStatus = useServerFn(updateRequestStatusFn);
  const excluir = useServerFn(deleteRequestFn);
  const q = useQuery({
    queryKey: ["sod", "lista"],
    queryFn: async () => somenteSod(await listar()),
  });
  const solicitacoes = useMemo(() => q.data ?? [], [q.data]);

  const [busca, setBusca] = useState(typeof busca0.q === "string" ? busca0.q : "");
  const [status, setStatus] = useState<string[]>(
    typeof busca0.status === "string"
      ? busca0.status
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [],
  );
  const [pagina, setPagina] = useState(1);
  const [visao, setVisao] = useState<"cliente" | "lista">("cliente");
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [excluindo, setExcluindo] = useState<string | null>(null);

  useEffect(() => setPagina(1), [busca, status]);

  const filtradas = useMemo(
    () => filtrarSolicitacoes(solicitacoes, busca, status),
    [solicitacoes, busca, status],
  );
  const ultimas = useMemo(
    () => [...solicitacoes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3),
    [solicitacoes],
  );
  const grupos = useMemo(() => agruparPorCliente(filtradas), [filtradas]);
  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / TAMANHO_PAGINA));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const paginadas = filtradas.slice(
    (paginaAtual - 1) * TAMANHO_PAGINA,
    paginaAtual * TAMANHO_PAGINA,
  );

  const atualizarLocal = (fn: (l: PackagingRequest[]) => PackagingRequest[]) =>
    qc.setQueryData<PackagingRequest[]>(["sod", "lista"], (l) => fn(l ?? []));

  async function trocarStatus(id: string, s: RequestStatus) {
    try {
      await mudarStatus({ data: { id, status: s } });
      atualizarLocal((l) => l.map((r) => (r.id === id ? { ...r, status: s } : r)));
      toast.success(`Status atualizado: ${s}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao atualizar status");
    }
  }

  async function confirmarExclusao() {
    const id = excluindo;
    setExcluindo(null);
    if (!id) return;
    try {
      await excluir({ data: { id } });
      atualizarLocal((l) => l.filter((r) => r.id !== id));
      toast.success("Solicitação removida.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao remover");
    }
  }

  const alternarStatus = (s: string) =>
    setStatus((atual) => (atual.includes(s) ? atual.filter((x) => x !== s) : [...atual, s]));

  const tabela = (linhas: PackagingRequest[]) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse texto-body">
        <thead>
          <tr>
            {["ID", "Cliente", "Data", "Embalagens", "Representante", "Status"].map((t) => (
              <th
                key={t}
                scope="col"
                className="h-9 border-b border-border bg-muted px-3 text-left font-normal whitespace-nowrap texto-rotulo text-muted-foreground"
              >
                {t}
              </th>
            ))}
            <th scope="col" className="h-9 border-b border-border bg-muted px-3">
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody className="cascata">
          {linhas.map((r, i) => (
            <tr
              key={r.id}
              style={{ "--i": i } as React.CSSProperties}
              className="fluido hover:bg-muted"
            >
              <td className="border-b border-border px-3 py-2 texto-codigo whitespace-nowrap">
                {r.id}
              </td>
              <td className="border-b border-border px-3 py-2">
                <div className="peso-medio">{clientDisplayName(r.client, "—")}</div>
                {clientFiscalLine(r.client) ? (
                  <div className="texto-small text-muted-foreground">
                    {clientFiscalLine(r.client)}
                  </div>
                ) : null}
              </td>
              <td className="border-b border-border px-3 py-2 whitespace-nowrap text-muted-foreground num">
                {dataBR(r.createdAt)}
              </td>
              <td className="border-b border-border px-3 py-2">
                <Produtos req={r} busca={busca} />
              </td>
              <td className="border-b border-border px-3 py-2">{r.client.representante || "—"}</td>
              <td className="border-b border-border px-3 py-2">
                <div className="flex flex-col items-start gap-1">
                  <StatusSod status={r.status} />
                  {STATUS_TRAVADOS.includes(r.status) ? (
                    <span className="texto-small text-muted-foreground">Gerenciado em Pedidos</span>
                  ) : (
                    <SelectNativo
                      aria-label={`Status da ${r.id}`}
                      className="w-44"
                      value={r.status}
                      onChange={(e) => void trocarStatus(r.id, e.target.value as RequestStatus)}
                    >
                      {SOD_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </SelectNativo>
                  )}
                </div>
              </td>
              <td className="border-b border-border px-3 py-2 text-right">
                <AcoesLinha
                  req={r}
                  aoDuplicar={() => {
                    putClone(r);
                    void navigate({
                      to: "/$modulo/$secao/$id",
                      params: { modulo: "comercial", secao: "sod", id: "nova" },
                    });
                  }}
                  aoExcluir={() => setExcluindo(r.id)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo="Histórico de solicitações"
      descricao="Acompanhe todas as solicitações de desenvolvimento enviadas pelo time comercial."
      acoes={
        <>
          <Button asChild variant="outline">
            <Link to="/$modulo/$secao" params={{ modulo: "comercial", secao: "repeticao" }}>
              <Repeat aria-hidden />
              Item de repetição
            </Link>
          </Button>
          <Button asChild variant="destaque">
            <Link
              to="/$modulo/$secao/$id"
              params={{ modulo: "comercial", secao: "sod", id: "nova" }}
            >
              <Plus aria-hidden />
              Nova S.O.D.
            </Link>
          </Button>
        </>
      }
    >
      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Filtrar por status"
      >
        {STATUS_FILTRO.map((s) => {
          const on = status.includes(s);
          return (
            <button
              key={s}
              type="button"
              aria-pressed={on}
              onClick={() => alternarStatus(s)}
              className={cn(
                "inline-flex min-h-8 items-center rounded-full border px-3 texto-small fluido",
                on
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-input hover:text-foreground",
              )}
            >
              {s}
            </button>
          );
        })}
        {status.length > 0 ? (
          <Button variant="ghost" size="sm" onClick={() => setStatus([])}>
            Limpar filtro
          </Button>
        ) : null}
      </div>

      {q.isLoading ? (
        <CarregandoConteudo />
      ) : q.error ? (
        <Card role="alert" className="text-destructive">
          {q.error instanceof Error ? q.error.message : "Falha ao carregar histórico"}
        </Card>
      ) : solicitacoes.length === 0 ? (
        <Card>
          <EstadoVazio
            titulo="Nenhuma solicitação ainda"
            texto="Crie a primeira solicitação de desenvolvimento para começar."
            acao={
              <Button asChild variant="destaque">
                <Link
                  to="/$modulo/$secao/$id"
                  params={{ modulo: "comercial", secao: "sod", id: "nova" }}
                >
                  <Plus aria-hidden />
                  Nova S.O.D.
                </Link>
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <Indicadores solicitacoes={solicitacoes} />

          <div className="flex flex-wrap items-center gap-3">
            <label className="relative w-full max-w-md">
              <span className="sr-only">Buscar</span>
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por produto, cliente, CNPJ ou código da S.O.D."
                className="pl-9"
              />
            </label>
            <span className="texto-small text-muted-foreground num">
              {filtradas.length} de {solicitacoes.length} solicitação(ões)
            </span>
          </div>

          <section className="flex flex-col gap-2">
            <h2 className="flex items-center gap-1.5 texto-rotulo text-muted-foreground">
              <Zap aria-hidden className="size-icone-sm" />
              Últimas solicitações recebidas
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {ultimas.map((r) => (
                <Card key={r.id} className="min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate texto-codigo">{r.id}</span>
                    <StatusSod status={r.status} />
                  </div>
                  <div className="truncate peso-titulo">{clientDisplayName(r.client, "—")}</div>
                  {clientFiscalLine(r.client) ? (
                    <div className="truncate texto-small text-muted-foreground">
                      {clientFiscalLine(r.client)}
                    </div>
                  ) : null}
                  <div className="texto-small text-muted-foreground num">{dataBR(r.createdAt)}</div>
                  <Produtos req={r} busca="" />
                  <Button asChild variant="outline" size="sm" className="mt-auto w-fit">
                    <Link
                      to="/$modulo/$secao/$id"
                      params={{ modulo: "comercial", secao: "sod", id: r.id }}
                    >
                      Abrir
                    </Link>
                  </Button>
                </Card>
              ))}
            </div>
          </section>

          <div
            className="inline-flex w-fit rounded-md border border-border bg-card p-0.5"
            role="group"
            aria-label="Visualização"
          >
            {(["cliente", "lista"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={visao === v}
                onClick={() => setVisao(v)}
                className={cn(
                  "inline-flex min-h-8 items-center gap-1.5 rounded-sm px-3 texto-small fluido",
                  visao === v
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {v === "cliente" ? (
                  <Folder aria-hidden className="size-icone-sm" />
                ) : (
                  <List aria-hidden className="size-icone-sm" />
                )}
                {v === "cliente" ? "Agrupado por cliente" : "Lista geral"}
              </button>
            ))}
          </div>

          {filtradas.length === 0 ? (
            <Card className="py-10 text-center text-muted-foreground">
              Nenhuma solicitação corresponde à busca.
            </Card>
          ) : visao === "cliente" ? (
            <div className="flex flex-col gap-2">
              {grupos.map((g) => {
                const aberto = busca.trim().length > 0 || abertos.has(g.key);
                return (
                  <div
                    key={g.key}
                    className="overflow-hidden rounded-md border border-border bg-card"
                  >
                    <button
                      type="button"
                      aria-expanded={aberto}
                      onClick={() =>
                        setAbertos((p) => {
                          const n = new Set(p);
                          if (n.has(g.key)) n.delete(g.key);
                          else n.add(g.key);
                          return n;
                        })
                      }
                      className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left fluido hover:bg-muted"
                    >
                      {aberto ? (
                        <FolderOpen aria-hidden className="size-icone-md text-primary" />
                      ) : (
                        <Folder aria-hidden className="size-icone-md text-primary" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate peso-titulo">{g.name}</div>
                        <div className="texto-small text-muted-foreground">
                          {[g.cnpj, g.representante].filter(Boolean).join(" · ") || "—"}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Selo tom="verde">
                          {g.items.length} {g.items.length === 1 ? "solicitação" : "solicitações"}
                        </Selo>
                        {g.orcamento > 0 ? (
                          <Selo tom="laranja">{g.orcamento} em orçamento</Selo>
                        ) : null}
                        {g.confirmadas > 0 ? (
                          <Selo tom="marinho">{g.confirmadas} confirmada(s)</Selo>
                        ) : null}
                        <span className="texto-small text-muted-foreground">
                          Última: {dataBR(g.latest)}
                        </span>
                      </div>
                    </button>
                    {aberto ? (
                      <div className="border-t border-border">{tabela(g.items)}</div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              <div className="overflow-hidden rounded-md border border-border bg-card">
                {tabela(paginadas)}
              </div>
              {filtradas.length > TAMANHO_PAGINA ? (
                <nav
                  aria-label="Páginas"
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <p className="texto-small text-muted-foreground">
                    Página {paginaAtual} de {totalPaginas}
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPagina((p) => Math.max(1, p - 1))}
                      disabled={paginaAtual === 1}
                    >
                      <ChevronLeft aria-hidden />
                      Anterior
                    </Button>
                    {Array.from({ length: totalPaginas }, (_, i) => i + 1).map((p) => (
                      <Button
                        key={p}
                        variant={p === paginaAtual ? "primary" : "outline"}
                        size="sm"
                        aria-current={p === paginaAtual ? "page" : undefined}
                        onClick={() => setPagina(p)}
                      >
                        {p}
                      </Button>
                    ))}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                      disabled={paginaAtual === totalPaginas}
                    >
                      Próxima
                      <ChevronRight aria-hidden />
                    </Button>
                  </div>
                </nav>
              ) : null}
            </>
          )}
        </>
      )}

      <DialogoConfirmar
        aberto={excluindo !== null}
        aoFechar={() => setExcluindo(null)}
        titulo="Excluir solicitação"
        texto="Tem certeza que deseja remover esta solicitação? Esta ação não poderá ser desfeita."
        rotulo="Excluir"
        aoConfirmar={() => void confirmarExclusao()}
      />
    </Pagina>
  );
}

function AcoesLinha({
  req,
  aoDuplicar,
  aoExcluir,
}: {
  req: PackagingRequest;
  aoDuplicar: () => void;
  aoExcluir: () => void;
}) {
  const [pdf, setPdf] = useState(false);
  const anexos = totalAnexos(req);
  const fichaConcluida = req.items.find((it) => it.engineering?.concluida);
  return (
    <div className="flex items-center justify-end gap-1 whitespace-nowrap">
      <Button
        variant="outline"
        size="sm"
        title="Exportar CSV ArtPro+"
        onClick={() =>
          req.items.length ? exportarCsv(req, false) : toast.error("Sem embalagens.")
        }
      >
        <FileSpreadsheet aria-hidden />
        CSV
      </Button>
      <Button
        variant="outline"
        size="sm"
        title="Gerar PDF"
        disabled={pdf}
        onClick={async () => {
          setPdf(true);
          try {
            await gerarPdfBriefing(req);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Falha ao gerar PDF");
          } finally {
            setPdf(false);
          }
        }}
      >
        <FileText aria-hidden />
        {pdf ? "Gerando…" : "PDF"}
      </Button>
      {anexos > 0 ? (
        <Button
          variant="outline"
          size="sm"
          title={`Baixar ${anexos} arquivo(s)`}
          onClick={() => void baixarTodosAnexos(req)}
        >
          <Download aria-hidden />
          {anexos}
        </Button>
      ) : null}
      {fichaConcluida ? (
        <Button
          asChild
          variant="secondary"
          size="sm"
          title="Abrir calculadora de orçamento (ficha concluída)"
        >
          <a
            href={`/comercial/orcamentos/${encodeURIComponent(req.id)}?item=${encodeURIComponent(fichaConcluida.itemId)}`}
          >
            <Calculator aria-hidden />
            Orçamento
          </a>
        </Button>
      ) : null}
      <Button variant="outline" size="sm" title="Duplicar solicitação" onClick={aoDuplicar}>
        <Copy aria-hidden />
        Duplicar
      </Button>
      <Button asChild variant="outline" size="sm">
        <Link to="/$modulo/$secao/$id" params={{ modulo: "comercial", secao: "sod", id: req.id }}>
          {editavel(req.status) ? <Pencil aria-hidden /> : <Eye aria-hidden />}
          {editavel(req.status) ? "Editar" : "Ver"}
        </Link>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="text-destructive"
        title="Excluir"
        aria-label={`Excluir ${req.id}`}
        onClick={aoExcluir}
      >
        <Trash2 aria-hidden />
      </Button>
    </div>
  );
}

function Destaque({ texto, busca }: { texto: string; busca: string }) {
  const q = norm(busca.trim());
  if (!q) return <>{texto}</>;
  const i = norm(texto).indexOf(q);
  if (i < 0) return <>{texto}</>;
  return (
    <>
      {texto.slice(0, i)}
      <mark className="rounded-sm bg-accent px-0.5 text-accent-foreground">
        {texto.slice(i, i + q.length)}
      </mark>
      {texto.slice(i + q.length)}
    </>
  );
}

function Produtos({ req, busca }: { req: PackagingRequest; busca: string }) {
  const nomes = nomesProdutos(req);
  if (!nomes.length)
    return <span className="texto-small text-muted-foreground">Sem embalagens</span>;
  const q = norm(busca.trim());
  const ordenados = q
    ? [...nomes].sort((a, b) => Number(norm(b).includes(q)) - Number(norm(a).includes(q)))
    : nomes;
  const mostrados = ordenados.slice(0, 3);
  const resto = nomes.length - mostrados.length;
  return (
    <div className="flex max-w-80 flex-wrap items-center gap-1">
      {mostrados.map((n, i) => (
        <Selo key={i} tom="neutro">
          <Destaque texto={n} busca={busca} />
        </Selo>
      ))}
      {resto > 0 ? (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="cursor-help rounded-full border border-border px-2 py-0.5 texto-small text-muted-foreground"
              >
                +{resto} {resto === 1 ? "item" : "itens"}
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              <ul className="flex flex-col gap-0.5">
                {nomes.map((n, i) => (
                  <li key={i}>
                    #{i + 1} {n}
                  </li>
                ))}
              </ul>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : null}
    </div>
  );
}

function Indicadores({ solicitacoes }: { solicitacoes: PackagingRequest[] }) {
  const [mes, setMes] = useState("all");
  const [status, setStatus] = useState("all");
  const meses = useMemo(() => {
    const s = new Set<string>();
    for (const r of solicitacoes) {
      const k = chaveMes(r.createdAt);
      if (k) s.add(k);
    }
    return [...s].sort((a, b) => b.localeCompare(a));
  }, [solicitacoes]);
  const st = useMemo(() => indicadores(solicitacoes, mes, status), [solicitacoes, mes, status]);

  return (
    <section className="flex flex-col gap-3" aria-label="Indicadores">
      <div className="flex flex-wrap items-center gap-2">
        <SelectNativo
          aria-label="Mês"
          className="w-52"
          value={mes}
          onChange={(e) => setMes(e.target.value)}
        >
          <option value="all">Todos os meses</option>
          {meses.map((k) => (
            <option key={k} value={k}>
              {rotuloMes(k)}
            </option>
          ))}
        </SelectNativo>
        <SelectNativo
          aria-label="Status"
          className="w-52"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="all">Todos os status</option>
          {SOD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </SelectNativo>
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card>
          <span className="texto-rotulo text-muted-foreground">Conversão (finalizados)</span>
          <span className="texto-display text-primary num">{st.finalizados}</span>
          <span className="texto-small text-muted-foreground">
            {st.taxa}% de {st.total} solicitações
          </span>
        </Card>
        <Card>
          <span className="texto-rotulo text-muted-foreground">Cancelados</span>
          <span className="texto-display text-destructive num">{st.cancelados}</span>
          <span className="texto-small text-muted-foreground">
            Erro de processo ou inviabilidade
          </span>
        </Card>
        <Card>
          <span className="texto-rotulo text-muted-foreground">Sem retorno</span>
          <span className="texto-display text-muted-foreground num">{st.semRetorno}</span>
          <span className="texto-small text-muted-foreground">
            Propostas sem resposta do cliente
          </span>
        </Card>
        <Card className="lg:col-span-2">
          <span className="texto-rotulo text-muted-foreground">
            Projetos atribuídos por designer
          </span>
          <ul className="mt-1 flex flex-col gap-2">
            {st.designers.map(([nome, qtd]) => (
              <li key={nome} className="flex items-center gap-3">
                <span className="w-32 shrink-0 truncate texto-small peso-medio">{nome}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full bg-primary"
                    style={{ width: `${st.maxDesigner ? (qtd / st.maxDesigner) * 100 : 0}%` }}
                  />
                </span>
                <span className="w-8 shrink-0 text-right texto-small text-muted-foreground num">
                  {qtd}
                </span>
              </li>
            ))}
            {st.designers.length === 0 ? (
              <li className="texto-small text-muted-foreground">
                Nenhum designer atribuído ainda.
              </li>
            ) : null}
          </ul>
        </Card>
      </div>
    </section>
  );
}
