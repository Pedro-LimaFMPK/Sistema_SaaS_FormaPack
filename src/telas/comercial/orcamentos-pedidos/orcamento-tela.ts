/**
 * Regras da tela de orçamento (porte de S1 `/orcamento/$id`), separadas da
 * interface para poderem ser testadas: componentes padrão a partir da ficha,
 * itens elegíveis e o cálculo a partir das entradas (salvas ou da tela).
 */
import {
  DEFAULT_BUDGET_PARAMETERS,
  budgetComponentDefaults,
  componentGramatura,
} from "@/lib/s1/budget-parameters";
import type { EquipmentAllocation } from "@/lib/s1/equipamento-alocacao";
import { markupDivisor, parsePercent, type MarkupRates } from "@/lib/s1/markup-divisor";
import {
  CALC_CONSTANTS,
  calcOrcamentoMulti,
  findSubstrateForMaterial,
  parseCores,
  parsePoses,
  parseQuantities,
  resolveSubstrateSpec,
  type CalcResult,
  type ComponentCalcInput,
} from "@/lib/s1/orcamento-calc";
import {
  getEngineeringComponents,
  type PackagingRequest,
  type RequestItem,
} from "@/lib/s1/requests";
import {
  VERSAO_ORCAMENTO,
  taxasPadrao,
  type ComponenteOrcamento,
  type EntradasOrcamento,
} from "./orcamento-salvo";

export const CAMPOS_TAXA: { key: keyof MarkupRates; label: string }[] = [
  { key: "icms", label: "ICMS (%)" },
  { key: "pis", label: "PIS (%)" },
  { key: "cofins", label: "COFINS (%)" },
  { key: "despesas", label: "Comissão / desp. fixas (%)" },
  { key: "prazo", label: "% financeiro / prazo (ex.: 30d)" },
  { key: "lucro", label: "Lucro líquido (%)" },
];

/** Itens que já têm ficha técnica (S1: elegiveis). */
export function itensElegiveis(req: PackagingRequest | null | undefined): RequestItem[] {
  return (req?.items ?? []).filter(
    (x) => !!x && (x.engineering?.concluida || getEngineeringComponents(x.engineering).length > 0),
  );
}

/** Item aberto: o pedido na URL, senão o primeiro com ficha concluída, senão o primeiro. */
export function itemAberto(elegiveis: RequestItem[], itemId?: string) {
  return (
    elegiveis.find((x) => x.itemId === itemId) ??
    elegiveis.find((x) => x.engineering?.concluida) ??
    elegiveis[0]
  );
}

/** Componentes técnicos iniciais a partir da S.O.D./F8 (S1: efeito de inicialização). */
export function componentesPadrao(req: PackagingRequest, item: RequestItem): ComponenteOrcamento[] {
  const base = findSubstrateForMaterial(item.material);
  return budgetComponentDefaults(req, item).map((c) => {
    const substrateId = c.substrateId || base.id;
    const substrato = resolveSubstrateSpec(
      substrateId,
      { gramatura: componentGramatura(c, item.gramatura), aproveitamento: c.aproveitamento },
      item.material,
    );
    return {
      id: c.id,
      nome: c.nome,
      substrateId,
      poses: parsePoses(c.aproveitamento),
      cores: c.cores,
      hasFaca: c.hasFaca,
      facaExistente: c.facaExistente,
      processes: c.processes,
      tintaTipo: c.tintaTipo,
      boppTipo: c.boppTipo,
      clicheMaterial: c.clicheMaterial,
      fitaHotTipo: c.fitaHotTipo,
      hasAcabamentoSuperficie: c.processes.bopp || c.processes.vernizAgua,
      gramatura: substrato.gramatura,
      folhaLarguraMm: substrato.folhaLarguraMm,
      folhaAlturaMm: substrato.folhaAlturaMm,
      aproveitamentoRaw: c.aproveitamento,
    };
  });
}

/** Entradas padrão de um item (os valores iniciais do S1). */
export function entradasPadrao(req: PackagingRequest, item: RequestItem): EntradasOrcamento {
  return {
    versao: VERSAO_ORCAMENTO,
    quantidades: typeof item.quantity === "string" ? item.quantity : "",
    componentes: componentesPadrao(req, item),
    novoProduto: true,
    custoFacaNova: CALC_CONSTANTS.CUSTO_FACA_NOVA,
    taxas: taxasPadrao(),
    indiceManual: "",
    parametros: { ...DEFAULT_BUDGET_PARAMETERS },
    caixasEmbarque: true,
    montagemManual: false,
    acessorios: {},
  };
}

const ehFolha = (c: ComponenteOrcamento) =>
  findSubstrateForMaterial(c.substrateId).unidadeCobranca === "folha";

/** Componentes sem gramatura ou formato da folha (bloqueiam o cálculo). */
export function componentesIncompletos(componentes: ComponenteOrcamento[]) {
  return componentes.filter(
    (c) =>
      !ehFolha(c) &&
      !(Number(c.gramatura) > 0 && Number(c.folhaLarguraMm) > 0 && Number(c.folhaAlturaMm) > 0),
  );
}

export function lerTaxas(e: EntradasOrcamento): MarkupRates {
  return Object.fromEntries(
    CAMPOS_TAXA.map(({ key }) => [key, parsePercent(e.taxas[key] ?? "")]),
  ) as unknown as MarkupRates;
}

export function lerIndiceManual(e: EntradasOrcamento): number | null {
  return e.indiceManual.trim() === "" ? null : parsePercent(e.indiceManual);
}

export function parametrosValidos(p: EntradasOrcamento["parametros"]) {
  return (
    Object.values(p).every((v) => Number.isFinite(v) && v >= 0) &&
    p.velocidadeImpressora > 0 &&
    p.unidadesCaixa > 0 &&
    p.coberturaTinta <= 100
  );
}

export function entradasDosComponentes(
  componentes: ComponenteOrcamento[],
  alocacoes: EquipmentAllocation[],
  itemId: string,
): ComponentCalcInput[] {
  return componentes.map((o) => ({
    id: o.id,
    nome: o.nome,
    substrate: resolveSubstrateSpec(o.substrateId, {
      gramatura: o.gramatura,
      aproveitamento: o.aproveitamentoRaw,
      folhaLarguraMm: o.folhaLarguraMm,
      folhaAlturaMm: o.folhaAlturaMm,
    }),
    poses: Math.max(1, o.poses || 1),
    numCores: parseCores(o.cores),
    hasFaca: o.hasFaca,
    facaExistente: o.facaExistente,
    processes: o.processes,
    tintaTipo: o.tintaTipo,
    boppTipo: o.boppTipo,
    clicheMaterial: o.clicheMaterial,
    fitaHotTipo: o.fitaHotTipo,
    hasAcabamentoSuperficie: o.hasAcabamentoSuperficie,
    equipmentAllocations: alocacoes.filter((a) => a.itemId === itemId && a.componentId === o.id),
  }));
}

export interface Calculo {
  quantidades: number[];
  taxas: MarkupRates;
  indiceManual: number | null;
  markup: ReturnType<typeof markupDivisor>;
  parametrosOk: boolean;
  incompletos: ComponenteOrcamento[];
  componentesOk: boolean;
  entradasCalculo: ComponentCalcInput[];
  resultados: CalcResult[];
}

/**
 * Cálculo completo a partir das entradas (mesmas regras do S1). Com
 * `ignorarIncompletos`, componentes sem dados técnicos ficam de fora em vez de
 * suspender o cálculo (S1: computeItemResults para os demais itens).
 */
export function calcular(
  e: EntradasOrcamento,
  alocacoes: EquipmentAllocation[],
  itemId: string,
  opcoes: { ignorarIncompletos?: boolean; quantidadesReserva?: number[] } = {},
): Calculo {
  const taxas = lerTaxas(e);
  const indiceManual = lerIndiceManual(e);
  const markup = markupDivisor(taxas, indiceManual);
  const parametrosOk = parametrosValidos(e.parametros);
  const incompletos = componentesIncompletos(e.componentes);
  const usados = opcoes.ignorarIncompletos
    ? e.componentes.filter((c) => !incompletos.includes(c))
    : e.componentes;
  const componentesOk =
    usados.length > 0 && (opcoes.ignorarIncompletos || incompletos.length === 0);
  const entradasCalculo = entradasDosComponentes(usados, alocacoes, itemId);
  let quantidades = parseQuantities(e.quantidades);
  if (!quantidades.length && opcoes.quantidadesReserva) quantidades = opcoes.quantidadesReserva;
  const resultados =
    componentesOk && markup.valid && parametrosOk
      ? quantidades.map((quantidade) =>
          calcOrcamentoMulti({
            quantidade,
            components: entradasCalculo,
            novoProduto: e.novoProduto,
            custoFacaNova: e.custoFacaNova,
            rates: taxas,
            parameters: e.parametros,
            indiceManual,
            caixasEmbarque: e.caixasEmbarque,
            montagemManual: e.montagemManual,
            accessories: e.acessorios,
          }),
        )
      : [];
  return {
    quantidades,
    taxas,
    indiceManual,
    markup,
    parametrosOk,
    incompletos,
    componentesOk,
    entradasCalculo,
    resultados,
  };
}
