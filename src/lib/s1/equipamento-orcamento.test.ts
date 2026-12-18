import { test } from "vitest";
import { strictEqual } from "node:assert";
import { calcOrcamentoMulti, type ComponentCalcInput } from "./orcamento-calc";
import { DEFAULT_MARKUP_RATES } from "./markup-divisor";
import type { EquipmentAllocation, EquipmentStageKey } from "./equipamento-alocacao";

const component: ComponentCalcInput = {
  id: "comp-1", nome: "Principal", poses: 2, numCores: 4, hasFaca: true, hasAcabamentoSuperficie: false,
  substrate: { id: "test", label: "Teste", gramatura: 300, valorKg: 10, folhaLarguraMm: 500, folhaAlturaMm: 400, group: "Triplex" },
  processes: { bopp: false, vernizAgua: false, uvTotal: false, uvLocal: false, corte: true, relevo: false, hot: false, colagem: false },
};

function allocation(etapa: EquipmentStageKey, patch: Partial<EquipmentAllocation> = {}): EquipmentAllocation {
  return {
    itemId: "item-1", componentId: "comp-1", componenteNome: "Principal", etapa, etapaLabel: etapa,
    setor: "Teste", formato: { comprimentoMm: 500, larguraMm: 400 }, unidadeBase: "folhas",
    equipamentoId: `eq-${etapa}`, equipamentoNome: `Máquina ${etapa}`, produtividadeHora: 1000,
    tempoAcertoMin: 0, custoHora: 100, aplicarCustoHora: true, ...patch,
  };
}

function quote(allocations: EquipmentAllocation[], processes = component.processes) {
  return calcOrcamentoMulti({
    quantidade: 3000, components: [{ ...component, processes, equipmentAllocations: allocations }],
    novoProduto: false, custoFacaNova: 1750, rates: DEFAULT_MARKUP_RATES,
  }).components[0]!;
}

test("printing uses selected productivity and setup while an unapplied hourly cost keeps the standard rate", () => {
  const result = quote([allocation("impressao", { produtividadeHora: 4000, tempoAcertoMin: 30, aplicarCustoHora: false })]);
  strictEqual(result.horasEquipamentos.impressao, 0.9125);
  strictEqual(result.custoHoraMaquina, 0.9125 * 120);
});

test("printing applies the editable machine hourly cost when enabled", () => {
  const result = quote([allocation("impressao", { produtividadeHora: 4000, tempoAcertoMin: 30, custoHora: 240 })]);
  strictEqual(result.custoHoraMaquina, 0.9125 * 240);
});

test("cutting hourly cost replaces only the variable per-thousand machine charge", () => {
  const result = quote([allocation("corte")]);
  strictEqual(result.custosProcessos.corte, 80 + 1.65 * 100);
});

test("zero registered hourly cost defaults to off and preserves the official cutting formula", () => {
  const result = quote([allocation("corte", { custoHora: 0, aplicarCustoHora: false })]);
  strictEqual(result.custosProcessos.corte, 179);
});

test("missing productivity cannot zero the legacy variable machine cost", () => {
  const result = quote([allocation("corte", { produtividadeHora: null, aplicarCustoHora: true })]);
  strictEqual(result.custosProcessos.corte, 179);
  strictEqual(result.horasEquipamentos.corte, undefined);
});

test("BOPP keeps its material charge and adds enabled machine hours", () => {
  const result = quote([allocation("laminacao")], { ...component.processes!, corte: false, bopp: true });
  strictEqual(result.custosProcessos.bopp, 330 * 0.9 + 1.65 * 100);
});

test("glue hourly cost replaces labor but preserves glue and fixed setup", () => {
  const result = quote([allocation("colagem", { unidadeBase: "pecas", produtividadeHora: 19100 })], { ...component.processes!, corte: false, colagem: true });
  const expected = 150 + 3 * 15 + (3000 / 19100) * 100;
  strictEqual(result.custosProcessos.colagem, expected);
});

test("all four rigid-box machine stages contribute their hourly costs", () => {
  const result = quote(["fresa", "capaDura", "formacaoCaixa", "acoplamento"].map(etapa => allocation(etapa as EquipmentStageKey)), { ...component.processes!, corte: false });
  strictEqual(result.custoEquipamentosCaixaRigid, 1.65 * 100 * 2 + 3 * 100 * 2);
  strictEqual(result.custoAcabamento, result.custoEquipamentosCaixaRigid);
});
