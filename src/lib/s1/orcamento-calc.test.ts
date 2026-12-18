import { test } from "vitest";
import { strictEqual, ok } from "node:assert";
import { BUDGET_SUBSTRATES, calcOrcamentoMulti, findSubstrateForMaterial, parseGramatura, resolveSubstrateSpec, type ComponentCalcInput } from "./orcamento-calc";
import { DEFAULT_MARKUP_RATES } from "./markup-divisor";
import { DEFAULT_BUDGET_PARAMETERS, PROCESS_LABELS, detectBoppType, detectBudgetProcesses, detectInkType, budgetComponentDefaults, type BudgetClicheMaterial, type BudgetHotFoilType, type BudgetInkType, type ProcessKey } from "./budget-parameters";
import type { PackagingRequest, RequestItem } from "./requests";

const component: ComponentCalcInput = { id: "one", nome: "Cartucho", substrate: {
  id: "test", label: "Teste", gramatura: 300, valorKg: 10, folhaLarguraMm: 500, folhaAlturaMm: 400, group: "Triplex",
}, poses: 2, numCores: 4, hasFaca: true, hasAcabamentoSuperficie: false,
  processes: detectBudgetProcesses([], "", true) };
function quote(patch: Partial<Parameters<typeof calcOrcamentoMulti>[0]> = {}) {
  return calcOrcamentoMulti({ quantidade: 3000, novoProduto: true, custoFacaNova: 1750, rates: DEFAULT_MARKUP_RATES, components: [component], ...patch });
}
function near(a: number, b: number) { ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`); }
test("plates cost 70 per color", () => strictEqual(quote().components[0].custoChapas, 280));
test("printing setup costs 150 per color", () => strictEqual(quote().components[0].custoSetupKba, 600));
test("machine runs at 12000 sheets/hour for 120/hour", () => near(quote().components[0].custoHoraMaquina, 1650 / 12000 * 120));
test("CMYK ink uses area, four colors, 33 percent coverage, 0.005 kg and 56.58/kg", () => near(quote().components[0].custoTinta, 1650 * 0.5 * 0.4 * 4 * 0.33 * 0.005 * 56.58));
test("nonprinted components have no plates, setup, ink or machine cost", () => strictEqual(quote({ components: [{ ...component, numCores: 0 }] }).blocoB, 0));
for (const [process, cost] of Object.entries({ bopp: 330 * 0.9, vernizAgua: 330 * 0.1, uvTotal: 330 * 0.22,
  uvLocal: 300 + 80 + 1.65 * 80, corte: 80 + 1.65 * 60, relevo: 155 + 80 + 1.65 * 60,
  hot: 155 + 1.65 * 100 + 0.05 * 0.1 * 3000 * 1.61, colagem: 150 + 3 * (30 + 15) })) {
  test(`${process} follows official formula and can be switched off`, () => {
    const processes = Object.fromEntries(Object.keys(PROCESS_LABELS).map(key => [key, key === process])) as NonNullable<ComponentCalcInput["processes"]>;
    near(quote({ components: [{ ...component, processes }] }).components[0].custosProcessos[process as ProcessKey], cost);
    near(quote({ components: [{ ...component, processes: { ...processes, [process]: false } }] }).blocoC, 0);
  });
}
test("existing knife removes only new tooling, not cutting or other new components", () => {
  const existing = { ...component, facaExistente: true };
  strictEqual(quote({ components: [existing] }).custoFerramental, 0);
  strictEqual(quote({ components: [existing] }).blocoC, 179);
  strictEqual(quote({ components: [existing, { ...component, id: "new" }] }).custoFerramental, 1750);
  strictEqual(quote({ components: [component, { ...component, id: "new" }] }).custoFerramental, 3500);
  strictEqual(quote({ novoProduto: false }).custoFerramental, 0);
});
test("each component uses its own sheets including waste while glue, tape and packing use final pieces", () => {
  const processes = Object.fromEntries(Object.keys(PROCESS_LABELS).map(key => [key, true])) as NonNullable<ComponentCalcInput["processes"]>;
  const r = quote({ components: [{ ...component, processes, poses: 4 }, { ...component, id: "two", processes, poses: 2 }], montagemManual: true });
  const [fourPoses, twoPoses] = r.components;
  strictEqual(fourPoses.folhasComQuebra, 870);
  strictEqual(twoPoses.folhasComQuebra, 1650);
  near(fourPoses.custosProcessos.corte, 80 + 0.87 * 60);
  near(twoPoses.custosProcessos.corte, 80 + 1.65 * 60);
  near(fourPoses.custosProcessos.relevo, 155 + 80 + 0.87 * 60);
  near(fourPoses.custosProcessos.uvLocal, 300 + 80 + 0.87 * 80);
  near(fourPoses.custosProcessos.hot, 155 + 0.87 * 100 + 0.05 * 0.1 * 3000 * 1.61);
  strictEqual(fourPoses.custosProcessos.colagem, 285);
  strictEqual(twoPoses.custosProcessos.colagem, 285);
  strictEqual(r.custoCaixas, 31.9);
  strictEqual(r.custoMontagem, 150);
});
test("sheet waste uses the greater of 10 percent and the 120-sheet minimum", () => {
  // 100 peças / 2 poses = 50 folhas brutas; 10% = 5 < 120 → piso de 120
  strictEqual(quote({ quantidade: 100 }).components[0].folhasComQuebra, 170);
  // 3000 peças / 2 poses = 1500 folhas brutas; 10% = 150 > 120 → percentual vence
  strictEqual(quote().components[0].folhasComQuebra, 1650);
  // Piso editável: zerado volta a ser só o percentual
  strictEqual(quote({ quantidade: 100, parameters: { ...DEFAULT_BUDGET_PARAMETERS, quebraMinimaFolhas: 0 } }).components[0].folhasComQuebra, 55);
});
test("BOPP respects the 250 minimum on low runs and scales by m² above it", () => {
  const boppOnly = Object.fromEntries(Object.keys(PROCESS_LABELS).map(key => [key, key === "bopp"])) as NonNullable<ComponentCalcInput["processes"]>;
  // 100 peças: área ≈ 34 m² × 0,9 ≈ R$ 31 < 250 → piso
  strictEqual(quote({ quantidade: 100, components: [{ ...component, processes: boppOnly }] }).components[0].custosProcessos.bopp, 250);
  // 3000 peças: 330 m² × 0,9 = 297 > 250 → proporcional
  near(quote({ components: [{ ...component, processes: boppOnly }] }).components[0].custosProcessos.bopp, 330 * 0.9);
});
test("glue adds the fixed 150 setup on top of the per-thousand cost", () => {
  const colagemOnly = Object.fromEntries(Object.keys(PROCESS_LABELS).map(key => [key, key === "colagem"])) as NonNullable<ComponentCalcInput["processes"]>;
  near(quote({ quantidade: 500, components: [{ ...component, processes: colagemOnly }] }).components[0].custosProcessos.colagem, 150 + 0.5 * 45);
  // Acerto editável: zerado volta a ser só o milheiro
  near(quote({ quantidade: 500, parameters: { ...DEFAULT_BUDGET_PARAMETERS, acertoColagem: 0 }, components: [{ ...component, processes: colagemOnly }] }).components[0].custosProcessos.colagem, 0.5 * 45);
});
test("shipping boxes round up every 300 pieces at 3.19 each and can be disabled", () => {
  near(quote({ quantidade: 301 }).custoCaixas, 6.38);
  strictEqual(quote({ quantidade: 300 }).custoCaixas, 3.19);
  strictEqual(quote({ caixasEmbarque: false }).custoCaixas, 0);
});
test("manual assembly is optional and costs 0.05 per piece", () => {
  strictEqual(quote().custoMontagem, 0);
  strictEqual(quote({ montagemManual: true }).custoMontagem, 150);
});
test("editable prices flow to all quantity columns and manual selling multiplier", () => {
  for (const quantidade of [3000, 5000, 10000, 15000]) {
    const r = quote({ quantidade, parameters: { ...DEFAULT_BUDGET_PARAMETERS, chapa: 100, tintaCmykKg: 160 }, indiceManual: 2.2 });
    strictEqual(r.components[0].custoChapas, 400);
    near(r.precoVendaTotal, r.custoIndustrial * 2.2);
    near(r.precoUnitario, r.precoVendaTotal / quantidade);
  }
});
test("finishing defaults distinguish total and localized UV and enable Cartucho glue", () => {
  const r = detectBudgetProcesses(["verniz-uv", "lam-bopp-fosco", "hot-dourado", "alto-relevo"], "cartucho", true);
  strictEqual(r.uvLocal, true); strictEqual(r.uvTotal, false); strictEqual(r.bopp, true);
  strictEqual(r.hot, true); strictEqual(r.relevo, true); strictEqual(r.colagem, true);
});
test("explicit F8 existing-knife and finishing choices take precedence over SOD", () => {
  const item = { itemId: "item", modelId: "", finishings: ["hot-dourado"], engineering: { components: [{ id: "one", nome: "Principal", faca_existente: true }] } } as unknown as RequestItem;
  const req = { f8: { forms: { "item::Principal": { faca_existente: false, acabamentos: ["Alto Relevo"] } } } } as unknown as PackagingRequest;
  const [r] = budgetComponentDefaults(req, item);
  strictEqual(r.facaExistente, false); strictEqual(r.processes.hot, false); strictEqual(r.processes.relevo, true);
});
test("printing colors are read separately from each F8 component", () => {
  const item = { itemId: "item", modelId: "", finishings: [], cores: "4x0" } as unknown as RequestItem;
  const req = { f8: { produtos: [{ itemId: "item", comps: ["Miolo"] }], forms: {
    "item::Miolo": { ladosImpressao: "Frente e Verso", frente: { cromia: true }, verso: { cromia: true } },
  } } } as unknown as PackagingRequest;
  strictEqual(budgetComponentDefaults(req, item)[0].cores, "4x4");
});

test("each ink category uses its real purchase price", () => {
  const rates: Record<BudgetInkType, number> = { cmyk: 56.58, pantone: 146.54, metalica: 208.15, serigrafia: 233.91 };
  for (const [tintaTipo, rate] of Object.entries(rates) as [BudgetInkType, number][]) {
    near(quote({ components: [{ ...component, tintaTipo }] }).components[0].custoTinta, 330 * 4 * 0.33 * 0.005 * rate);
  }
});

test("each BOPP variant uses its own rate and preserves the 250 minimum", () => {
  const processes = { ...component.processes!, bopp: true };
  const parameters = { ...DEFAULT_BUDGET_PARAMETERS, minimoBopp: 0 };
  const rates = { generico: 0.9, fosco: 0.59, prata: 1.32, pretoBrilho: 2.09 } as const;
  for (const [boppTipo, rate] of Object.entries(rates) as ["generico" | "fosco" | "prata" | "pretoBrilho", number][]) {
    near(quote({ parameters, components: [{ ...component, processes, boppTipo }] }).components[0].custosProcessos.bopp, 330 * rate);
  }
});

test("Zinco, Latão and Alumínio replace the single clichê price", () => {
  const rates: Record<BudgetClicheMaterial, number> = { zinco: 155, latao: 282.84, aluminio: 441.05 };
  const processes = { ...component.processes!, corte: false, relevo: true };
  for (const [clicheMaterial, price] of Object.entries(rates) as [BudgetClicheMaterial, number][]) {
    near(quote({ components: [{ ...component, processes, clicheMaterial }] }).components[0].custosProcessos.relevo, price + 80 + 1.65 * 60);
  }
});

test("hotstamping foil uses the selected Ouro, PET, Rose or Pink rate", () => {
  const rates: Record<BudgetHotFoilType, number> = { ouro: 1.61, ouroPet: 2.57, rose: 2.4, pink: 2.98 };
  const processes = { ...component.processes!, corte: false, hot: true };
  for (const [fitaHotTipo, rate] of Object.entries(rates) as [BudgetHotFoilType, number][]) {
    near(quote({ components: [{ ...component, processes, fitaHotTipo }] }).components[0].custosProcessos.hot, 155 + 1.65 * 100 + 15 * rate);
  }
});

test("substrate charged by sheet ignores grammage and multiplies sheets including waste", () => {
  const substrate = BUDGET_SUBSTRATES.find(s => s.id === "parana-1-6mm");
  if (!substrate) throw new Error("Paraná substrate missing");
  const result = quote({ quantidade: 1000, components: [{ ...component, substrate }] });
  strictEqual(result.components[0].folhasComQuebra, 620);
  near(result.components[0].custoPapel, 620 * 4.74);
  strictEqual(result.prazoMaximoInsumos, 15);
});

test("accessories multiply quantity by consumption per piece and enter industrial cost before markup", () => {
  const accessories = { "ima-10-2": { ativo: true, consumo: 2 }, "fita-pet": { ativo: true, consumo: 3 } };
  const base = quote({ quantidade: 1000 });
  const result = quote({ quantidade: 1000, accessories });
  near(result.custosAcessorios["ima-10-2"], 1000 * 2 * 0.86);
  near(result.custosAcessorios["fita-pet"], 1000 * 3 * 0.0415);
  near(result.custoIndustrial - base.custoIndustrial, 1844.5);
  strictEqual(result.prazoMaximoInsumos, 30);
});

test("lead time alert threshold uses the longest selected input", () => {
  strictEqual(quote({ caixasEmbarque: false }).prazoMaximoInsumos, 4);
  strictEqual(quote({ caixasEmbarque: false, accessories: { "janela-pet-cristal-025": { ativo: true, consumo: 0.001 } } }).prazoMaximoInsumos, 20);
  strictEqual(quote({ caixasEmbarque: false, accessories: { "fita-gorgurao": { ativo: false, consumo: 1 } } }).prazoMaximoInsumos, 4);
});

test("SOD and F8 selections choose BOPP and ink categories automatically", () => {
  strictEqual(detectBoppType(["lam-bopp-prata"]), "prata");
  strictEqual(detectBoppType(["Laminação BOPP Preto Brilho"]), "pretoBrilho");
  strictEqual(detectBoppType(["lam-bopp-brilho"]), "generico");
  strictEqual(detectInkType({ frente: { pantoneAtivo: true, pantoneList: ["PANTONE 091 C"] } }), "pantone");
  strictEqual(detectInkType({ frente: { tintaEspecialAtiva: true, tintaEspecialOutra: "TKGold Ouro" } }), "metalica");
  strictEqual(detectInkType({ verso: { tintaBrancaSilk: true } }), "serigrafia");
});

test("substrates saved by database name keep their own price and charging unit", () => {
  strictEqual(findSubstrateForMaterial("db:Triplex Ningbo").valorKg, 8.78);
  strictEqual(findSubstrateForMaterial("Triplex Vitabianco").valorKg, 11);
  strictEqual(findSubstrateForMaterial("db:Paraná 1.6mm Face Branca").unidadeCobranca, "folha");
  strictEqual(findSubstrateForMaterial("db:Paraná 1.6mm Face Branca").valorKg, 5.23);
});

test("supplier paper brands have no fixed grammage or sheet format", () => {
  for (const id of ["triplex-ningbo", "triplex-vitabianco", "triplex-supera-white", "couche-nevia-suzano-fosco", "offset-chambril", "klafold-276", "kraft-klaliner", "kraft-eukaliner"]) {
    const substrate = BUDGET_SUBSTRATES.find(s => s.id === id);
    if (!substrate) throw new Error(`Missing substrate ${id}`);
    strictEqual(substrate.gramatura, undefined);
    strictEqual(substrate.folhaLarguraMm, undefined);
    strictEqual(substrate.folhaAlturaMm, undefined);
    strictEqual(substrate.unidadeCobranca ?? "kg", "kg");
  }
});

test("supplier selection keeps the component grammage and SOD imposition format", () => {
  const ningbo = resolveSubstrateSpec("triplex-ningbo", { gramatura: "275g", aproveitamento: "4 poses 1/2 de 660x960mm" });
  strictEqual(ningbo.gramatura, 275);
  strictEqual(ningbo.folhaLarguraMm, 480);
  strictEqual(ningbo.folhaAlturaMm, 660);
  strictEqual(ningbo.valorKg, 8.78);
  strictEqual(ningbo.prazoEntregaDias, 3);

  const vitabianco = resolveSubstrateSpec("triplex-vitabianco", { gramatura: 275, folhaLarguraMm: 560, folhaAlturaMm: 380 });
  strictEqual(vitabianco.gramatura, 275);
  strictEqual(vitabianco.folhaLarguraMm, 560);
  strictEqual(vitabianco.folhaAlturaMm, 380);
  strictEqual(vitabianco.valorKg, 11);
});

test("legacy Klafold 276g remains readable without fixing the brand grammage", () => {
  const legacy = findSubstrateForMaterial("db:Klafold 276g");
  strictEqual(legacy.label, "Klafold");
  strictEqual(legacy.gramatura, undefined);
  strictEqual(resolveSubstrateSpec("db:Klafold 276g", { gramatura: "276 g/m²", aproveitamento: "1/4 de 760x1120mm" }).gramatura, 276);
  strictEqual(parseGramatura("Paraná 1,6mm"), undefined);
});

test("Paraná 1.6mm always uses fixed 800x1000 sheets regardless of technical kg overrides", () => {
  for (const id of ["parana-1-6mm", "parana-1-6mm-face-branca"]) {
    const substrate = resolveSubstrateSpec(id, { gramatura: 300, aproveitamento: "1/2 de 660x960mm" });
    strictEqual(substrate.unidadeCobranca, "folha");
    strictEqual(substrate.folhaLarguraMm, 800);
    strictEqual(substrate.folhaAlturaMm, 1000);
    strictEqual(substrate.prazoEntregaDias, 15);
  }
});
test("Laminação P.E. Brilho é reconhecida como laminação no orçamento", () => {
  strictEqual(detectBudgetProcesses(["lam-pe-brilho"], "cartucho", true).bopp, true);
  strictEqual(detectBudgetProcesses(["Laminação P.E. Brilho"], "cartucho", true).bopp, true);
});
