import type { BudgetProcesses } from "./budget-parameters";
import type { Equipamento } from "./equipamentos";

export type EquipmentStageKey =
  | "impressao"
  | "laminacao"
  | "verniz"
  | "silk"
  | "corte"
  | "relevo"
  | "hot"
  | "colagem"
  | "fresa"
  | "capaDura"
  | "formacaoCaixa"
  | "acoplamento";

export interface EquipmentDimensions {
  comprimentoMm?: number;
  larguraMm?: number;
  alturaMm?: number;
}

export interface EquipmentDemand {
  itemId: string;
  componentId: string;
  componenteNome: string;
  etapa: EquipmentStageKey;
  etapaLabel: string;
  setor: string;
  formato: EquipmentDimensions;
  unidadeBase: "folhas" | "pecas";
}

export interface EquipmentAllocation extends EquipmentDemand {
  equipamentoId: string;
  equipamentoNome: string;
  produtividadeHora: number | null;
  tempoAcertoMin: number;
  custoHora: number;
  aplicarCustoHora: boolean;
}

export interface EquipmentDimensionCheck {
  status: "compatible" | "incompatible" | "missing" | "unbounded";
  rotated: boolean;
  message?: string;
}

export function equipmentAllocationKey(itemId: string, componentId: string, etapa: EquipmentStageKey): string {
  return `${itemId}::${componentId}::${etapa}`;
}

function positive(value?: number): number | undefined {
  return Number.isFinite(value) && Number(value) > 0 ? Number(value) : undefined;
}

function inRange(value: number | undefined, min: number | null, max: number | null): boolean | null {
  if (min == null && max == null) return true;
  if (value == null) return null;
  return (min == null || value >= min) && (max == null || value <= max);
}

function hasAnyLimit(equipment: Equipamento): boolean {
  return [
    equipment.comp_min_mm, equipment.comp_max_mm,
    equipment.larg_min_mm, equipment.larg_max_mm,
    equipment.alt_min_mm, equipment.alt_max_mm,
  ].some(value => value != null);
}

/** Valida a folha nas duas orientações; a altura da peça não é rotacionada. */
export function checkEquipmentDimensions(equipment: Equipamento, dimensions: EquipmentDimensions): EquipmentDimensionCheck {
  if (!hasAnyLimit(equipment)) return { status: "unbounded", rotated: false };

  const comprimento = positive(dimensions.comprimentoMm);
  const largura = positive(dimensions.larguraMm);
  const altura = positive(dimensions.alturaMm);
  const needsHeight = equipment.alt_min_mm != null || equipment.alt_max_mm != null;
  if (comprimento == null || largura == null || (needsHeight && altura == null)) {
    return { status: "missing", rotated: false, message: "Informe o formato completo para validar os limites da máquina." };
  }

  const orientations = [
    { rotated: false, comp: comprimento, larg: largura },
    { rotated: true, comp: largura, larg: comprimento },
  ];
  for (const orientation of orientations) {
    const comp = inRange(orientation.comp, equipment.comp_min_mm, equipment.comp_max_mm);
    const larg = inRange(orientation.larg, equipment.larg_min_mm, equipment.larg_max_mm);
    const alt = inRange(altura, equipment.alt_min_mm, equipment.alt_max_mm);
    if (comp === true && larg === true && alt === true) {
      return { status: "compatible", rotated: orientation.rotated };
    }
  }

  return {
    status: "incompatible",
    rotated: false,
    message: `Formato fora do limite da máquina (${equipment.nome} suporta Comp: ${equipment.comp_min_mm ?? "—"}–${equipment.comp_max_mm ?? "—"}mm | Larg: ${equipment.larg_min_mm ?? "—"}–${equipment.larg_max_mm ?? "—"}mm${needsHeight ? ` | Alt: ${equipment.alt_min_mm ?? "—"}–${equipment.alt_max_mm ?? "—"}mm` : ""}).`,
  };
}

function normalized(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function matchesStage(equipment: Equipamento, stage: EquipmentStageKey): boolean {
  const name = normalized(equipment.nome);
  if (stage === "capaDura") return equipment.setor === "Caixa Rígida" && name.includes("capa dura");
  if (stage === "formacaoCaixa") return equipment.setor === "Caixa Rígida" && (name.includes("pistao") || name.includes("automatica"));
  if (stage === "acoplamento") return equipment.setor === "Caixa Rígida" && name.includes("acoplamento");
  return equipment.setor === stageSector(stage);
}

export function stageSector(stage: EquipmentStageKey): string {
  const sectors: Record<EquipmentStageKey, string> = {
    impressao: "Impressão",
    laminacao: "Laminação",
    verniz: "Verniz",
    silk: "Silk",
    corte: "Corte e Vinco",
    relevo: "Hot-Stamping",
    hot: "Hot-Stamping",
    colagem: "Coladeira",
    fresa: "Fresa",
    capaDura: "Caixa Rígida",
    formacaoCaixa: "Caixa Rígida",
    acoplamento: "Caixa Rígida",
  };
  return sectors[stage];
}

export function eligibleEquipment(equipments: Equipamento[], demand: EquipmentDemand): Equipamento[] {
  return equipments
    .filter(equipment => equipment.ativo && matchesStage(equipment, demand.etapa))
    .sort((a, b) => (b.produtividade_hora ?? 0) - (a.produtividade_hora ?? 0) || a.nome.localeCompare(b.nome, "pt-BR"));
}

export function compatibleEquipment(equipments: Equipamento[], demand: EquipmentDemand): Equipamento[] {
  return eligibleEquipment(equipments, demand)
    .filter(equipment => checkEquipmentDimensions(equipment, demand.formato).status === "compatible" || checkEquipmentDimensions(equipment, demand.formato).status === "unbounded");
}

export function createEquipmentAllocation(
  demand: EquipmentDemand,
  equipment: Equipamento,
  previous?: Partial<EquipmentAllocation>,
): EquipmentAllocation {
  const sameEquipment = previous?.equipamentoId === equipment.id;
  return {
    ...demand,
    equipamentoId: equipment.id,
    equipamentoNome: equipment.nome,
    produtividadeHora: equipment.produtividade_hora,
    tempoAcertoMin: Math.max(0, equipment.tempo_acerto_min || 0),
    custoHora: sameEquipment ? Math.max(0, previous?.custoHora ?? 0) : Math.max(0, equipment.custo_hora || 0),
    aplicarCustoHora: Number(equipment.produtividade_hora) > 0 && (sameEquipment ? previous?.aplicarCustoHora === true : equipment.custo_hora > 0),
  };
}

export function estimateEquipmentHours(quantity: number, productivity: number | null, setupMinutes = 0): number | null {
  if (!(quantity > 0) || !(Number(productivity) > 0)) return null;
  return quantity / Number(productivity) + Math.max(0, setupMinutes || 0) / 60;
}

export function allocationHours(allocation: EquipmentAllocation | undefined, quantity: number): number | null {
  if (!allocation?.equipamentoId) return null;
  return estimateEquipmentHours(quantity, allocation.produtividadeHora, allocation.tempoAcertoMin);
}

export function allocationHourCost(allocation: EquipmentAllocation | undefined, quantity: number): number {
  if (!allocation?.aplicarCustoHora) return 0;
  return (allocationHours(allocation, quantity) ?? 0) * Math.max(0, allocation.custoHora || 0);
}

interface DemandComponent {
  id: string;
  nome: string;
  numCores: number;
  processes: BudgetProcesses;
  folhaLarguraMm?: number;
  folhaAlturaMm?: number;
}

export function buildEquipmentDemands(input: {
  itemId: string;
  components: DemandComponent[];
  isCaixaRigid: boolean;
  peca?: EquipmentDimensions;
}): EquipmentDemand[] {
  const demands: EquipmentDemand[] = [];
  for (const component of input.components) {
    const sheet: EquipmentDimensions = {
      comprimentoMm: positive(component.folhaLarguraMm),
      larguraMm: positive(component.folhaAlturaMm),
    };
    const base = {
      itemId: input.itemId,
      componentId: component.id,
      componenteNome: component.nome,
    };
    const add = (etapa: EquipmentStageKey, etapaLabel: string, active: boolean, unidadeBase: "folhas" | "pecas" = "folhas", formato = sheet) => {
      if (active) demands.push({ ...base, etapa, etapaLabel, setor: stageSector(etapa), formato, unidadeBase });
    };
    add("impressao", "Impressão", component.numCores > 0);
    add("laminacao", "Laminação BOPP", component.processes.bopp);
    add("verniz", "Verniz / UV Total", component.processes.vernizAgua || component.processes.uvTotal);
    add("silk", "Silk / UV Localizado", component.processes.uvLocal);
    add("corte", "Corte e Vinco", component.processes.corte);
    add("relevo", "Relevo", component.processes.relevo);
    add("hot", "Hot-Stamping", component.processes.hot);
    add("colagem", "Colagem", component.processes.colagem, "pecas");
    if (input.isCaixaRigid) {
      add("fresa", "Fresa do Cartão", true);
      add("capaDura", "Capa Dura", true);
      add("formacaoCaixa", "Formação da Caixa Rígida", true, "pecas", input.peca ?? sheet);
      add("acoplamento", "Acoplamento Base + Capa", true, "pecas", input.peca ?? sheet);
    }
  }
  return demands;
}

export function formatHours(hours: number | null): string {
  return hours == null ? "—" : `${hours.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} h`;
}

export function formatDemandDimensions(dimensions: EquipmentDimensions): string {
  const comp = dimensions.comprimentoMm ? Number(dimensions.comprimentoMm).toLocaleString("pt-BR") : "—";
  const larg = dimensions.larguraMm ? Number(dimensions.larguraMm).toLocaleString("pt-BR") : "—";
  const alt = dimensions.alturaMm ? ` × ${Number(dimensions.alturaMm).toLocaleString("pt-BR")}` : "";
  return `${comp} × ${larg}${alt} mm`;
}
