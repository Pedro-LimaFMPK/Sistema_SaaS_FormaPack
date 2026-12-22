/**
 * Leitura dos orçamentos salvos (tabela `orcamentos`) para o Gerenciamento de Contas.
 * O antigo orçamento do S1 (tela, cálculo, markup, PDFs) foi retirado em 22/12/2026
 * para entrar o novo sistema de orçamentos; esta leitura fica até ele definir onde grava.
 * Login exigido e cliente Supabase com a sessão do usuário: o RLS vale aqui também.
 */
import { createServerFn } from "@tanstack/react-start";
import { exigirLogin } from "@/lib/supabase/middleware";

export interface ResumoOrcamento {
  requestId: string;
  itemId: string;
  quantidades: number[];
  precoUnitario: number | null;
  precoTotal: number | null;
  custoIndustrial: number | null;
  criadoEm: string;
  atualizadoEm: string;
}

function falha(escopo: string, erro: unknown): never {
  console.error(`[DB] ${escopo}:`, erro);
  throw new Error("Falha ao acessar os orçamentos. Tente novamente.");
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Resumo de todos os orçamentos salvos (lista e métricas). */
export const listarOrcamentosFn = createServerFn({ method: "GET" })
  .middleware([exigirLogin])
  .handler(async ({ context }): Promise<ResumoOrcamento[]> => {
    const { data: linhas, error } = await context.supabase
      .from("orcamentos")
      .select(
        "request_id, item_id, quantidades, preco_unitario, preco_total, custo_industrial, created_at, updated_at",
      )
      .order("updated_at", { ascending: false });
    if (error) falha("listarOrcamentos", error);
    return (linhas ?? []).map((l) => ({
      requestId: l.request_id as string,
      itemId: l.item_id as string,
      quantidades: (l.quantidades ?? []) as number[],
      precoUnitario: num(l.preco_unitario),
      precoTotal: num(l.preco_total),
      custoIndustrial: num(l.custo_industrial),
      criadoEm: l.created_at as string,
      atualizadoEm: l.updated_at as string,
    }));
  });
