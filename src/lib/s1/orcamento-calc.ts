// =============================================================================
// FORMAPACK — Motor de cálculo de orçamento gráfico (multicomponente)
// =============================================================================
import type { RequestItem } from "./requests";
import { LAMINATION_IDS, VARNISH_OFFSET_IDS } from "./pricing";
import { financialBreakdown, type MarkupRates } from "./markup-divisor";
import {
  ACCESSORY_CATALOG,
  CLICHE_LEAD_DAYS,
  DEFAULT_BUDGET_PARAMETERS,
  INK_LEAD_DAYS,
  type BudgetAccessorySelection,
  type BudgetBoppType,
  type BudgetClicheMaterial,
  type BudgetHotFoilType,
  type BudgetInkType,
  type BudgetParameters,
  type BudgetProcesses,
} from "./budget-parameters";
import {
  allocationHourCost,
  allocationHours,
  type EquipmentAllocation,
  type EquipmentStageKey,
} from "./equipamento-alocacao";

// Constantes industriais (padrões)
export const CALC_CONSTANTS = {
  QUEBRA_PCT: 0.1,
  CUSTO_CHAPA: 70,
  CUSTO_TINTA_POR_KG: 56.58,
  SETUP_KBA: 150,
  SETUP_CORTE_VINCO: 80,
  CUSTO_ACABAMENTO_M2: 0.59,
  CUSTO_FACA_NOVA: 1750,
  MARKUP: 1.9,
};

// =============================================================================
// CATÁLOGO DE SUBSTRATOS (para dropdown e cálculo)
// =============================================================================
export interface SubstrateSpec {
  id: string;
  label: string;
  /** Ausente nas variações de fornecedor: vem da ficha técnica, nunca de um padrão da marca. */
  gramatura?: number; // g/m²
  valorKg: number; // Valor por kg ou por folha, conforme unidadeCobranca
  folhaLarguraMm?: number; // refile de compra (fração)
  folhaAlturaMm?: number;
  unidadeCobranca?: "kg" | "folha";
  prazoEntregaDias?: number;
  group: "Triplex" | "Duplex" | "Couché" | "Kraft" | "Paraná" | "Especial" | "PP" | "PET" | "EVA";
}

export const BUDGET_SUBSTRATES: SubstrateSpec[] = [
  // Triplex — 1/4 folha 565×385mm
  { id: "triplex-220", label: "Triplex 220g", gramatura: 220, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-225", label: "Triplex 225g", gramatura: 225, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-250", label: "Triplex 250g", gramatura: 250, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-275", label: "Triplex 275g", gramatura: 275, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-300", label: "Triplex 300g", gramatura: 300, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-310", label: "Triplex 310g", gramatura: 310, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-325", label: "Triplex 325g", gramatura: 325, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-350", label: "Triplex 350g", gramatura: 350, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  // Variações de fornecedor/preço: gramatura e formato vêm da SOD/F8 de cada componente.
  { id: "triplex-ningbo", label: "Triplex Ningbo", valorKg: 8.78, prazoEntregaDias: 3, group: "Triplex" },
  { id: "triplex-vitabianco", label: "Triplex Vitabianco", valorKg: 11, prazoEntregaDias: 3, group: "Triplex" },
  { id: "triplex-supera-white", label: "Triplex Supera White", valorKg: 11.14, prazoEntregaDias: 3, group: "Triplex" },
  // Duplex — 1/4 folha 565×385mm
  { id: "duplex-205", label: "Duplex 205g", gramatura: 205, valorKg: 8.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Duplex" },
  { id: "duplex-250", label: "Duplex 250g", gramatura: 250, valorKg: 8.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Duplex" },
  { id: "duplex-276", label: "Duplex 276g", gramatura: 276, valorKg: 8.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Duplex" },
  // Couché — 1/4 folha 560×380mm
  { id: "couche-120", label: "Couché 120g", gramatura: 120, valorKg: 11, folhaLarguraMm: 560, folhaAlturaMm: 380, group: "Couché" },
  { id: "couche-150", label: "Couché 150g", gramatura: 150, valorKg: 11, folhaLarguraMm: 560, folhaAlturaMm: 380, group: "Couché" },
  { id: "couche-170", label: "Couché 170g", gramatura: 170, valorKg: 11, folhaLarguraMm: 560, folhaAlturaMm: 380, group: "Couché" },
  { id: "couche-210", label: "Couché 210g", gramatura: 210, valorKg: 11, folhaLarguraMm: 560, folhaAlturaMm: 380, group: "Couché" },
  { id: "couche-250", label: "Couché 250g", gramatura: 250, valorKg: 8.2, folhaLarguraMm: 560, folhaAlturaMm: 380, group: "Couché" },
  { id: "couche-nevia-suzano-fosco", label: "Couchê Nevia / Suzano Fosco", valorKg: 9.2, prazoEntregaDias: 4, group: "Couché" },
  // Offset — 1/4 folha 565×385mm (família triplex p/ cálculo)
  { id: "offset-120", label: "Offset 120g", gramatura: 120, valorKg: 6.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "offset-150", label: "Offset 150g", gramatura: 150, valorKg: 7.0, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "offset-180", label: "Offset 180g", gramatura: 180, valorKg: 7.2, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "offset-240", label: "Offset 240g", gramatura: 240, valorKg: 7.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "offset-chambril", label: "Offset Chambril", valorKg: 10.14, prazoEntregaDias: 4, group: "Triplex" },
  // Offset + Papel Filtro (tags de cheirinho — composto 450g/m²)
  { id: "offset-150-filtro", label: "Offset 150g + Papel Filtro", gramatura: 450, valorKg: 14.0, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  // Triplex laminados metalizados (premium)
  { id: "triplex-300-prata", label: "Triplex 300g Laminado Prata", gramatura: 300, valorKg: 18.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-300-ouro", label: "Triplex 300g Laminado Ouro", gramatura: 300, valorKg: 18.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  // Kraft
  { id: "kraft-276", label: "Kraft 276g", gramatura: 276, valorKg: 7.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Kraft" },
  { id: "kraft-klaliner", label: "Kraft Klaliner", valorKg: 8.5, group: "Kraft" },
  { id: "kraft-eukaliner", label: "Kraft Eukaliner", valorKg: 8.15, group: "Kraft" },
  // Paraná — espessura nominal mapeada para gramatura equivalente (R$ 5,20/kg)
  { id: "parana-0-8mm", label: "Paraná 0.8mm", gramatura: 560, valorKg: 5.2, folhaLarguraMm: 800, folhaAlturaMm: 500, group: "Paraná" },
  { id: "parana-1-2mm", label: "Paraná 1.2mm", gramatura: 840, valorKg: 5.2, folhaLarguraMm: 800, folhaAlturaMm: 500, group: "Paraná" },
  { id: "parana-1-6mm", label: "Paraná 1.6mm", gramatura: 1120, valorKg: 4.74, folhaLarguraMm: 800, folhaAlturaMm: 1000, unidadeCobranca: "folha", prazoEntregaDias: 15, group: "Paraná" },
  { id: "parana-1-6mm-face-branca", label: "Paraná 1.6mm Face Branca", gramatura: 1120, valorKg: 5.23, folhaLarguraMm: 800, folhaAlturaMm: 1000, unidadeCobranca: "folha", prazoEntregaDias: 15, group: "Paraná" },
  { id: "parana-1-9mm", label: "Paraná 1.9mm", gramatura: 1330, valorKg: 5.2, folhaLarguraMm: 800, folhaAlturaMm: 500, group: "Paraná" },
  { id: "parana-2-0mm", label: "Paraná 2.0mm", gramatura: 1400, valorKg: 5.2, folhaLarguraMm: 800, folhaAlturaMm: 500, group: "Paraná" },
  { id: "parana-3-0mm", label: "Paraná 3.0", gramatura: 2100, valorKg: 5.2, folhaLarguraMm: 800, folhaAlturaMm: 500, group: "Paraná" },
  // O id legado é preservado; a gramatura deixou de ser fixada pela marca Klafold.
  { id: "klafold-276", label: "Klafold", valorKg: 8.65, group: "Triplex" },
  { id: "microondulado", label: "Microondulado", gramatura: 480, valorKg: 6.4, folhaLarguraMm: 800, folhaAlturaMm: 500, group: "Especial" },
  // Papel especial
  { id: "papel-especial-300", label: "Papel Especial 300g", gramatura: 300, valorKg: 18, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Especial" },
  // EVA — espuma (densidade aprox. 0,1 g/cm³); preço estimado
  { id: "eva-10mm", label: "EVA 10mm", gramatura: 1000, valorKg: 30, folhaLarguraMm: 1000, folhaAlturaMm: 1000, group: "EVA" },
  { id: "eva-15mm", label: "EVA 15mm", gramatura: 1500, valorKg: 30, folhaLarguraMm: 1000, folhaAlturaMm: 1000, group: "EVA" },
  // PP (Polipropileno) — substrato plástico para tags/cartelas/embalagens especiais
  { id: "pp-polipropileno", label: "PP (Polipropileno)", gramatura: 400, valorKg: 22, folhaLarguraMm: 700, folhaAlturaMm: 500, group: "PP" },
  // PET — filmes rígidos (densidade 1,4 g/cm³)
  { id: "pet-018", label: "PET 0,18", gramatura: 252, valorKg: 24, folhaLarguraMm: 700, folhaAlturaMm: 500, group: "PET" },
  { id: "pet-025", label: "PET 0,25", gramatura: 350, valorKg: 24, folhaLarguraMm: 700, folhaAlturaMm: 500, group: "PET" },
  { id: "pet-030", label: "PET 0,30", gramatura: 420, valorKg: 24, folhaLarguraMm: 700, folhaAlturaMm: 500, group: "PET" },
];

const DEFAULT_SUBSTRATE: SubstrateSpec = { id: "triplex-300", label: "Triplex 300g", gramatura: 300, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" };

export function findSubstrateForMaterial(materialId: string): SubstrateSpec {
  const exact = BUDGET_SUBSTRATES.find((s) => s.id === materialId);
  if (exact) return exact;
  const materialName = materialId.startsWith("db:") ? materialId.slice(3) : materialId;
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const byLabel = BUDGET_SUBSTRATES.find((s) => normalize(s.label) === normalize(materialName));
  if (byLabel) return byLabel;
  // SODs antigas podem ter gravado o nome com a gramatura então vigente.
  if (normalize(materialName) === "klafold 276g") {
    return BUDGET_SUBSTRATES.find((s) => s.id === "klafold-276") ?? DEFAULT_SUBSTRATE;
  }
  const base = materialId.replace(/-(sacola|outros|rigida|cartucho)$/g, "");
  const byBase = BUDGET_SUBSTRATES.find((s) => s.id === base);
  if (byBase) return byBase;
  if (/^pet\b|pet-/i.test(materialId))
    return (BUDGET_SUBSTRATES.find((s) => s.group === "PET") ?? DEFAULT_SUBSTRATE);
  if (/^pp\b|polipropileno/i.test(materialId))
    return (BUDGET_SUBSTRATES.find((s) => s.group === "PP") ?? DEFAULT_SUBSTRATE);
  if (/especial/i.test(materialId))
    return (BUDGET_SUBSTRATES.find((s) => s.group === "Especial") ?? DEFAULT_SUBSTRATE);
  if (/kraft/i.test(materialId))
    return (BUDGET_SUBSTRATES.find((s) => s.group === "Kraft") ?? DEFAULT_SUBSTRATE);
  if (/couche|couché/i.test(materialId))
    return (BUDGET_SUBSTRATES.find((s) => s.id === "couche-150") ?? DEFAULT_SUBSTRATE);
  if (/duplex/i.test(materialId))
    return (BUDGET_SUBSTRATES.find((s) => s.id === "duplex-250") ?? DEFAULT_SUBSTRATE);
  if (/parana|paraná/i.test(materialId))
    return (BUDGET_SUBSTRATES.find((s) => s.id === "parana-1-6mm") ?? DEFAULT_SUBSTRATE);
  return DEFAULT_SUBSTRATE;
}

// =============================================================================
// PARSERS
// =============================================================================
export function parseQuantities(input: string): number[] {
  if (!input) return [];
  return input
    .split("/")
    .map((s) => Number(s.replace(/\D/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0);
}

export function parsePoses(aproveitamento?: string): number {
  if (!aproveitamento || typeof aproveitamento !== "string") return 1;
  // Procura o primeiro grupo de dígitos ANTES de "de" ou "em" (poses propriamente)
  // Ex.: "4 poses 1/4 de 565x385" → 4
  //      "1/2 de 660x960mm"      → 1 (denominador é fração, não poses)
  // Quando só houver "1/2 de WxH", retorna 1 (componente único cortado pela metade).
  const posesMatch = aproveitamento.match(/(\d+)\s*(?:poses?|bocas?|p\b|un\b)/i);
  if (posesMatch) return Math.max(1, parseInt(posesMatch[1], 10));
  // Sem palavra-chave: pega o primeiro número, ignorando frações "1/N de ..."
  const noFrac = aproveitamento.replace(/\b1\s*\/\s*\d+\s*de\s*\d+\s*x\s*\d+\s*mm?/gi, "");
  const m = noFrac.match(/\d+/);
  return m ? Math.max(1, parseInt(m[0], 10)) : 1;
}

/**
 * Extrai o formato de refile real a partir da string de aproveitamento.
 * - "1/2 de 660x960mm" → { larguraMm: 660, alturaMm: 480 }
 * - "1/4 de 760x1100mm" → { larguraMm: 380, alturaMm: 550 }
 * - "565x385mm" → { larguraMm: 565, alturaMm: 385 }
 * Cada componente é avaliado isoladamente, sem herdar do principal.
 */
export function parseAproveitamentoFormat(
  aproveitamento?: string,
): { larguraMm: number; alturaMm: number } | null {
  if (!aproveitamento || typeof aproveitamento !== "string") return null;
  // 1) Motor de Extração Dinâmica via Regex.
  //    Captura a fração "1/N" e as dimensões "WxH" em qualquer posição da string.
  //    Regras de divisão gráfica explícitas:
  //      1/2 → divide o lado MAIOR por 2
  //      1/3 → divide o lado MAIOR por 3
  //      1/4 → divide AMBOS por 2
  //      1/8 → divide o MAIOR por 4 e o MENOR por 2
  //      Demais: cai numa distribuição log2 (compat).
  const fracMatch = aproveitamento.match(/1\s*\/\s*(\d+)/);
  const dimMatch = aproveitamento.match(/(\d{2,4})\s*x\s*(\d{2,4})/i);
  if (fracMatch && dimMatch) {
    const n = parseInt(fracMatch[1], 10);
    const W = parseInt(dimMatch[1], 10);
    const H = parseInt(dimMatch[2], 10);
    if (n >= 1 && W > 0 && H > 0) {
      const long = Math.max(W, H);
      const short = Math.min(W, H);
      let newLong = long;
      let newShort = short;
      if (n === 1) {
        newLong = long;
        newShort = short;
      } else if (n === 2) {
        newLong = Math.round(long / 2);
      } else if (n === 3) {
        newLong = Math.round(long / 3);
      } else if (n === 4) {
        newLong = Math.round(long / 2);
        newShort = Math.round(short / 2);
      } else if (n === 8) {
        newLong = Math.round(long / 4);
        newShort = Math.round(short / 2);
      } else {
        const k = Math.max(0, Math.round(Math.log2(n)));
        const a = Math.ceil(k / 2);
        const b = Math.floor(k / 2);
        newLong = Math.round(long / Math.pow(2, a));
        newShort = Math.round(short / Math.pow(2, b));
      }
      return { larguraMm: newLong, alturaMm: newShort };
    }
  }
  // 2) Padrão simples "WxH"
  const direct = aproveitamento.match(/(\d{2,4})\s*x\s*(\d{2,4})/i);
  if (direct) {
    const W = parseInt(direct[1], 10);
    const H = parseInt(direct[2], 10);
    if (W > 0 && H > 0) return { larguraMm: W, alturaMm: H };
  }
  return null;
}

/** Lê uma gramatura explícita sem confundir espessuras como "1,6 mm" com g/m². */
export function parseGramatura(value?: string | number | null): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : undefined;
  if (!value) return undefined;
  const text = value.trim().replace(",", ".");
  const match = text.match(/(\d+(?:\.\d+)?)\s*g(?:\s*\/\s*m[²2]|ramatura)?\b/i);
  const numeric = /^\d+(?:\.\d+)?$/.test(text) ? text : undefined;
  const parsed = Number(match?.[1] ?? numeric);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export interface SubstrateTechnicalInput {
  gramatura?: string | number | null;
  aproveitamento?: string;
  folhaLarguraMm?: number;
  folhaAlturaMm?: number;
}

/**
 * Combina o preço da variação escolhida com as especificações técnicas do componente.
 * Paraná 1,6 mm por folha mantém sempre seu formato fixo de compra de 800×1000 mm.
 */
export function resolveSubstrateSpec(
  materialId: string,
  technical: SubstrateTechnicalInput = {},
  baseMaterialId?: string,
): SubstrateSpec {
  const selected = findSubstrateForMaterial(materialId);
  if (selected.unidadeCobranca === "folha") return selected;

  const base = baseMaterialId && baseMaterialId !== materialId
    ? findSubstrateForMaterial(baseMaterialId)
    : undefined;
  const format = parseAproveitamentoFormat(technical.aproveitamento);
  const positive = (value?: number) => Number.isFinite(value) && Number(value) > 0 ? Number(value) : undefined;

  return {
    ...selected,
    gramatura: parseGramatura(technical.gramatura) ?? selected.gramatura ?? base?.gramatura,
    folhaLarguraMm: positive(technical.folhaLarguraMm) ?? format?.larguraMm ?? selected.folhaLarguraMm ?? base?.folhaLarguraMm,
    folhaAlturaMm: positive(technical.folhaAlturaMm) ?? format?.alturaMm ?? selected.folhaAlturaMm ?? base?.folhaAlturaMm,
  };
}

export function parseCores(cores?: string): number {
  if (!cores) return 0;
  const nums = cores.match(/\d+/g);
  if (!nums) return 0;
  return nums.slice(0, 2).reduce((s, n) => s + parseInt(n, 10), 0);
}

export function hasAcabamentoSuperficie(item: RequestItem): boolean {
  return item.finishings.some(
    (id) => LAMINATION_IDS.includes(id) || VARNISH_OFFSET_IDS.includes(id),
  );
}

// =============================================================================
// MOTOR MULTICOMPONENTE
// =============================================================================
export interface ComponentCalcInput {
  id: string;
  nome: string;
  substrate: SubstrateSpec;
  poses: number;
  numCores: number;
  hasFaca: boolean;
  hasAcabamentoSuperficie: boolean;
  facaExistente?: boolean;
  processes?: BudgetProcesses;
  tintaTipo?: BudgetInkType;
  boppTipo?: BudgetBoppType;
  clicheMaterial?: BudgetClicheMaterial;
  fitaHotTipo?: BudgetHotFoilType;
  /** Alocações deste componente; ausência preserva integralmente as fórmulas legadas. */
  equipmentAllocations?: EquipmentAllocation[];
}

export interface ComponentCalcResult extends ComponentCalcInput {
  folhasBrutas: number;
  folhasComQuebra: number;
  areaFolhaM2: number;
  pesoTotalKg: number;
  custoPapel: number;
  custoChapas: number;
  custoTinta: number;
  custoSetupKba: number;
  custoImpressao: number;
  custoHoraMaquina: number;
  custosProcessos: Record<keyof BudgetProcesses, number>;
  custoSetupCorte: number;
  custoAcabamento: number;
  custoEquipamentosCaixaRigid: number;
  horasEquipamentos: Partial<Record<EquipmentStageKey, number>>;
  prazoEntregaDias: number;
}

export interface CalcInputMulti {
  quantidade: number;
  components: ComponentCalcInput[];
  novoProduto: boolean;
  custoFacaNova: number;
  rates: MarkupRates;
  parameters?: BudgetParameters;
  indiceManual?: number | null;
  caixasEmbarque?: boolean;
  montagemManual?: boolean;
  accessories?: BudgetAccessorySelection;
}

export interface CalcResult {
  quantidade: number;
  components: ComponentCalcResult[];
  blocoA: number;
  blocoB: number;
  blocoC: number;
  blocoD: number;
  custoFerramental: number;
  custoCaixas: number;
  custoMontagem: number;
  custoAcessorios: number;
  custosAcessorios: Record<string, number>;
  prazoMaximoInsumos: number;
  custoIndustrial: number;
  precoVendaTotal: number;
  precoUnitario: number;
  impostosEstimados: number;
  financeiro: ReturnType<typeof financialBreakdown>;
}

function inkRate(p: BudgetParameters, type: BudgetInkType): number {
  return { cmyk: p.tintaCmykKg, pantone: p.tintaPantoneKg, metalica: p.tintaMetalicaKg, serigrafia: p.tintaSerigrafiaKg }[type];
}
function boppRate(p: BudgetParameters, type: BudgetBoppType): number {
  return { generico: p.boppM2, fosco: p.boppFoscoM2, prata: p.boppPrataM2, pretoBrilho: p.boppPretoBrilhoM2 }[type];
}
function clicheCost(p: BudgetParameters, material: BudgetClicheMaterial): number {
  return { zinco: p.clicheZinco, latao: p.clicheLatao, aluminio: p.clicheAluminio }[material];
}
function hotFoilRate(p: BudgetParameters, type: BudgetHotFoilType): number {
  return { ouro: p.fitaHotOuroM2, ouroPet: p.fitaHotOuroPetM2, rose: p.fitaHotRoseM2, pink: p.fitaHotPinkM2 }[type];
}

export function calcOrcamentoMulti(input: CalcInputMulti): CalcResult {
  const C = CALC_CONSTANTS;
  const p = input.parameters ?? DEFAULT_BUDGET_PARAMETERS;
  const quantidade = Math.max(1, Number(input?.quantidade) || 1);
  const custoFacaNova = Math.max(0, Number(input?.custoFacaNova) || 0);

  // Trava de segurança: se não há components ou array inválido, retorna zero.
  const safeComponents = Array.isArray(input?.components) ? input.components : [];

  const components: ComponentCalcResult[] = safeComponents.map((raw, idx) => {
    // Fallback profundo: evita crash quando o usuário ainda está digitando.
    const fallbackSubstrate = DEFAULT_SUBSTRATE;
    const substrate: SubstrateSpec = raw?.substrate ?? fallbackSubstrate;
    const poses = Math.max(1, Number(raw?.poses) || 1);
    const numCores = Math.max(0, Number(raw?.numCores) || 0);
    const hasFaca = !!raw?.hasFaca;
    const hasAcabamentoSuperficie = !!raw?.hasAcabamentoSuperficie;
    const nome = (raw?.nome && String(raw.nome).trim()) || `Componente ${idx + 1}`;
    const id = raw?.id || `comp-${idx}`;
    const tintaTipo = raw.tintaTipo ?? "cmyk";
    const boppTipo = raw.boppTipo ?? "generico";
    const clicheMaterial = raw.clicheMaterial ?? "zinco";
    const fitaHotTipo = raw.fitaHotTipo ?? "ouro";

    const larguraM = (Number(substrate.folhaLarguraMm) || 0) / 1000;
    const alturaM = (Number(substrate.folhaAlturaMm) || 0) / 1000;
    const gramaturaKg = (Number(substrate.gramatura) || 0) / 1000;
    const valorKg = Number(substrate.valorKg) || 0;

    const folhasBrutas = Math.ceil(quantidade / poses);
    const folhasQuebra = Math.max(Math.ceil(folhasBrutas * C.QUEBRA_PCT), Number(p.quebraMinimaFolhas) || 0);
    const folhasComQuebra = folhasBrutas + folhasQuebra;
    const areaFolhaM2 = larguraM * alturaM;
    const pesoTotalKg = areaFolhaM2 * gramaturaKg * folhasComQuebra;
    const custoPapel = substrate.unidadeCobranca === "folha"
      ? folhasComQuebra * valorKg
      : pesoTotalKg * valorKg;

    const impressaoAtiva = numCores > 0;
    const areaTotalM2 = areaFolhaM2 * folhasComQuebra;
    const milheirosFolhas = folhasComQuebra / 1000;
    const milheirosPecas = quantidade / 1000;
    const allocationFor = (etapa: EquipmentStageKey) => raw.equipmentAllocations?.find(allocation => allocation.etapa === etapa && allocation.equipamentoId);
    const hoursFor = (etapa: EquipmentStageKey, base: number) => allocationHours(allocationFor(etapa), base);
    const hourCostFor = (etapa: EquipmentStageKey, base: number) => allocationHourCost(allocationFor(etapa), base);
    const canApplyHourCost = (etapa: EquipmentStageKey, base: number) => {
      const allocation = allocationFor(etapa);
      return allocation?.aplicarCustoHora === true && allocationHours(allocation, base) != null;
    };
    const additionalHourCost = (etapa: EquipmentStageKey, base: number) => canApplyHourCost(etapa, base) ? hourCostFor(etapa, base) : 0;
    const variableMachineCost = (etapa: EquipmentStageKey, base: number, legacyCost: number) => canApplyHourCost(etapa, base) ? hourCostFor(etapa, base) : legacyCost;
    const horasEquipamentos: Partial<Record<EquipmentStageKey, number>> = {};
    const registerHours = (etapa: EquipmentStageKey, base: number) => {
      const hours = hoursFor(etapa, base);
      if (hours != null) horasEquipamentos[etapa] = hours;
      return hours;
    };

    const horasImpressao = registerHours("impressao", folhasComQuebra);
    const impressaoAllocation = allocationFor("impressao");
    const custoChapas = impressaoAtiva ? numCores * p.chapa : 0;
    const custoTinta = impressaoAtiva ? areaTotalM2 * numCores * p.coberturaTinta / 100 * 0.005 * inkRate(p, tintaTipo) : 0;
    const custoSetupKba = impressaoAtiva ? numCores * p.acertoImpressao : 0;
    const custoHoraMaquina = impressaoAtiva
      ? horasImpressao != null
        ? horasImpressao * (impressaoAllocation?.aplicarCustoHora ? Math.max(0, impressaoAllocation.custoHora) : p.horaImpressora)
        : folhasComQuebra / p.velocidadeImpressora * p.horaImpressora
      : 0;
    const custoImpressao = custoChapas + custoTinta + custoSetupKba + custoHoraMaquina;
    const processes = raw.processes ?? { bopp: hasAcabamentoSuperficie, vernizAgua: false,
      uvTotal: false, uvLocal: false, corte: hasFaca, relevo: false, hot: false, colagem: false };
    registerHours("laminacao", folhasComQuebra);
    registerHours("verniz", folhasComQuebra);
    registerHours("silk", folhasComQuebra);
    registerHours("corte", folhasComQuebra);
    registerHours("relevo", folhasComQuebra);
    registerHours("hot", folhasComQuebra);
    registerHours("colagem", quantidade);
    const vernizMachineCost = additionalHourCost("verniz", folhasComQuebra);
    const custosProcessos = {
      bopp: processes.bopp ? Math.max(areaTotalM2 * boppRate(p, boppTipo), Number(p.minimoBopp) || 0) + additionalHourCost("laminacao", folhasComQuebra) : 0,
      vernizAgua: processes.vernizAgua ? areaTotalM2 * p.vernizAguaM2 + vernizMachineCost : 0,
      uvTotal: processes.uvTotal ? areaTotalM2 * p.uvTotalM2 + (processes.vernizAgua ? 0 : vernizMachineCost) : 0,
      uvLocal: processes.uvLocal ? p.telaUv + p.acertoUv + variableMachineCost("silk", folhasComQuebra, milheirosFolhas * p.uvMilheiro) : 0,
      corte: processes.corte ? p.acertoCorte + variableMachineCost("corte", folhasComQuebra, milheirosFolhas * p.corteMilheiro) : 0,
      relevo: processes.relevo ? clicheCost(p, clicheMaterial) + p.acertoRelevo + variableMachineCost("relevo", folhasComQuebra, milheirosFolhas * p.relevoMilheiro) : 0,
      hot: processes.hot ? clicheCost(p, clicheMaterial) + variableMachineCost("hot", folhasComQuebra, milheirosFolhas * p.hotMilheiro) + p.clicheLarguraCm / 100 * p.clicheAlturaCm / 100 * quantidade * hotFoilRate(p, fitaHotTipo) : 0,
      colagem: processes.colagem ? (Number(p.acertoColagem) || 0) + milheirosPecas * p.colagemCola + variableMachineCost("colagem", quantidade, milheirosPecas * p.colagemMo) : 0,
    };
    const custoEquipamentosCaixaRigid = (["fresa", "capaDura", "formacaoCaixa", "acoplamento"] as const)
      .reduce((sum, etapa) => {
        registerHours(etapa, etapa === "fresa" || etapa === "capaDura" ? folhasComQuebra : quantidade);
        return sum + additionalHourCost(etapa, etapa === "fresa" || etapa === "capaDura" ? folhasComQuebra : quantidade);
      }, 0);
    const custoSetupCorte = custosProcessos.corte;
    const custoAcabamento = Object.entries(custosProcessos).reduce((s, [key, value]) => s + (key === "corte" ? 0 : value), 0) + custoEquipamentosCaixaRigid;
    const prazoEntregaDias = Math.max(
      substrate.prazoEntregaDias ?? 0,
      impressaoAtiva ? INK_LEAD_DAYS[tintaTipo] : 0,
      processes.bopp ? 3 : 0,
      processes.relevo || processes.hot ? CLICHE_LEAD_DAYS[clicheMaterial] : 0,
    );

    return {
      id,
      nome,
      substrate,
      poses,
      numCores,
      hasFaca,
      hasAcabamentoSuperficie,
      folhasBrutas,
      folhasComQuebra,
      areaFolhaM2,
      pesoTotalKg,
      custoPapel,
      custoChapas,
      custoTinta,
      custoSetupKba,
      custoImpressao,
      custoHoraMaquina,
      custosProcessos,
      facaExistente: raw.facaExistente === true,
      processes,
      tintaTipo,
      boppTipo,
      clicheMaterial,
      fitaHotTipo,
      ...(raw.equipmentAllocations ? { equipmentAllocations: raw.equipmentAllocations } : {}),
      custoSetupCorte,
      custoAcabamento,
      custoEquipamentosCaixaRigid,
      horasEquipamentos,
      prazoEntregaDias,
    };
  });

  const blocoA = components.reduce((s, c) => s + (c.custoPapel || 0), 0);
  const blocoB = components.reduce((s, c) => s + (c.custoImpressao || 0), 0);
  const blocoC = components.reduce(
    (s, c) => s + (c.custoSetupCorte || 0) + (c.custoAcabamento || 0),
    0,
  );
  const custoFerramental = input.novoProduto ? components.filter(c => c.hasFaca && !c.facaExistente).length * custoFacaNova : 0;
  const custoCaixas = input.caixasEmbarque !== false ? Math.ceil(quantidade / p.unidadesCaixa) * p.caixaEmbarque : 0;
  const custoMontagem = input.montagemManual ? quantidade * p.montagemUnidade : 0;
  const custosAcessorios = Object.fromEntries(ACCESSORY_CATALOG.map((accessory) => {
    const selection = input.accessories?.[accessory.id];
    const consumo = Math.max(0, Number(selection?.consumo) || 0);
    const cost = selection?.ativo ? quantidade * consumo * accessory.valorUnitario : 0;
    return [accessory.id, cost];
  })) as Record<string, number>;
  const custoAcessorios = Object.values(custosAcessorios).reduce((sum, value) => sum + value, 0);
  const blocoD = custoFerramental + custoCaixas + custoMontagem + custoAcessorios;
  const prazoMaximoInsumos = Math.max(
    0,
    ...components.map(c => c.prazoEntregaDias),
    input.caixasEmbarque !== false ? 15 : 0,
    ...ACCESSORY_CATALOG.filter(a => input.accessories?.[a.id]?.ativo).map(a => a.prazoEntregaDias),
  );

  const custoIndustrial = blocoA + blocoB + blocoC + blocoD;
  const financeiro = financialBreakdown(custoIndustrial, input.rates, input.indiceManual);
  const precoVendaTotal = financeiro.precoFinal;
  const precoUnitario = precoVendaTotal / quantidade;
  const impostosEstimados = financeiro.icms + financeiro.pis + financeiro.cofins;

  return {
    quantidade,
    components,
    blocoA,
    blocoB,
    blocoC,
    blocoD,
    custoFerramental, custoCaixas, custoMontagem, custoAcessorios, custosAcessorios,
    prazoMaximoInsumos,
    custoIndustrial,
    precoVendaTotal,
    precoUnitario,
    impostosEstimados,
    financeiro,
  };
}

export function brl(n: number): string {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function brl0(n: number): string {
  return n.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}
