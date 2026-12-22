// Gravação do orçamento na tabela `orcamentos` (uma linha por item da S.O.D.), D-035.
// `entradas` guarda tudo o que foi digitado (componentes, mark-up, quantidades) e
// `resultados` o preço de cada quantidade. As colunas de resumo continuam
// alimentando o Gerenciamento de Contas (listarOrcamentosFn).
import { exigirBanco } from "@/lib/gravacao";
import { MODO_PREVIA } from "@/lib/previa";
import type { Ficha, Markup, Totais } from "./motor";
import type { ComponenteOrcamento } from "./sod";

export const SITUACOES = ["rascunho", "enviado", "aprovado", "perdido"] as const;
export type Situacao = (typeof SITUACOES)[number];
export const ROTULO_SITUACAO: Record<Situacao, string> = {
  rascunho: "Rascunho",
  enviado: "Enviado ao cliente",
  aprovado: "Aprovado",
  perdido: "Perdido",
};

export interface EntradasOrcamento {
  /** Formato do JSON (para migrar no futuro). */
  versao: 1;
  componentes: ComponenteOrcamento[];
  /** Quantidade principal. */
  quantidade: number;
  /** Outras quantidades para comparar (tabela "várias quantidades"). */
  outras_quantidades: number[];
  markup: Markup;
  /** Preço unitário negociado com o cliente (0 = não negociado). */
  preco_negociado: number;
  observacoes: string;
}

export interface OrcamentoSalvo {
  id: string;
  numero: number;
  request_id: string;
  item_id: string;
  entradas: EntradasOrcamento;
  resultados: Totais[];
  situacao: Situacao;
  motivo_perda: string | null;
  updated_at: string;
}

export interface LinhaLista {
  id: string;
  numero: number;
  request_id: string;
  item_id: string;
  situacao: Situacao;
  quantidades: number[];
  preco_unitario: number | null;
  preco_total: number | null;
  custo_industrial: number | null;
  updated_at: string;
}

export async function carregarOrcamento(
  requestId: string,
  itemId: string,
): Promise<OrcamentoSalvo | null> {
  if (MODO_PREVIA) return null;
  const { data, error } = await exigirBanco()
    .from("orcamentos")
    .select(
      "id, numero, request_id, item_id, entradas, resultados, situacao, motivo_perda, updated_at",
    )
    .eq("request_id", requestId)
    .eq("item_id", itemId)
    .maybeSingle();
  if (error) throw error;
  // Linha de outro formato (orçamento antigo do S1): a tela monta de novo a partir da S.O.D.
  return (data as unknown as OrcamentoSalvo | null) ?? null;
}

export async function listarOrcamentos(): Promise<LinhaLista[]> {
  if (MODO_PREVIA) return [];
  const { data, error } = await exigirBanco()
    .from("orcamentos")
    .select(
      "id, numero, request_id, item_id, situacao, quantidades, preco_unitario, preco_total, custo_industrial, updated_at",
    )
    .order("numero", { ascending: false })
    .limit(2000);
  if (error) throw error;
  return (data ?? []) as unknown as LinhaLista[];
}

/** Grava (cria ou atualiza) o orçamento do item. Devolve o número. */
export async function salvarOrcamento(args: {
  requestId: string;
  itemId: string;
  entradas: EntradasOrcamento;
  resultados: Totais[];
  situacao: Situacao;
  motivoPerda: string | null;
  /** updated_at lido ao abrir: impede gravar por cima de quem salvou depois. */
  versaoLida: string | null;
}): Promise<{ numero: number; updated_at: string }> {
  const db = exigirBanco();
  const principal = args.resultados[0];
  const linha = {
    request_id: args.requestId,
    item_id: args.itemId,
    entradas: limparEntradas(args.entradas),
    resultados: args.resultados,
    quantidades: args.resultados.map((r) => r.quantidade),
    preco_unitario: principal?.unitario ?? null,
    preco_total: principal?.total ?? null,
    custo_industrial: principal?.custo ?? null,
    situacao: args.situacao,
    motivo_perda: args.situacao === "perdido" ? args.motivoPerda : null,
  };
  if (args.versaoLida) {
    const { data, error } = await db
      .from("orcamentos")
      .update(linha)
      .eq("request_id", args.requestId)
      .eq("item_id", args.itemId)
      .eq("updated_at", args.versaoLida)
      .select("numero, updated_at");
    if (error) throw error;
    if (!data?.length)
      throw new Error(
        "Outra pessoa salvou este orçamento depois que você abriu. Recarregue a página para ver a versão atual.",
      );
    return data[0] as { numero: number; updated_at: string };
  }
  const { data, error } = await db
    .from("orcamentos")
    .insert(linha)
    .select("numero, updated_at")
    .single();
  if (error) {
    if (error.code === "23505")
      throw new Error("Este item já tem orçamento salvo por outra pessoa. Recarregue a página.");
    throw error;
  }
  return data as { numero: number; updated_at: string };
}

// Campos de resultado são recalculados ao abrir; só guarda o que foi digitado e os resultados por item.
function limparEntradas(e: EntradasOrcamento): EntradasOrcamento {
  return {
    ...e,
    componentes: e.componentes.map((c) => ({
      ...c,
      ficha: Object.fromEntries(
        Object.entries(c.ficha).filter(([, v]) => v !== undefined),
      ) as Ficha,
    })),
  };
}
