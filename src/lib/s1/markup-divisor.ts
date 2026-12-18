export interface MarkupRates {
  icms: number;
  pis: number;
  cofins: number;
  despesas: number;
  prazo: number;
  lucro: number;
}

export const DEFAULT_MARKUP_RATES: MarkupRates = {
  icms: 18, pis: 1.65, cofins: 7.6, despesas: 0, prazo: 1, lucro: 30,
};

export function parsePercent(value: string): number {
  return value.trim() === "" ? 0 : Number(value.trim().replace(",", "."));
}

export function markupDivisor(rates: MarkupRates, indiceManual?: number | null) {
  const values = Object.values(rates);
  const somaPercentuais = values.reduce((sum, value) => sum + value, 0);
  const manual = indiceManual !== undefined && indiceManual !== null;
  const valid = values.every(value => Number.isFinite(value) && value >= 0) && somaPercentuais < 95
    && (!manual || (Number.isFinite(indiceManual) && indiceManual > 0));
  return { somaPercentuais, valid, manual, fatorMarkup: valid ? (manual ? indiceManual : 1 / (1 - somaPercentuais / 100)) : null };
}

export function financialBreakdown(custoIndustrial: number, rates: MarkupRates, indiceManual?: number | null) {
  const { fatorMarkup, manual } = markupDivisor(rates, indiceManual);
  if (fatorMarkup === null) throw new Error("Percentuais inválidos para o Markup Divisor.");
  const precoFinal = custoIndustrial * fatorMarkup;
  return {
    fatorMarkup, precoFinal, manual,
    icms: precoFinal * rates.icms / 100,
    pis: precoFinal * rates.pis / 100,
    cofins: precoFinal * rates.cofins / 100,
    despesas: precoFinal * rates.despesas / 100,
    prazo: precoFinal * rates.prazo / 100,
    lucro: precoFinal * rates.lucro / 100,
    ajusteIndice: precoFinal - custoIndustrial - precoFinal * Object.values(rates).reduce((s, v) => s + v, 0) / 100,
  };
}