import { test } from "vitest";
import { strictEqual, ok, throws } from "node:assert";
import { DEFAULT_MARKUP_RATES, parsePercent, markupDivisor, financialBreakdown } from "./markup-divisor";
import { calcOrcamentoMulti, BUDGET_SUBSTRATES } from "./orcamento-calc";

test("default taxes and net profit use the inside divisor", () => {
  strictEqual(DEFAULT_MARKUP_RATES.icms, 18);
  strictEqual(DEFAULT_MARKUP_RATES.pis, 1.65);
  strictEqual(DEFAULT_MARKUP_RATES.cofins, 7.6);
  strictEqual(DEFAULT_MARKUP_RATES.despesas, 0);
  strictEqual(DEFAULT_MARKUP_RATES.prazo, 1);
  strictEqual(DEFAULT_MARKUP_RATES.lucro, 30);
  const result = markupDivisor(DEFAULT_MARKUP_RATES);
  ok(Math.abs(result.somaPercentuais - 58.25) < 1e-10);
  ok(Math.abs((result.fatorMarkup ?? 0) - 1 / 0.4175) < 1e-10);
});
test("commas and periods preserve decimal percentage input", () => {
  strictEqual(parsePercent("1,65"), 1.65);
  strictEqual(parsePercent("7.60"), 7.6);
  strictEqual(parsePercent(""), 0);
});
test("95 percent and above cannot produce a selling price", () => {
  for (const lucro of [66.75, 72.75, 90]) {
    strictEqual(markupDivisor({ ...DEFAULT_MARKUP_RATES, lucro }).valid, false);
    strictEqual(markupDivisor({ ...DEFAULT_MARKUP_RATES, lucro }).fatorMarkup, null);
    throws(() => financialBreakdown(1000, { ...DEFAULT_MARKUP_RATES, lucro }));
  }
  strictEqual(markupDivisor({ ...DEFAULT_MARKUP_RATES, lucro: 66.74 }).valid, true);
});
test("financial amounts are percentages of sale and reconcile to final price", () => {
  const rates = { ...DEFAULT_MARKUP_RATES, despesas: 5 };
  const r = financialBreakdown(1000, rates);
  ok(Math.abs(r.precoFinal - 1000 / 0.3675) < 1e-9);
  strictEqual(r.icms, r.precoFinal * 18 / 100);
  strictEqual(r.lucro, r.precoFinal * 30 / 100);
  ok(Math.abs(1000 + r.icms + r.pis + r.cofins + r.despesas + r.prazo + r.lucro - r.precoFinal) < 1e-9);
});
test("all four quantity columns apply divisor to their own industrial cost", () => {
  const substrate = BUDGET_SUBSTRATES.find(s => s.id === "triplex-300");
  if (!substrate) throw new Error("Missing test substrate");
  for (const quantidade of [3000, 5000, 10000, 15000]) {
    const r = calcOrcamentoMulti({ quantidade, novoProduto: true, custoFacaNova: 1750,
      rates: DEFAULT_MARKUP_RATES, components: [{ id: "one", nome: "Caixa", substrate,
        poses: 2, numCores: 4, hasFaca: true, hasAcabamentoSuperficie: false }] });
    ok(Math.abs(r.precoVendaTotal - r.custoIndustrial / 0.4175) < 1e-8);
    strictEqual(r.precoUnitario, r.precoVendaTotal / quantidade);
  }
});
test("manual multiplier overrides divisor and reconciles the financial breakdown", () => {
  for (const text of ["2,2", "1.9"]) {
    const index = parsePercent(text);
    const result = financialBreakdown(1000, DEFAULT_MARKUP_RATES, index);
    strictEqual(result.precoFinal, 1000 * index);
    ok(Math.abs(1000 + result.icms + result.pis + result.cofins + result.despesas + result.prazo + result.lucro + result.ajusteIndice - result.precoFinal) < 1e-9);
  }
  for (const index of [0, -1, NaN, Infinity]) strictEqual(markupDivisor(DEFAULT_MARKUP_RATES, index).valid, false);
});
test("52.65 percent produces the official 2.11 divisor example", () => {
  const result = markupDivisor({ icms: 18, pis: 1.65, cofins: 7.6, despesas: 0, prazo: 1, lucro: 24.4 });
  ok(Math.abs(result.somaPercentuais - 52.65) < 1e-9);
  strictEqual(result.fatorMarkup?.toFixed(2), "2.11");
});