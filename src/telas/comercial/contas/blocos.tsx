import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  Clock,
  FileText,
  Hourglass,
  MessageSquareWarning,
  Palette,
  Repeat,
} from "lucide-react";
import { toast } from "sonner";
import { DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { Field } from "@/components/ds/Field";
import { Selo } from "@/components/ds/Selo";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { brl } from "@/lib/s1/orcamento-calc";
import { registrarMotivoPerdaFn } from "@/lib/s1/requests.functions";
import { STATUSES, formatSodId, type PackagingRequest } from "@/lib/s1/requests";
import { cn } from "@/lib/utils";
import { calcularMetricas } from "../orcamentos-pedidos/carteira";
import { StatusSod } from "../sod/StatusSod";
import {
  ETAPAS,
  SEM_MOTIVO,
  carteiraPorRepresentante,
  curvaAbc,
  faturamento,
  funilPorRepresentante,
  montarFunil,
  precoVsCusto,
  type AprovacaoMap,
  type Conta,
  type Funil,
  type OrcamentoResumo,
  type RadarItem,
  type RepresentanteInfo,
  type Repique,
} from "./contas";
import { AbrirRegistro, Bloco, SemDados, diasRotulo, formatarData, pct } from "./ui";

/* ------------------------------- Período ------------------------------- */

export const PERIODOS = [
  { id: "mes", rotulo: "Este mês" },
  { id: "90", rotulo: "Últimos 90 dias" },
  { id: "ano", rotulo: "Este ano" },
  { id: "tudo", rotulo: "Todo o histórico" },
] as const;
export type Periodo = (typeof PERIODOS)[number]["id"];

export function inicioDo(p: Periodo, hoje = new Date()): string | null {
  if (p === "tudo") return null;
  if (p === "ano") return `${hoje.getFullYear()}-01-01`;
  if (p === "mes") return `${hoje.toISOString().slice(0, 7)}-01`;
  const d = new Date(hoje);
  d.setDate(d.getDate() - 90);
  return d.toISOString().slice(0, 10);
}

const linkConta = (key: string) =>
  ({
    to: "/$modulo/$secao/$id",
    params: { modulo: "comercial", secao: "contas", id: key },
  }) as const;

/* -------------------------------- Radar -------------------------------- */

const RADAR: Record<
  RadarItem["tipo"],
  { icone: typeof Palette; rotulo: string; texto: (x: RadarItem) => string; cls: string }
> = {
  arte: {
    icone: Palette,
    rotulo: "Arte pendente",
    texto: (x) => `Link de aprovação sem resposta há ${diasRotulo(x.dias)}`,
    cls: "border-status-setup bg-status-setup-bg",
  },
  proposta: {
    icone: FileText,
    rotulo: "Proposta parada",
    texto: (x) => `Proposta sem retorno há ${diasRotulo(x.dias)}`,
    cls: "border-border bg-muted",
  },
  sod: {
    icone: Clock,
    rotulo: "Orçamento parado",
    texto: (x) => `Em orçamento sem atualização há ${diasRotulo(x.dias)}`,
    cls: "border-border bg-muted",
  },
  leadtime: {
    icone: Hourglass,
    rotulo: "Lead time longo",
    texto: (x) => `Alinhar prazo: ${x.insumos?.join(", ")} (15 a 30 dias de compra)`,
    cls: "border-status-aguardando bg-status-aguardando-bg",
  },
};

export function ListaRadar({ itens, limite = 9 }: { itens: RadarItem[]; limite?: number }) {
  const [todos, setTodos] = useState(false);
  if (!itens.length)
    return <p className="texto-small text-muted-foreground">Nenhuma pendência neste filtro.</p>;
  const visiveis = todos ? itens : itens.slice(0, limite);
  return (
    <div className="flex flex-col gap-3">
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
        {visiveis.map((x) => {
          const t = RADAR[x.tipo];
          const Icone = t.icone;
          const tipo = x.tipo === "arte" ? "F8" : x.pedido ? "Pedido" : "SOD";
          return (
            <li
              key={`${x.tipo}-${x.requestId}`}
              className={cn("flex min-w-0 items-start gap-3 rounded-md border p-3", t.cls)}
            >
              <Icone aria-hidden className="mt-0.5 size-icone-sm shrink-0 text-foreground" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="texto-rotulo text-muted-foreground">{t.rotulo}</span>
                <Link
                  {...linkConta(x.brandKey)}
                  className="truncate peso-titulo text-foreground hover:underline"
                >
                  {x.brandName}
                </Link>
                <span className="truncate texto-small text-muted-foreground">
                  {x.pedido ? `Pedido ${x.pedido}` : formatSodId(x.requestId) || x.requestId}
                  {x.produto ? ` · ${x.produto}` : ""}
                </span>
                <span className="texto-small text-foreground">{t.texto(x)}</span>
              </div>
              <AbrirRegistro tipo={tipo} id={x.requestId} />
            </li>
          );
        })}
      </ul>
      {itens.length > limite ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-center"
          onClick={() => setTodos((v) => !v)}
        >
          {todos ? "Mostrar menos" : `Mostrar todas (${itens.length})`}
        </Button>
      ) : null}
    </div>
  );
}

/* ------------------------------- Repique ------------------------------- */

export function ListaRepiques({
  itens,
  mostrarMarca = true,
}: {
  itens: Repique[];
  mostrarMarca?: boolean;
}) {
  if (!itens.length)
    return (
      <SemDados>
        Nenhum SKU com último pedido há mais de 60 dias. O alerta usa a data de entrada dos pedidos
        confirmados.
      </SemDados>
    );
  return (
    <div className="overflow-x-auto">
      <table className="w-full texto-small">
        <thead className="text-muted-foreground">
          <tr className="border-b border-border">
            {mostrarMarca ? <th className="py-2 pr-3 text-left texto-rotulo">Marca</th> : null}
            <th className="py-2 pr-3 text-left texto-rotulo">Produto (SKU)</th>
            <th className="py-2 pr-3 text-left texto-rotulo">Último pedido</th>
            <th className="py-2 pr-3 text-right texto-rotulo">Sem pedido há</th>
            <th className="py-2 text-right texto-rotulo">Alerta</th>
          </tr>
        </thead>
        <tbody>
          {itens.map((r) => (
            <tr
              key={`${r.brandKey}-${r.produto}`}
              className="border-b border-border last:border-b-0"
            >
              {mostrarMarca ? (
                <td className="py-2 pr-3">
                  <Link {...linkConta(r.brandKey)} className="hover:underline">
                    {r.brandName}
                  </Link>
                </td>
              ) : null}
              <td className="py-2 pr-3">{r.produto}</td>
              <td className="py-2 pr-3">
                <Link
                  to="/$modulo/$secao/$id"
                  params={{ modulo: "comercial", secao: "pedidos", id: r.requestId }}
                  className="hover:underline"
                >
                  Pedido {r.numeroPedido}
                </Link>{" "}
                · {formatarData(r.ultimoPedido)}
              </td>
              <td className="py-2 pr-3 text-right num">{r.dias} dias</td>
              <td className="py-2 text-right">
                <Selo tom={r.faixa === 90 ? "laranja" : "neutro"}>
                  <Repeat aria-hidden className="mr-1 size-3" />
                  {r.faixa === 90 ? "Mais de 90 dias" : "Mais de 60 dias"}
                </Selo>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------------- Funil -------------------------------- */

const TOM_ETAPA = [
  "bg-status-aguardando-bg text-status-aguardando-fg",
  "bg-status-setup-bg text-status-setup-fg",
  "bg-status-producao-bg text-status-producao-fg",
  "bg-accent text-accent-foreground",
  "bg-status-concluida-bg text-status-concluida-fg",
];

export function EtapasFunil({ funil }: { funil: Funil }) {
  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
      {ETAPAS.map((e, i) => (
        <div key={e.id} className={cn("flex flex-col gap-0.5 rounded-md px-3 py-3", TOM_ETAPA[i])}>
          <span className="texto-h2 num">{funil.etapas[e.id]}</span>
          <span className="flex items-center gap-1 texto-rotulo">
            {i > 0 ? <ArrowRight aria-hidden className="hidden size-3 md:inline" /> : null}
            {e.rotulo}
          </span>
          {e.id === "proposta" && funil.valorPropostas > 0 ? (
            <span className="texto-small num">{brl(funil.valorPropostas)} orçado</span>
          ) : null}
          {e.id === "pedido" && funil.valorPedidos > 0 ? (
            <span className="texto-small num">{brl(funil.valorPedidos)} sem IPI</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function PainelFunil({
  requests,
  aprovacoes,
  orcamentos,
  porRepresentante = true,
}: {
  requests: PackagingRequest[];
  aprovacoes: AprovacaoMap;
  orcamentos: OrcamentoResumo[];
  porRepresentante?: boolean;
}) {
  const funil = useMemo(
    () => montarFunil(requests, aprovacoes, orcamentos),
    [requests, aprovacoes, orcamentos],
  );
  const porRep = useMemo(
    () => (porRepresentante ? funilPorRepresentante(requests, aprovacoes, orcamentos) : []),
    [requests, aprovacoes, orcamentos, porRepresentante],
  );
  const perdidas = requests.filter(
    (r) => (r.status === "Cancelado" || r.status === "Sem Retorno") && !r.pedido?.numeroPedido,
  );
  return (
    <div className="flex flex-col gap-4">
      <Bloco
        titulo="Pipeline de conversão"
        descricao="Etapa atual de cada registro: S.O.D. → orçamento → proposta → aprovação de arte → pedido."
        acoes={
          <span className="texto-small">
            Conversão: <strong className="num">{pct(funil.conversao)}</strong>
            <span className="text-muted-foreground"> (pedidos ÷ pedidos + perdidas)</span>
          </span>
        }
      >
        <EtapasFunil funil={funil} />
      </Bloco>

      {porRepresentante ? (
        <Bloco titulo="Funil por representante" descricao="Representante do cliente no cadastro.">
          {porRep.length === 0 ? (
            <SemDados>Nenhum registro neste filtro.</SemDados>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full texto-small">
                <thead className="text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className="py-2 pr-3 text-left texto-rotulo">Representante</th>
                    {ETAPAS.map((e) => (
                      <th key={e.id} className="py-2 pr-3 text-right texto-rotulo">
                        {e.rotulo}
                      </th>
                    ))}
                    <th className="py-2 pr-3 text-right texto-rotulo">Perdidas</th>
                    <th className="py-2 text-right texto-rotulo">Conversão</th>
                  </tr>
                </thead>
                <tbody>
                  {porRep.map((l) => (
                    <tr key={l.representante} className="border-b border-border last:border-b-0">
                      <td className="py-2 pr-3">{l.representante}</td>
                      {ETAPAS.map((e) => (
                        <td key={e.id} className="py-2 pr-3 text-right num">
                          {l.funil.etapas[e.id]}
                        </td>
                      ))}
                      <td className="py-2 pr-3 text-right num">{l.funil.perdidas}</td>
                      <td className="py-2 text-right num">{pct(l.funil.conversao)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Bloco>
      ) : null}

      <PainelPerdas funil={funil} perdidas={perdidas} />
    </div>
  );
}

function PainelPerdas({ funil, perdidas }: { funil: Funil; perdidas: PackagingRequest[] }) {
  const qc = useQueryClient();
  const registrar = useServerFn(registrarMotivoPerdaFn);
  const [editando, setEditando] = useState<PackagingRequest | null>(null);
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [todos, setTodos] = useState(false);

  async function salvar() {
    if (!editando) return;
    setSalvando(true);
    try {
      await registrar({ data: { id: editando.id, motivo } });
      toast.success("Motivo de perda registrado.");
      setEditando(null);
      await qc.invalidateQueries({ queryKey: ["requests"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível registrar o motivo.");
    } finally {
      setSalvando(false);
    }
  }

  const lista = todos ? perdidas : perdidas.slice(0, 8);
  return (
    <Bloco
      titulo="Motivos de perda"
      descricao="S.O.D. canceladas ou sem retorno. Registre o motivo para entender onde a venda se perde."
    >
      {funil.perdidas === 0 ? (
        <SemDados>Nenhuma S.O.D. cancelada ou sem retorno neste filtro.</SemDados>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <ul className="flex flex-col gap-2">
            {funil.motivos.map((m) => (
              <li key={m.motivo} className="flex items-baseline justify-between gap-3 texto-small">
                <span className={m.motivo === SEM_MOTIVO ? "text-muted-foreground" : undefined}>
                  {m.motivo}
                </span>
                <span className="num peso-titulo">{m.total}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2">
            <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
              {lista.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2 texto-small">
                  <span className="texto-codigo">{formatSodId(r.id) || r.id}</span>
                  <StatusSod status={r.status} />
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">
                    {r.motivoPerda || "Sem motivo"}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setMotivo(r.motivoPerda ?? "");
                      setEditando(r);
                    }}
                  >
                    <MessageSquareWarning aria-hidden />
                    {r.motivoPerda ? "Editar motivo" : "Registrar motivo"}
                  </Button>
                </li>
              ))}
            </ul>
            {perdidas.length > 8 ? (
              <Button
                variant="ghost"
                size="sm"
                className="self-center"
                onClick={() => setTodos((v) => !v)}
              >
                {todos ? "Mostrar menos" : `Mostrar todas (${perdidas.length})`}
              </Button>
            ) : null}
          </div>
        </div>
      )}
      <DialogoFormulario
        aberto={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={`Motivo de perda — ${editando ? formatSodId(editando.id) || editando.id : ""}`}
        descricao="Ex.: preço acima do concorrente, prazo, cliente desistiu do projeto."
        salvando={salvando}
        aoSalvar={salvar}
      >
        <Field id="motivo-perda" rotulo="Motivo">
          <Textarea maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </Field>
      </DialogoFormulario>
    </Bloco>
  );
}

/* ------------------------- Faturamento e curva ABC ------------------------- */

export function ResumoFaturamento({
  requests,
  desde,
}: {
  requests: PackagingRequest[];
  desde: string | null;
}) {
  const f = useMemo(() => faturamento(requests, desde), [requests, desde]);
  const itens = [
    {
      rotulo: "Faturamento sem IPI",
      valor: brl(f.subtotalSemIpi),
      apoio: `${f.pedidos} pedido(s)`,
    },
    { rotulo: "Com IPI", valor: brl(f.totalComIpi) },
    { rotulo: "Ticket médio (sem IPI)", valor: brl(f.ticketMedio) },
    {
      rotulo: "Entradas",
      valor: brl(f.entradas),
      apoio: `${f.pedidosComEntrada} pedido(s) com entrada, % sobre o subtotal sem IPI`,
    },
    {
      rotulo: "Saldo restante a faturar",
      valor: brl(f.saldoAFaturar),
      apoio: "Total com IPI − entrada, pedidos ainda não faturados",
    },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {itens.map((i) => (
        <div
          key={i.rotulo}
          className="flex flex-col gap-0.5 rounded-md border border-border bg-muted px-4 py-3"
        >
          <span className="texto-rotulo text-muted-foreground">{i.rotulo}</span>
          <strong className="texto-h3 num">{i.valor}</strong>
          {i.apoio ? <span className="texto-small text-muted-foreground">{i.apoio}</span> : null}
        </div>
      ))}
    </div>
  );
}

export function TabelaAbc({ contas, desde }: { contas: Conta[]; desde: string | null }) {
  const linhas = useMemo(() => curvaAbc(contas, desde), [contas, desde]);
  const [todos, setTodos] = useState(false);
  if (!linhas.length) return <SemDados>Nenhum pedido confirmado no período.</SemDados>;
  const vis = todos ? linhas : linhas.slice(0, 15);
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto">
        <table className="w-full texto-small">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              <th className="py-2 pr-3 text-left texto-rotulo">Classe</th>
              <th className="py-2 pr-3 text-left texto-rotulo">Marca</th>
              <th className="py-2 pr-3 text-right texto-rotulo">Pedidos</th>
              <th className="py-2 pr-3 text-right texto-rotulo">Sem IPI</th>
              <th className="py-2 pr-3 text-right texto-rotulo">Com IPI</th>
              <th className="py-2 pr-3 text-right texto-rotulo">Ticket médio</th>
              <th className="py-2 pr-3 text-right texto-rotulo">Saldo a faturar</th>
              <th className="py-2 text-right texto-rotulo">Participação</th>
            </tr>
          </thead>
          <tbody>
            {vis.map((l) => (
              <tr key={l.conta.key} className="border-b border-border last:border-b-0">
                <td className="py-2 pr-3">
                  <Selo tom={l.classe === "A" ? "verde" : l.classe === "B" ? "laranja" : "neutro"}>
                    Classe {l.classe ?? "—"}
                  </Selo>
                </td>
                <td className="py-2 pr-3">
                  <Link {...linkConta(l.conta.key)} className="hover:underline">
                    {l.conta.name}
                  </Link>
                </td>
                <td className="py-2 pr-3 text-right num">{l.faturamento.pedidos}</td>
                <td className="py-2 pr-3 text-right num">{brl(l.faturamento.subtotalSemIpi)}</td>
                <td className="py-2 pr-3 text-right num">{brl(l.faturamento.totalComIpi)}</td>
                <td className="py-2 pr-3 text-right num">{brl(l.faturamento.ticketMedio)}</td>
                <td className="py-2 pr-3 text-right num">{brl(l.faturamento.saldoAFaturar)}</td>
                <td className="py-2 text-right num">
                  {pct(l.participacao)}{" "}
                  <span className="text-muted-foreground">({pct(l.acumulado)})</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {linhas.length > 15 ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-center"
          onClick={() => setTodos((v) => !v)}
        >
          {todos ? "Mostrar menos" : `Mostrar todas (${linhas.length})`}
        </Button>
      ) : null}
    </div>
  );
}

/* ------------------------- Preço × custo ------------------------- */

export function TabelaPrecoCusto({
  contas,
  orcamentos,
  mostrarMarca = true,
}: {
  contas: Conta[];
  orcamentos: OrcamentoResumo[];
  mostrarMarca?: boolean;
}) {
  const linhas = useMemo(() => precoVsCusto(contas, orcamentos), [contas, orcamentos]);
  const [todos, setTodos] = useState(false);
  if (!linhas.length)
    return <SemDados>Nenhum pedido com valor unitário informado nos itens.</SemDados>;
  const vis = todos ? linhas : linhas.slice(0, 12);
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto">
        <table className="w-full texto-small">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border">
              {mostrarMarca ? <th className="py-2 pr-3 text-left texto-rotulo">Marca</th> : null}
              <th className="py-2 pr-3 text-left texto-rotulo">Produto (SKU)</th>
              <th className="py-2 pr-3 text-left texto-rotulo">Último pedido</th>
              <th className="py-2 pr-3 text-right texto-rotulo">Preço unitário</th>
              <th className="py-2 pr-3 text-right texto-rotulo">Custo industrial unitário</th>
              <th className="py-2 text-right texto-rotulo">Margem</th>
            </tr>
          </thead>
          <tbody>
            {vis.map((l) => {
              const conta = contas.find((c) => c.key === l.brandKey);
              return (
                <tr key={l.key} className="border-b border-border last:border-b-0">
                  {mostrarMarca ? (
                    <td className="py-2 pr-3">
                      <Link {...linkConta(l.brandKey)} className="hover:underline">
                        {conta?.name ?? l.brandKey}
                      </Link>
                    </td>
                  ) : null}
                  <td className="py-2 pr-3">{l.produto}</td>
                  <td className="py-2 pr-3">
                    Pedido {l.numeroPedido} · {formatarData(l.dataPedido)}
                  </td>
                  <td className="py-2 pr-3 text-right num">{brl(l.precoUnitario)}</td>
                  <td className="py-2 pr-3 text-right">
                    {l.custoUnitario == null ? (
                      <span className="text-muted-foreground">Sem orçamento salvo</span>
                    ) : (
                      <span className="flex flex-col items-end">
                        <span className="num">{brl(l.custoUnitario)}</span>
                        <span className="text-muted-foreground">
                          orçamento de {formatarData(l.dataCusto)}
                          {l.custoAntigo ? " · recalcular" : ""}
                        </span>
                      </span>
                    )}
                  </td>
                  <td className="py-2 text-right num">
                    {l.margem == null ? (
                      "—"
                    ) : (
                      <span className={l.margem < 0 ? "text-destructive" : undefined}>
                        {pct(l.margem)}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {linhas.length > 12 ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-center"
          onClick={() => setTodos((v) => !v)}
        >
          {todos ? "Mostrar menos" : `Mostrar todos (${linhas.length})`}
        </Button>
      ) : null}
    </div>
  );
}

/* --------------------- Carteira e comissões por representante --------------------- */

export function TabelaCarteira({
  contas,
  representantes,
  orcamentos,
  desde,
}: {
  contas: Conta[];
  representantes: RepresentanteInfo[];
  orcamentos: OrcamentoResumo[];
  desde: string | null;
}) {
  const linhas = useMemo(
    () => carteiraPorRepresentante(contas, representantes, orcamentos, { desde }),
    [contas, representantes, orcamentos, desde],
  );
  if (!linhas.length) return <SemDados>Nenhum representante cadastrado.</SemDados>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full texto-small">
        <thead className="text-muted-foreground">
          <tr className="border-b border-border">
            <th className="py-2 pr-3 text-left texto-rotulo">Representante</th>
            <th className="py-2 pr-3 text-right texto-rotulo">Contas</th>
            <th className="py-2 pr-3 text-right texto-rotulo">Pedidos</th>
            <th className="py-2 pr-3 text-right texto-rotulo">Vendido sem IPI</th>
            <th className="py-2 pr-3 text-right texto-rotulo">Margem média</th>
            <th className="py-2 pr-3 text-right texto-rotulo">Comissão prevista</th>
            <th className="py-2 text-right texto-rotulo">Meta do mês</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.representante} className="border-b border-border last:border-b-0">
              <td className="py-2 pr-3">
                {l.representante}
                {l.cadastro && !l.cadastro.ativo ? (
                  <span className="text-muted-foreground"> (inativo)</span>
                ) : null}
              </td>
              <td className="py-2 pr-3 text-right num">{l.contas}</td>
              <td className="py-2 pr-3 text-right num">{l.pedidos}</td>
              <td className="py-2 pr-3 text-right num">{brl(l.vendidoSemIpi)}</td>
              <td className="py-2 pr-3 text-right num">{pct(l.margemMedia)}</td>
              <td className="py-2 pr-3 text-right num">{brl(l.comissaoPrevista)}</td>
              <td className="py-2 text-right">
                {l.meta ? (
                  <span className="flex flex-col items-end gap-1">
                    <span className="num">
                      {brl(l.vendidoMes)} de {brl(l.meta)} ({pct(l.atingimento, 0)})
                    </span>
                    <span className="h-1.5 w-28 rounded-full bg-muted" aria-hidden>
                      <span
                        className="block h-1.5 rounded-full bg-primary"
                        style={{ width: `${Math.round(Math.min(1, l.atingimento ?? 0) * 100)}%` }}
                      />
                    </span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">Sem meta cadastrada</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------ Métricas ------------------------------ */

const NOME_MES = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric" });
const rotuloMes = (mes: string) => NOME_MES.format(new Date(`${mes}-15T12:00:00`));

/** Métricas comerciais (antes uma seção própria): S.O.D. por status e pedidos por mês. */
export function PainelMetricas({
  requests,
  orcamentos,
  desde,
}: {
  requests: PackagingRequest[];
  orcamentos: OrcamentoResumo[];
  desde: string | null;
}) {
  const m = useMemo(
    () =>
      calcularMetricas(
        requests,
        orcamentos.map((o) => ({ ...o, criadoEm: o.atualizadoEm })),
        desde,
        STATUSES,
      ),
    [requests, orcamentos, desde],
  );
  const maiorMes = Math.max(1, ...m.porMes.map((x) => x.valor));
  const maiorStatus = Math.max(1, ...m.porStatus.map((x) => x.total));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Numero rotulo="S.O.D. abertas no período" valor={m.sods.toLocaleString("pt-BR")} />
        <Numero
          rotulo="Conversão em pedido"
          valor={pct(m.conversao)}
          apoio="Pedidos ÷ S.O.D. encerradas (pedido, sem retorno ou cancelada)"
        />
        <Numero
          rotulo="Valor vendido (com IPI)"
          valor={brl(m.valorPedidos)}
          apoio={`${m.pedidos} pedido(s), cancelados fora`}
        />
        <Numero
          rotulo="Orçamentos salvos"
          valor={m.orcamentosSalvos.toLocaleString("pt-BR")}
          apoio={`${m.itensSemOrcamento} item(ns) com ficha técnica sem orçamento salvo`}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Bloco titulo="S.O.D. por status">
          <ul className="flex flex-col gap-2">
            {m.porStatus.map((s) => (
              <Barra
                key={s.status}
                rotulo={s.status}
                valor={s.total.toLocaleString("pt-BR")}
                fracao={s.total / maiorStatus}
              />
            ))}
          </ul>
        </Bloco>
        <Bloco titulo="Pedidos por mês de entrada">
          {m.porMes.length === 0 ? (
            <SemDados>Nenhum pedido no período.</SemDados>
          ) : (
            <ul className="flex flex-col gap-2">
              {m.porMes.map((x) => (
                <Barra
                  key={x.mes}
                  rotulo={`${rotuloMes(x.mes)} · ${x.pedidos} pedido(s)`}
                  valor={brl(x.valor)}
                  fracao={x.valor / maiorMes}
                />
              ))}
            </ul>
          )}
        </Bloco>
      </div>
    </div>
  );
}

function Numero({ rotulo, valor, apoio }: { rotulo: string; valor: string; apoio?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md border border-border bg-card px-4 py-3">
      <span className="texto-rotulo text-muted-foreground">{rotulo}</span>
      <strong className="texto-h3 num">{valor}</strong>
      {apoio ? <span className="texto-small text-muted-foreground">{apoio}</span> : null}
    </div>
  );
}

function Barra({ rotulo, valor, fracao }: { rotulo: string; valor: string; fracao: number }) {
  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 texto-small">
        <span>{rotulo}</span>
        <span className="num peso-titulo">{valor}</span>
      </div>
      <div className="h-2 rounded-full bg-muted" aria-hidden>
        <div
          className="h-2 rounded-full bg-primary"
          style={{ width: `${Math.round(Math.max(0, Math.min(1, fracao)) * 100)}%` }}
        />
      </div>
    </li>
  );
}
