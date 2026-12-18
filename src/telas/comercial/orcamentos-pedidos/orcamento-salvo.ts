/**
 * Orçamento salvo (defeito do S1 corrigido): no S1 a simulação da tela de
 * orçamento não era gravada — ao reabrir, quantidades, taxas, parâmetros e
 * componentes voltavam ao padrão. Aqui a simulação inteira vira `entradas`
 * (versionadas) e o resultado por tiragem vira `resultados`, na tabela
 * `orcamentos` (um registro por item da S.O.D.).
 *
 * Funções puras: usadas pela tela e pelas funções de servidor, com testes.
 */
import {
  ACCESSORY_CATALOG,
  BOPP_TYPE_LABELS,
  CLICHE_MATERIAL_LABELS,
  DEFAULT_BUDGET_PARAMETERS,
  HOT_FOIL_LABELS,
  INK_TYPE_LABELS,
  PROCESS_LABELS,
  type BudgetAccessorySelection,
  type BudgetBoppType,
  type BudgetClicheMaterial,
  type BudgetHotFoilType,
  type BudgetInkType,
  type BudgetParameters,
  type BudgetProcesses,
  type ProcessKey,
} from "@/lib/s1/budget-parameters";
import { DEFAULT_MARKUP_RATES, type MarkupRates } from "@/lib/s1/markup-divisor";
import type { CalcResult } from "@/lib/s1/orcamento-calc";

export const VERSAO_ORCAMENTO = 1;

/** Componente técnico editável na tela (mesmos campos do S1: ComponentOverride). */
export interface ComponenteOrcamento {
  id: string;
  nome: string;
  substrateId: string;
  poses: number;
  /** Texto "4x4". */
  cores: string;
  hasFaca: boolean;
  hasAcabamentoSuperficie: boolean;
  facaExistente: boolean;
  processes: BudgetProcesses;
  tintaTipo: BudgetInkType;
  boppTipo: BudgetBoppType;
  clicheMaterial: BudgetClicheMaterial;
  fitaHotTipo: BudgetHotFoilType;
  gramatura?: number;
  folhaLarguraMm?: number;
  folhaAlturaMm?: number;
  aproveitamentoRaw?: string;
}

export type TaxasTexto = Record<keyof MarkupRates, string>;

export interface EntradasOrcamento {
  versao: typeof VERSAO_ORCAMENTO;
  /** Texto do campo "Quantidades (separe com /)". */
  quantidades: string;
  componentes: ComponenteOrcamento[];
  novoProduto: boolean;
  custoFacaNova: number;
  /** Texto dos percentuais do markup, como digitados ("18", "1,65"). */
  taxas: TaxasTexto;
  /** Texto do "Forçar Índice Manual"; vazio = automático. */
  indiceManual: string;
  parametros: BudgetParameters;
  caixasEmbarque: boolean;
  montagemManual: boolean;
  acessorios: BudgetAccessorySelection;
}

export interface ResultadoSalvo {
  quantidade: number;
  custoIndustrial: number;
  precoVendaTotal: number;
  precoUnitario: number;
  prazoMaximoInsumos: number;
}

export function taxasPadrao(): TaxasTexto {
  return Object.fromEntries(
    Object.entries(DEFAULT_MARKUP_RATES).map(([k, v]) => [k, String(v).replace(".", ",")]),
  ) as TaxasTexto;
}

const ehObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const numeroValido = (v: unknown, min = 0) => typeof v === "number" && Number.isFinite(v) && v >= min;
const umDe = <T extends string>(v: unknown, opcoes: Record<T, unknown>): v is T =>
  typeof v === "string" && Object.hasOwn(opcoes, v);

const LIMITE_COMPONENTES = 40;
const LIMITE_TEXTO = 2000;

function erroComponente(c: unknown, i: number): string | null {
  const n = `Componente ${i + 1}`;
  if (!ehObjeto(c)) return `${n}: formato inválido.`;
  if (typeof c.id !== "string" || !c.id) return `${n}: sem identificador.`;
  if (typeof c.nome !== "string" || c.nome.length > 200) return `${n}: nome inválido.`;
  if (typeof c.substrateId !== "string") return `${n}: substrato inválido.`;
  if (!numeroValido(c.poses, 1)) return `${n}: informe as poses (1 ou mais).`;
  if (typeof c.cores !== "string" || c.cores.length > 20) return `${n}: cores inválidas.`;
  for (const k of ["hasFaca", "hasAcabamentoSuperficie", "facaExistente"] as const)
    if (typeof c[k] !== "boolean") return `${n}: ${k} inválido.`;
  if (!ehObjeto(c.processes)) return `${n}: processos inválidos.`;
  for (const k of Object.keys(PROCESS_LABELS))
    if (typeof c.processes[k] !== "boolean") return `${n}: processo ${k} inválido.`;
  if (!umDe(c.tintaTipo, INK_TYPE_LABELS)) return `${n}: tipo de tinta inválido.`;
  if (!umDe(c.boppTipo, BOPP_TYPE_LABELS)) return `${n}: tipo de BOPP inválido.`;
  if (!umDe(c.clicheMaterial, CLICHE_MATERIAL_LABELS)) return `${n}: material do clichê inválido.`;
  if (!umDe(c.fitaHotTipo, HOT_FOIL_LABELS)) return `${n}: fita de hotstamping inválida.`;
  for (const k of ["gramatura", "folhaLarguraMm", "folhaAlturaMm"] as const)
    if (c[k] !== undefined && c[k] !== null && !numeroValido(c[k])) return `${n}: ${k} inválido.`;
  return null;
}

/** Confere o formato das entradas antes de gravar. Devolve a mensagem do erro ou null. */
export function validarEntradas(e: unknown): string | null {
  if (!ehObjeto(e)) return "Orçamento inválido.";
  if (e.versao !== VERSAO_ORCAMENTO) return "Versão do orçamento não reconhecida.";
  if (typeof e.quantidades !== "string" || e.quantidades.length > LIMITE_TEXTO)
    return "Quantidades inválidas.";
  if (!Array.isArray(e.componentes) || e.componentes.length === 0)
    return "O orçamento precisa de ao menos um componente.";
  if (e.componentes.length > LIMITE_COMPONENTES) return "Componentes demais no orçamento.";
  for (let i = 0; i < e.componentes.length; i++) {
    const erro = erroComponente(e.componentes[i], i);
    if (erro) return erro;
  }
  if (typeof e.novoProduto !== "boolean") return "Campo Novo Produto inválido.";
  if (!numeroValido(e.custoFacaNova)) return "Custo da faca nova inválido.";
  if (!ehObjeto(e.taxas)) return "Taxas do markup inválidas.";
  for (const k of Object.keys(DEFAULT_MARKUP_RATES))
    if (typeof e.taxas[k] !== "string" || (e.taxas[k] as string).length > 20)
      return `Taxa ${k} inválida.`;
  if (typeof e.indiceManual !== "string" || e.indiceManual.length > 20)
    return "Índice manual inválido.";
  if (!ehObjeto(e.parametros)) return "Parâmetros técnicos inválidos.";
  for (const k of Object.keys(DEFAULT_BUDGET_PARAMETERS))
    if (!numeroValido(e.parametros[k])) return `Parâmetro ${k} inválido.`;
  if (typeof e.caixasEmbarque !== "boolean" || typeof e.montagemManual !== "boolean")
    return "Opções de embalagem inválidas.";
  if (!ehObjeto(e.acessorios)) return "Acessórios inválidos.";
  const ids = new Set<string>(ACCESSORY_CATALOG.map((a) => a.id));
  for (const [id, sel] of Object.entries(e.acessorios)) {
    if (!ids.has(id)) return `Acessório desconhecido: ${id}.`;
    if (!ehObjeto(sel) || typeof sel.ativo !== "boolean" || !numeroValido(sel.consumo))
      return `Acessório ${id} inválido.`;
  }
  return null;
}

/** Confere os resultados (lista por tiragem) antes de gravar. */
export function validarResultados(r: unknown): string | null {
  if (!Array.isArray(r)) return "Resultados inválidos.";
  if (r.length > 50) return "Tiragens demais no orçamento.";
  for (const x of r) {
    if (!ehObjeto(x)) return "Resultado inválido.";
    for (const k of [
      "quantidade",
      "custoIndustrial",
      "precoVendaTotal",
      "precoUnitario",
      "prazoMaximoInsumos",
    ])
      if (!numeroValido(x[k])) return `Resultado com ${k} inválido.`;
  }
  return null;
}

/** Resumo de cada tiragem calculada, para gravar e listar. */
export function resumirResultados(results: CalcResult[]): ResultadoSalvo[] {
  return results.map((r) => ({
    quantidade: r.quantidade,
    custoIndustrial: arred(r.custoIndustrial, 2),
    precoVendaTotal: arred(r.precoVendaTotal, 2),
    precoUnitario: arred(r.precoUnitario, 4),
    prazoMaximoInsumos: r.prazoMaximoInsumos,
  }));
}

function arred(n: number, casas: number) {
  const f = 10 ** casas;
  return Math.round(n * f) / f;
}

/**
 * Junta o que foi salvo com os padrões atuais: parâmetros novos (criados depois
 * do salvamento) recebem o valor padrão; os salvos prevalecem. Entradas
 * inválidas são descartadas e a tela abre com os padrões da ficha técnica.
 */
export function restaurarEntradas(
  salvo: unknown,
  padrao: EntradasOrcamento,
): { entradas: EntradasOrcamento; restaurado: boolean } {
  if (!ehObjeto(salvo) || salvo.versao !== VERSAO_ORCAMENTO) return { entradas: padrao, restaurado: false };
  const mesclado = {
    ...padrao,
    ...salvo,
    taxas: { ...padrao.taxas, ...(ehObjeto(salvo.taxas) ? salvo.taxas : {}) },
    parametros: { ...padrao.parametros, ...(ehObjeto(salvo.parametros) ? salvo.parametros : {}) },
  };
  if (validarEntradas(mesclado)) return { entradas: padrao, restaurado: false };
  return { entradas: mesclado as EntradasOrcamento, restaurado: true };
}

/** Colunas de resumo da tabela `orcamentos` (primeira tiragem). */
export function colunasResumo(resultados: ResultadoSalvo[]) {
  const primeiro = resultados[0];
  return {
    quantidades: resultados.map((r) => Math.round(r.quantidade)),
    preco_unitario: primeiro?.precoUnitario ?? null,
    preco_total: primeiro?.precoVendaTotal ?? null,
    custo_industrial: primeiro?.custoIndustrial ?? null,
  };
}
