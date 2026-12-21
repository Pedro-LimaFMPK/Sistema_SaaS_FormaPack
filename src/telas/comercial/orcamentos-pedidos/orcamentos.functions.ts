/**
 * Funções de servidor do orçamento salvo (tabela `orcamentos`). Login exigido e
 * cliente Supabase com a sessão do usuário: o RLS vale aqui também.
 */
import { createServerFn } from "@tanstack/react-start";
import { exigirLogin } from "@/lib/supabase/middleware";
import {
  colunasResumo,
  validarEntradas,
  validarResultados,
  type EntradasOrcamento,
  type ResultadoSalvo,
} from "./orcamento-salvo";

export interface OrcamentoSalvo {
  requestId: string;
  itemId: string;
  /** Validado/restaurado na tela por restaurarEntradas. */
  entradas: EntradasOrcamento | null;
  resultados: ResultadoSalvo[];
  atualizadoEm: string;
}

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

const idValido = (v: unknown) => typeof v === "string" && v.length > 0 && v.length <= 120;
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Orçamentos salvos de uma S.O.D. (todos os itens). */
export const lerOrcamentosDaSodFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator((d: { requestId: string }) => {
    if (!idValido(d?.requestId)) throw new Error("S.O.D. inválida.");
    return d;
  })
  .handler(async ({ data, context }): Promise<OrcamentoSalvo[]> => {
    const { data: linhas, error } = await context.supabase
      .from("orcamentos")
      .select("request_id, item_id, entradas, resultados, updated_at")
      .eq("request_id", data.requestId);
    if (error) falha("lerOrcamentos", error);
    return (linhas ?? []).map((l) => ({
      requestId: l.request_id as string,
      itemId: l.item_id as string,
      entradas: (l.entradas ?? null) as EntradasOrcamento | null,
      resultados: (l.resultados ?? []) as ResultadoSalvo[],
      atualizadoEm: l.updated_at as string,
    }));
  });

/** Grava (ou atualiza) o cálculo de um item. */
export const salvarOrcamentoFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator(
    (d: {
      requestId: string;
      itemId: string;
      entradas: EntradasOrcamento;
      resultados: ResultadoSalvo[];
    }) => {
      if (!idValido(d?.requestId) || !idValido(d?.itemId)) throw new Error("Item inválido.");
      const erro = validarEntradas(d.entradas) ?? validarResultados(d.resultados);
      if (erro) throw new Error(erro);
      return d;
    },
  )
  .handler(async ({ data, context }) => {
    const { data: req, error: erroReq } = await context.supabase
      .from("requests")
      .select("id, items")
      .eq("id", data.requestId)
      .maybeSingle();
    if (erroReq) falha("salvarOrcamento.requests", erroReq);
    if (!req) throw new Error("S.O.D. não encontrada.");
    const itens = (req.items ?? []) as { itemId?: string }[];
    if (!itens.some((i) => i.itemId === data.itemId))
      throw new Error("Este item não pertence à S.O.D.");

    const { data: salvo, error } = await context.supabase
      .from("orcamentos")
      .upsert(
        {
          request_id: data.requestId,
          item_id: data.itemId,
          entradas: data.entradas,
          resultados: data.resultados,
          ...colunasResumo(data.resultados),
        },
        { onConflict: "request_id,item_id" },
      )
      .select("updated_at")
      .single();
    if (error) falha("salvarOrcamento", error);
    return { ok: true, atualizadoEm: salvo.updated_at as string };
  });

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
