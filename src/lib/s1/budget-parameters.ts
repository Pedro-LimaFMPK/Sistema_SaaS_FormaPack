import { substratoNomeOf } from "./substratos";
import { finishingLabel, MODELS } from "./pricing";
import { getEngineeringComponents, type PackagingRequest, type RequestItem } from "./requests";

export const DEFAULT_BUDGET_PARAMETERS = {
  quebraMinimaFolhas: 120,
  chapa: 70, acertoImpressao: 150, velocidadeImpressora: 12000, horaImpressora: 120,
  coberturaTinta: 33,
  tintaCmykKg: 56.58, tintaPantoneKg: 146.54, tintaMetalicaKg: 208.15, tintaSerigrafiaKg: 233.91,
  boppM2: 0.9, boppFoscoM2: 0.59, boppPrataM2: 1.32, boppPretoBrilhoM2: 2.09,
  minimoBopp: 250, vernizAguaM2: 0.1, uvTotalM2: 0.22,
  telaUv: 300, acertoUv: 80, uvMilheiro: 80,
  acertoCorte: 80, corteMilheiro: 60,
  clicheZinco: 155, clicheLatao: 282.84, clicheAluminio: 441.05,
  acertoRelevo: 80, relevoMilheiro: 60,
  hotMilheiro: 100, clicheLarguraCm: 5, clicheAlturaCm: 10,
  fitaHotOuroM2: 1.61, fitaHotOuroPetM2: 2.57, fitaHotRoseM2: 2.4, fitaHotPinkM2: 2.98,
  colagemMo: 30, colagemCola: 15, acertoColagem: 150,
  unidadesCaixa: 300, caixaEmbarque: 3.19, montagemUnidade: 0.05,
};
export type BudgetParameters = typeof DEFAULT_BUDGET_PARAMETERS;
export const PROCESS_LABELS = {
  bopp: "Laminação BOPP", vernizAgua: "Verniz Base Água / Offset",
  uvTotal: "Verniz UV Total", uvLocal: "Verniz UV Localizado", corte: "Corte e Vinco",
  relevo: "Relevo (Alto/Baixo)", hot: "Hotstamping", colagem: "Colagem (Cartuchos/Fundos)",
};
export type ProcessKey = keyof typeof PROCESS_LABELS;
export type BudgetProcesses = Record<ProcessKey, boolean>;

export const INK_TYPE_LABELS = {
  cmyk: "CMYK Padrão",
  pantone: "Pantone / Especial",
  metalica: "Metálica / Ouro",
  serigrafia: "Serigrafia / Silk",
} as const;
export type BudgetInkType = keyof typeof INK_TYPE_LABELS;
export const INK_LEAD_DAYS: Record<BudgetInkType, number> = { cmyk: 4, pantone: 7, metalica: 7, serigrafia: 5 };

export const BOPP_TYPE_LABELS = {
  generico: "Brilho / Outros",
  fosco: "Fosco",
  prata: "Prata",
  pretoBrilho: "Preto Brilho",
} as const;
export type BudgetBoppType = keyof typeof BOPP_TYPE_LABELS;

export const CLICHE_MATERIAL_LABELS = { zinco: "Zinco", latao: "Latão", aluminio: "Alumínio" } as const;
export type BudgetClicheMaterial = keyof typeof CLICHE_MATERIAL_LABELS;
export const CLICHE_LEAD_DAYS: Record<BudgetClicheMaterial, number> = { zinco: 3, latao: 5, aluminio: 5 };

export const HOT_FOIL_LABELS = { ouro: "Ouro", ouroPet: "Ouro para PET", rose: "Rose", pink: "Pink" } as const;
export type BudgetHotFoilType = keyof typeof HOT_FOIL_LABELS;

export const ACCESSORY_CATALOG = [
  { id: "ima-10-2", nome: "Ímã 10 × 2 mm", valorUnitario: 0.86, unidadeConsumo: "ímãs/peça", prazoEntregaDias: 1 },
  { id: "ima-8-15", nome: "Ímã 8 × 1,5 mm", valorUnitario: 0.55, unidadeConsumo: "ímãs/peça", prazoEntregaDias: 1 },
  { id: "fita-gorgurao", nome: "Fita Gorgurão", valorUnitario: 0.38, unidadeConsumo: "fitas/peça", prazoEntregaDias: 30 },
  { id: "fita-pet", nome: "Fita PET", valorUnitario: 0.0415, unidadeConsumo: "fitas/peça", prazoEntregaDias: 30 },
  { id: "janela-pet-cristal-025", nome: "Janela PET Cristal 0,25mm", valorUnitario: 14.38, unidadeConsumo: "kg/peça", prazoEntregaDias: 20 },
  { id: "filme-pebd-14", nome: "Filme PEBD 14 micras", valorUnitario: 0.42, unidadeConsumo: "m²/peça", prazoEntregaDias: 3 },
] as const;
export type BudgetAccessoryId = (typeof ACCESSORY_CATALOG)[number]["id"];
export type BudgetAccessorySelection = Partial<Record<BudgetAccessoryId, { ativo: boolean; consumo: number }>>;

function normalized(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export function detectBudgetProcesses(names: readonly string[], category: string, hasFaca: boolean): BudgetProcesses {
  const labels = names.map(name => normalized(finishingLabel(name)));
  const has = (pattern: RegExp) => labels.some(label => pattern.test(label));
  return {
    bopp: has(/bopp|laminacao p\.?\s?e\.?(?:\s|$)/), vernizAgua: has(/verniz.*(?:agua|offset)/),
    uvTotal: has(/(?:uv|u\.v\.?).*total/),
    uvLocal: has(/(?:uv|u\.v\.?).*localizado/), corte: hasFaca,
    relevo: has(/relevo/), hot: has(/hotstamping|hot stamping/),
    colagem: category === "cartucho" || has(/colagem/),
  };
}

export function detectBoppType(names: readonly string[]): BudgetBoppType {
  const labels = names.map(name => normalized(finishingLabel(name)));
  if (labels.some(label => /bopp.*prata/.test(label))) return "prata";
  if (labels.some(label => /bopp.*preto/.test(label))) return "pretoBrilho";
  if (labels.some(label => /bopp.*fosco/.test(label))) return "fosco";
  return "generico";
}

export function detectInkType(form?: Record<string, any>): BudgetInkType {
  const sides = [form?.frente, form?.verso].filter(Boolean);
  if (sides.some(side => side.tintaBrancaSilk)) return "serigrafia";
  const specialText = normalized(sides.map(side => `${side.tintaEspecialOutra ?? ""} ${(side.pantoneList ?? []).join(" ")}`).join(" "));
  if (/metal|ouro|gold/.test(specialText)) return "metalica";
  if (sides.some(side => side.tintaEspecialAtiva || (side.pantoneAtivo && (side.pantoneList ?? []).some((s: string) => s.trim())))) return "pantone";
  return "cmyk";
}

export function detectHotFoilType(names: readonly string[], form?: Record<string, any>): BudgetHotFoilType {
  const text = normalized(`${names.map(finishingLabel).join(" ")} ${JSON.stringify(form?.hotstampingCores ?? "")} ${form?.corHotstamping ?? ""}`);
  if (/pink/.test(text)) return "pink";
  if (/rose|rosa/.test(text)) return "rose";
  if (/pet/.test(text)) return "ouroPet";
  return "ouro";
}

/** Component gramatura: F8 real substrate, then the SOD component substrate, then the item fallback. */
export function componentGramatura(c: { substratoReal?: string; substratoNome?: string }, itemGramatura?: string | number | null): number | undefined {
  const parse = (value?: string | number | null) => {
    if (typeof value === "number") return value > 0 ? value : undefined;
    const match = value?.replace(",", ".").match(/(\d+(?:\.\d+)?)\s*g\b/i) ?? value?.trim().match(/^(\d+(?:\.\d+)?)$/);
    const n = Number(match?.[1]);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  return parse(c.substratoReal) ?? parse(c.substratoNome) ?? parse(itemGramatura);
}

/** Saved F8 values are authoritative; SOD is the fallback, never a second charge. */
export function budgetComponentDefaults(req: PackagingRequest, item: RequestItem) {
  const engineering = getEngineeringComponents(item.engineering);
  const product = req.f8?.produtos?.find(p => p.itemId === item.itemId);
  const names = product?.comps?.length ? product.comps : engineering.length ? engineering.map(c => c.nome) : ["Principal"];
  return names.map((nome, i) => {
    const raw = engineering.find(c => c.nome === nome) ?? engineering[i];
    const form = req.f8?.forms?.[`${item.itemId}::${nome}`] ?? (i === 0 ? req.f8?.forms?.[nome] : undefined);
    const hasFaca = i === 0 || Boolean(form?.codigoFaca || raw?.codigoFaca);
    const facaExistente = (form?.faca_existente ?? raw?.faca_existente) === true;
    const acabamentos: string[] = Array.isArray(form?.acabamentos) ? form.acabamentos : i === 0 ? item.finishings : [];
    const colorCount = (side: Record<string, any> | undefined) => {
      if (!side) return 0;
      const cmyk = side.cmyk ? Object.values(side.cmyk).filter(Boolean).length : 0;
      return (side.cromia ? (cmyk || 4) : 0)
        + (side.pantoneAtivo && Array.isArray(side.pantoneList) ? side.pantoneList.filter((s: string) => s.trim()).length : 0)
        + (side.tintaEspecialAtiva ? 1 : 0);
    };
    const cores = form?.frente || form?.verso
      ? `${colorCount(form.frente)}x${/verso/i.test(form.ladosImpressao ?? "") ? colorCount(form.verso) : 0}`
      : i === 0 ? item.cores || "4x0" : "0x0";
    return {
      id: raw?.id || `comp-${i}`, nome, substrateId: raw?.substrateId,
      substratoReal: typeof form?.substratoReal === "string" ? form.substratoReal : undefined,
      substratoNome: raw ? substratoNomeOf(raw) : undefined,
      aproveitamento: form?.aproveitamento || raw?.aproveitamento || (i === 0 ? item.aproveitamento : undefined),
      facaExistente, hasFaca, cores,
      processes: detectBudgetProcesses(acabamentos, MODELS.find(m => m.id === item.modelId)?.category ?? "", hasFaca),
      boppTipo: detectBoppType(acabamentos),
      tintaTipo: detectInkType(form),
      clicheMaterial: "zinco" as BudgetClicheMaterial,
      fitaHotTipo: detectHotFoilType(acabamentos, form),
    };
  });
}
