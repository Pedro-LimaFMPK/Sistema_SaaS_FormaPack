/**
 * Formatação usada por Comercial e Cadastros. Saiu do antigo motor de orçamento do S1
 * (orcamento-calc.ts), retirado em 22/12/2026 para entrar o novo sistema de orçamentos.
 */

export function brl(n: number): string {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** "1000/2000/5000" → [1000, 2000, 5000] (tiragens). */
export function parseQuantities(input: string): number[] {
  if (!input) return [];
  return input
    .split("/")
    .map((s) => Number(s.replace(/\D/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0);
}
