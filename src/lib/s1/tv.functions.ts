// =============================================================================
// TV do PCP — Chão de Fábrica.
// D-025: o Monday foi descontinuado. A TV lê os pedidos do próprio sistema
// (tabela requests): um item por produto de cada pedido em produção, com a
// O.P. (Guia O.P.), a quantidade confirmada e a previsão de entrega do pedido.
// Exige login e acesso ao módulo Produção (plano §4).
// =============================================================================

import { createServerFn } from "@tanstack/react-start";
import { exigirLogin } from "@/lib/supabase/middleware";

export interface TvDashboardItem {
  id: string;
  pedido: string;
  cliente: string;
  produto: string;
  quantidade: string;
  status: string;
  urgente: boolean;
  /** ISO yyyy-mm-dd quando disponível */
  dataEntrega: string | null;
}

export interface TvDashboardResposta {
  itens: TvDashboardItem[];
  aviso: string | null;
}

/** Status do pedido que aparecem na TV (os demais já saíram da produção). */
export const TV_STATUS_ATIVOS = ["Aguardando PCP", "Em Produção"];

type LinhaPedido = {
  id: string;
  client: { nomeFantasia?: string; name?: string } | null;
  items: Array<{
    itemId?: string;
    nomeProduto?: string;
    codigoItem?: string;
    guiaOP?: string;
    quantidadeConfirmada?: number | null;
  }> | null;
  pedido: { numeroPedido?: string; statusPedido?: string; previsaoEntrega?: string } | null;
};

/** Primeira data (ISO ou dd/mm/aaaa) de um texto. */
export function extractDate(text: string | null | undefined): string | null {
  if (!text) return null;
  const iso = text.match(/\d{4}-\d{2}-\d{2}/);
  if (iso) return iso[0];
  const br = text.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : null;
}

/** Converte um pedido nas linhas da TV (uma por produto). Vazio se fora da produção. */
export function linhasTv(r: LinhaPedido, hoje = new Date().toISOString().slice(0, 10)): TvDashboardItem[] {
  const p = r.pedido ?? {};
  const numero = String(p.numeroPedido ?? "").trim();
  const status = String(p.statusPedido ?? "Aguardando PCP");
  if (!numero || !TV_STATUS_ATIVOS.includes(status)) return [];
  const dataEntrega = extractDate(p.previsaoEntrega);
  const urgente = !!dataEntrega && dataEntrega < hoje;
  const cliente = r.client?.nomeFantasia || r.client?.name || "—";
  return (r.items ?? []).map((it, i) => ({
    id: `${r.id}-${it.itemId ?? i}`,
    pedido: it.guiaOP ? `#${numero} · O.P. ${it.guiaOP}` : `#${numero}`,
    cliente,
    produto: it.nomeProduto?.trim() || it.codigoItem?.trim() || `Item ${i + 1}`,
    quantidade:
      typeof it.quantidadeConfirmada === "number" && it.quantidadeConfirmada > 0
        ? it.quantidadeConfirmada.toLocaleString("pt-BR")
        : "—",
    status: urgente ? `${status} · Atrasado` : status,
    urgente,
    dataEntrega,
  }));
}

export const fetchTvDashboardItems = createServerFn({ method: "GET" })
  .middleware([exigirLogin])
  .handler(async ({ context }): Promise<TvDashboardResposta> => {
    const { data: pode, error } = await context.supabase.rpc("pode_acessar_modulo", { _modulo: "producao" });
    if (error || pode !== true) throw new Error("Sem acesso ao módulo Produção.");

    const { data, error: erroPedidos } = await context.supabase
      .from("requests")
      .select("id, client, items, pedido")
      .not("pedido", "is", null)
      .order("updated_at", { ascending: false })
      .limit(300);
    if (erroPedidos) {
      console.error("[TV PCP] pedidos:", erroPedidos);
      return { itens: [], aviso: "Não foi possível ler os pedidos agora." };
    }
    const itens = ((data ?? []) as unknown as LinhaPedido[]).flatMap((r) => linhasTv(r));
    return { itens, aviso: null };
  });
