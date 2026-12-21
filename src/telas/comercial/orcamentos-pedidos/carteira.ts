/**
 * Regras puras de Orçamentos (lista), Gerenciamento de contas e Métricas
 * comerciais. O S1 não tinha essas telas: são montadas a partir das S.O.D.
 * (`requests`), dos orçamentos salvos e do cadastro de clientes.
 */
import { MODELS } from "@/lib/s1/pricing";
import type { PackagingRequest, RequestItem, RequestStatus } from "@/lib/s1/requests";
import type { ResumoOrcamento } from "./orcamentos.functions";
import { itensElegiveis } from "./orcamento-tela";

/** Colunas de `clientes` usadas pela carteira. */
export interface ClienteCarteira {
  id: string;
  codigo: string;
  razao_social: string;
  nome_fantasia: string;
  documento: string | null;
  empresa: string | null;
  representante: string | null;
  vendedor: string | null;
  arquivado: boolean | null;
}

export const SEM_RESPONSAVEL = "Sem responsável";

export const nomeDoItem = (it: RequestItem, i?: number) =>
  it.nomeProduto?.trim() ||
  MODELS.find((m) => m.id === it.modelId)?.name ||
  (i === undefined ? "Item" : `Item ${i + 1}`);

const soDigitos = (s?: string | null) => (s ?? "").replace(/\D/g, "");

/** Pedido confirmado (tem número) e não cancelado. */
export const pedidoValido = (r: PackagingRequest) =>
  Boolean(r.pedido?.numeroPedido?.trim()) && r.pedido?.statusPedido !== "Cancelado";

/** Valor com IPI do pedido: o gravado, senão a soma dos itens (S1: pedidoTotals). */
export function valorDoPedido(r: PackagingRequest): number {
  if (typeof r.pedido?.valorTotalPedido === "number") return r.pedido.valorTotalPedido;
  return r.items.reduce((s, it) => {
    const q = it.quantidadeConfirmada ?? 0;
    const sem = q * (it.valorUnitario ?? 0);
    return s + sem * (1 + (it.ipiPercent ?? 0) / 100);
  }, 0);
}

/* ------------------------------ Orçamentos ------------------------------ */

export interface LinhaOrcamento {
  chave: string;
  request: PackagingRequest;
  item: RequestItem;
  produto: string;
  salvo: ResumoOrcamento | null;
}

/** Um orçamento por item com ficha técnica, com o cálculo salvo quando houver. */
export function linhasOrcamentos(
  requests: PackagingRequest[],
  salvos: ResumoOrcamento[],
): LinhaOrcamento[] {
  const porChave = new Map(salvos.map((s) => [`${s.requestId}:${s.itemId}`, s]));
  const linhas: LinhaOrcamento[] = [];
  for (const r of requests) {
    itensElegiveis(r).forEach((item) => {
      const chave = `${r.id}:${item.itemId}`;
      linhas.push({
        chave,
        request: r,
        item,
        produto: nomeDoItem(item, r.items.indexOf(item)),
        salvo: porChave.get(chave) ?? null,
      });
    });
  }
  return linhas.sort((a, b) =>
    (b.salvo?.atualizadoEm ?? b.request.updatedAt ?? "").localeCompare(
      a.salvo?.atualizadoEm ?? a.request.updatedAt ?? "",
    ),
  );
}

/* --------------------------- Gerenciamento de contas --------------------------- */

/** Cliente do cadastro dono da S.O.D.: pelo id mestre, pelo código ou pelo CNPJ. */
export function indexarClientes(clientes: ClienteCarteira[]) {
  const porId = new Map(clientes.map((c) => [c.id, c]));
  const porCodigo = new Map(clientes.map((c) => [c.codigo, c]));
  const porDoc = new Map(
    clientes.filter((c) => c.documento).map((c) => [soDigitos(c.documento), c]),
  );
  return (r: PackagingRequest): ClienteCarteira | undefined =>
    (r.client?.clienteId ? porId.get(r.client.clienteId) : undefined) ??
    (r.client?.codigoCliente ? porCodigo.get(r.client.codigoCliente) : undefined) ??
    (soDigitos(r.client?.cnpj) ? porDoc.get(soDigitos(r.client?.cnpj)) : undefined);
}

export type Agrupamento = "vendedor" | "representante" | "empresa";

export interface ContaCliente {
  cliente: ClienteCarteira;
  sods: number;
  emAberto: number;
  pedidos: number;
  valorPedidos: number;
  ultimaAtividade: string | null;
}

export interface GrupoCarteira {
  responsavel: string;
  contas: ContaCliente[];
  clientesAtivos: number;
  sods: number;
  pedidos: number;
  valorPedidos: number;
  ultimaAtividade: string | null;
}

const ABERTOS: RequestStatus[] = ["Aguardando Análise", "Em Desenvolvimento", "Em Orçamento"];

const maisRecente = (a: string | null, b: string | null) => (!a ? b : !b ? a : a > b ? a : b);

/** Carteira: clientes não arquivados agrupados por vendedor, representante ou empresa. */
export function montarCarteira(
  clientes: ClienteCarteira[],
  requests: PackagingRequest[],
  por: Agrupamento,
): GrupoCarteira[] {
  const donoDe = indexarClientes(clientes);
  const contas = new Map<string, ContaCliente>();
  for (const c of clientes) {
    if (c.arquivado) continue;
    contas.set(c.id, {
      cliente: c,
      sods: 0,
      emAberto: 0,
      pedidos: 0,
      valorPedidos: 0,
      ultimaAtividade: null,
    });
  }
  for (const r of requests) {
    const dono = donoDe(r);
    const conta = dono ? contas.get(dono.id) : undefined;
    if (!conta) continue;
    if (!r.semSod) conta.sods += 1;
    if (ABERTOS.includes(r.status)) conta.emAberto += 1;
    if (pedidoValido(r)) {
      conta.pedidos += 1;
      conta.valorPedidos += valorDoPedido(r);
    }
    conta.ultimaAtividade = maisRecente(conta.ultimaAtividade, r.updatedAt || r.createdAt || null);
  }
  const grupos = new Map<string, GrupoCarteira>();
  for (const conta of contas.values()) {
    const nome = conta.cliente[por]?.trim() || SEM_RESPONSAVEL;
    const g =
      grupos.get(nome) ??
      ({
        responsavel: nome,
        contas: [],
        clientesAtivos: 0,
        sods: 0,
        pedidos: 0,
        valorPedidos: 0,
        ultimaAtividade: null,
      } satisfies GrupoCarteira);
    g.contas.push(conta);
    if (conta.sods > 0 || conta.pedidos > 0) g.clientesAtivos += 1;
    g.sods += conta.sods;
    g.pedidos += conta.pedidos;
    g.valorPedidos += conta.valorPedidos;
    g.ultimaAtividade = maisRecente(g.ultimaAtividade, conta.ultimaAtividade);
    grupos.set(nome, g);
  }
  for (const g of grupos.values()) {
    g.contas.sort(
      (a, b) =>
        b.valorPedidos - a.valorPedidos ||
        a.cliente.nome_fantasia.localeCompare(b.cliente.nome_fantasia, "pt-BR"),
    );
  }
  return [...grupos.values()].sort((a, b) =>
    a.responsavel === SEM_RESPONSAVEL
      ? 1
      : b.responsavel === SEM_RESPONSAVEL
        ? -1
        : b.valorPedidos - a.valorPedidos || a.responsavel.localeCompare(b.responsavel, "pt-BR"),
  );
}

/* ------------------------------ Métricas ------------------------------ */

export interface Metricas {
  sods: number;
  porStatus: { status: RequestStatus; total: number }[];
  pedidos: number;
  valorPedidos: number;
  ticketMedio: number;
  /** S.O.D. que viraram pedido ÷ S.O.D. encerradas (pedido, sem retorno ou cancelada). */
  conversao: number | null;
  orcamentosSalvos: number;
  itensSemOrcamento: number;
  porMes: { mes: string; pedidos: number; valor: number }[];
}

/** Mês (AAAA-MM) do pedido: data de entrada, senão criação do registro. */
export const mesDoPedido = (r: PackagingRequest) =>
  (r.pedido?.dataEntrada || r.createdAt || "").slice(0, 7);

/** Indicadores do período: registros criados (S.O.D.) ou com entrada (pedidos) desde `desde`. */
export function calcularMetricas(
  requests: PackagingRequest[],
  salvos: ResumoOrcamento[],
  desde: string | null,
  statuses: readonly RequestStatus[],
): Metricas {
  const noPeriodo = (d?: string | null) => !desde || (d ?? "").slice(0, 10) >= desde;
  const sods = requests.filter((r) => !r.semSod && noPeriodo(r.createdAt));
  const pedidos = requests.filter(
    (r) => pedidoValido(r) && noPeriodo(r.pedido?.dataEntrada || r.createdAt),
  );
  const valorPedidos = pedidos.reduce((s, r) => s + valorDoPedido(r), 0);
  const ganhas = sods.filter((r) => pedidoValido(r)).length;
  const encerradas = sods.filter(
    (r) => pedidoValido(r) || r.status === "Sem Retorno" || r.status === "Cancelado",
  ).length;
  const meses = new Map<string, { mes: string; pedidos: number; valor: number }>();
  for (const r of pedidos) {
    const mes = mesDoPedido(r);
    if (!mes) continue;
    const m = meses.get(mes) ?? { mes, pedidos: 0, valor: 0 };
    m.pedidos += 1;
    m.valor += valorDoPedido(r);
    meses.set(mes, m);
  }
  const linhas = linhasOrcamentos(sods, salvos);
  return {
    sods: sods.length,
    porStatus: statuses.map((status) => ({
      status,
      total: sods.filter((r) => r.status === status).length,
    })),
    pedidos: pedidos.length,
    valorPedidos,
    ticketMedio: pedidos.length ? valorPedidos / pedidos.length : 0,
    conversao: encerradas ? ganhas / encerradas : null,
    orcamentosSalvos: linhas.filter((l) => l.salvo).length,
    itensSemOrcamento: linhas.filter((l) => !l.salvo).length,
    porMes: [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes)),
  };
}
