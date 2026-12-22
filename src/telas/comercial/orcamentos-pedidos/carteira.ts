/**
 * Regras puras de Orçamentos (lista) e das Métricas comerciais (aba Métricas do
 * Gerenciamento de Contas, D-028). O S1 não tinha essas telas: são montadas a
 * partir das S.O.D. (`requests`) e dos orçamentos salvos.
 */
import { MODELS } from "@/lib/s1/pricing";
import {
  getEngineeringComponents,
  type PackagingRequest,
  type RequestItem,
  type RequestStatus,
} from "@/lib/s1/requests";
import type { ResumoOrcamento } from "./orcamentos.functions";

/** Itens da S.O.D. que podem ter orçamento: ficha técnica concluída ou com componentes. */
export function itensElegiveis(req: PackagingRequest | null | undefined): RequestItem[] {
  return (req?.items ?? []).filter(
    (x) => !!x && (x.engineering?.concluida || getEngineeringComponents(x.engineering).length > 0),
  );
}

export const nomeDoItem = (it: RequestItem, i?: number) =>
  it.nomeProduto?.trim() ||
  MODELS.find((m) => m.id === it.modelId)?.name ||
  (i === undefined ? "Item" : `Item ${i + 1}`);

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
