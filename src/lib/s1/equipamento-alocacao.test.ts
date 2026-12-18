import { test } from "vitest";
import { strictEqual, ok } from "node:assert";
import {
  allocationHours,
  buildEquipmentDemands,
  checkEquipmentDimensions,
  compatibleEquipment,
  createEquipmentAllocation,
  type EquipmentDemand,
} from "./equipamento-alocacao";
import type { Equipamento } from "./equipamentos";

function equipment(patch: Partial<Equipamento>): Equipamento {
  return {
    id: "eq", setor: "Impressão", nome: "Máquina", fabricante: null,
    produtividade_hora: 1000, comp_min_mm: null, comp_max_mm: null,
    larg_min_mm: null, larg_max_mm: null, alt_min_mm: null, alt_max_mm: null,
    custo_hora: 0, tempo_acerto_min: 0, ativo: true, observacoes: null,
    ...patch,
  };
}

const sormz = equipment({ id: "sormz", nome: "OFF-SET Bicolor Sormz", produtividade_hora: 4000, comp_min_mm: 400, comp_max_mm: 740, larg_min_mm: 280, larg_max_mm: 520 });
const kba = equipment({ id: "kba", nome: "OFF-SET KBA Rapida 105", produtividade_hora: 13000, comp_min_mm: 520, comp_max_mm: 1050, larg_min_mm: 360, larg_max_mm: 720 });
const demand: EquipmentDemand = {
  itemId: "item-1", componentId: "comp-1", componenteNome: "Principal", etapa: "impressao",
  etapaLabel: "Impressão", setor: "Impressão", formato: { comprimentoMm: 1050, larguraMm: 720 }, unidadeBase: "folhas",
};

test("Sormz rejects 1050x720 and suggests the compatible KBA", () => {
  strictEqual(checkEquipmentDimensions(sormz, demand.formato).status, "incompatible");
  strictEqual(checkEquipmentDimensions(kba, demand.formato).status, "compatible");
  strictEqual(compatibleEquipment([sormz, kba], demand)[0]?.id, "kba");
});

test("a 90 degree rotation is accepted when both axes fit", () => {
  const check = checkEquipmentDimensions(sormz, { comprimentoMm: 520, larguraMm: 740 });
  strictEqual(check.status, "compatible");
  strictEqual(check.rotated, true);
});

test("rigid box height above 120 mm is rejected on HM 500Z", () => {
  const hm = equipment({ setor: "Caixa Rígida", nome: "Caixa Rígida Pistão - 1 HM 500Z", comp_min_mm: 60, comp_max_mm: 450, larg_min_mm: 80, larg_max_mm: 400, alt_min_mm: 10, alt_max_mm: 120 });
  const check = checkEquipmentDimensions(hm, { comprimentoMm: 300, larguraMm: 200, alturaMm: 140 });
  strictEqual(check.status, "incompatible");
  ok(check.message?.includes("Alt: 10–120mm"));
});

test("missing dimensions require confirmation instead of a false compatibility", () => {
  strictEqual(checkEquipmentDimensions(kba, {}).status, "missing");
  strictEqual(compatibleEquipment([kba], { ...demand, formato: {} }).length, 0);
});

test("inactive equipment and other sectors are never suggested", () => {
  const inactive = { ...kba, ativo: false };
  const other = { ...kba, setor: "Laminação" };
  strictEqual(compatibleEquipment([inactive, other, sormz], { ...demand, formato: { comprimentoMm: 500, larguraMm: 400 } })[0]?.id, "sormz");
});

test("machine hours include setup and use real productivity", () => {
  const allocation = createEquipmentAllocation(demand, { ...kba, tempo_acerto_min: 30, custo_hora: 240 });
  strictEqual(allocationHours(allocation, 13000), 1.5);
  strictEqual(allocation.aplicarCustoHora, true);
  strictEqual(allocation.custoHora, 240);
});

test("a new equipment selection resets the manual hourly rate to its registered value", () => {
  const previous = createEquipmentAllocation(demand, { ...sormz, custo_hora: 100 });
  previous.custoHora = 90;
  const next = createEquipmentAllocation(demand, { ...kba, custo_hora: 240 }, previous);
  strictEqual(next.custoHora, 240);
  strictEqual(next.aplicarCustoHora, true);
});

test("rigid boxes allocate fresa, cover, forming and base-lid coupling", () => {
  const demands = buildEquipmentDemands({
    itemId: "item-1", isCaixaRigid: true, peca: { comprimentoMm: 300, larguraMm: 200, alturaMm: 100 },
    components: [{ id: "comp-1", nome: "Principal", numCores: 0, folhaLarguraMm: 800, folhaAlturaMm: 1000, processes: {
      bopp: false, vernizAgua: false, uvTotal: false, uvLocal: false, corte: true, relevo: false, hot: false, colagem: false,
    } }],
  });
  strictEqual(demands.filter(item => item.itemId === "item-1").length, 5);
  strictEqual(demands.find(item => item.etapa === "formacaoCaixa")?.formato.alturaMm, 100);
  strictEqual(demands.find(item => item.etapa === "acoplamento")?.unidadeBase, "pecas");
});
