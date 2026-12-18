/**
 * Aplicações (linhas de produto) de substratos e acabamentos.
 * No banco ficam os slugs de `categorias_produto`; na tela, os rótulos do S1.
 */
export const APLICACOES = [
  { valor: "caixa-rigida", rotulo: "Caixas Rígidas" },
  { valor: "cartucho", rotulo: "Cartuchos" },
  { valor: "sacola", rotulo: "Sacolas" },
  { valor: "food-box", rotulo: "Food / Alimentício" },
  { valor: "bercos-acessorios", rotulo: "Berços / Acessórios" },
  { valor: "outros", rotulo: "Outros" },
] as const;

/** Acabamentos não têm a linha Berços / Acessórios (como no S1). */
export const APLICACOES_ACABAMENTO = APLICACOES.filter((a) => a.valor !== "bercos-acessorios");

/** Esclarece o alcance de cada linha na hora de marcar as aplicações (S1). */
export const APLICACAO_DICA: Record<string, string> = {
  outros: "tags, envelopes, cartelas e flyers",
};

export function rotuloAplicacao(slug: string): string {
  return APLICACOES.find((a) => a.valor === slug)?.rotulo ?? slug;
}
