/** Porte de S1 src/lib/equipamentos.ts para o motor de orçamento (setor recomposto do cadastro v2). */
import { queryOptions } from "@tanstack/react-query";
import { lerTabela } from "@/lib/cadastros/dados";

export const EQUIPAMENTO_SETORES = [
  "Impressão",
  "Corte e Vinco",
  "Laminação",
  "Silk",
  "Verniz",
  "Hot-Stamping",
  "Guilhotina",
  "Fresa",
  "Coladeira",
  "Caixa Rígida",
] as const;

export interface Equipamento {
  id: string;
  setor: string;
  nome: string;
  fabricante: string | null;
  produtividade_hora: number | null;
  comp_min_mm: number | null;
  comp_max_mm: number | null;
  larg_min_mm: number | null;
  larg_max_mm: number | null;
  alt_min_mm: number | null;
  alt_max_mm: number | null;
  custo_hora: number;
  tempo_acerto_min: number;
  ativo: boolean;
  observacoes: string | null;
}

export type EquipamentoDraft = Partial<Omit<Equipamento, "id">> & { id?: string };

const NUMERIC_FIELDS = [
  "produtividade_hora",
  "comp_min_mm",
  "comp_max_mm",
  "larg_min_mm",
  "larg_max_mm",
  "alt_min_mm",
  "alt_max_mm",
  "custo_hora",
  "tempo_acerto_min",
] as const;

const LIMIT_PAIRS = [
  ["comp_min_mm", "comp_max_mm", "Comprimento"],
  ["larg_min_mm", "larg_max_mm", "Largura"],
  ["alt_min_mm", "alt_max_mm", "Altura"],
] as const;

export function validateEquipamento(draft: EquipamentoDraft): string | null {
  if (!draft.setor?.trim()) return "Selecione o setor.";
  if (!draft.nome?.trim()) return "Informe o nome do equipamento.";
  for (const field of NUMERIC_FIELDS) {
    const value = draft[field];
    if (value != null && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
      return "Os valores numéricos devem ser zero ou maiores.";
    }
  }
  for (const [minField, maxField, label] of LIMIT_PAIRS) {
    const min = draft[minField];
    const max = draft[maxField];
    if (min != null && max != null && Number(min) > Number(max)) {
      return `${label}: a medida mínima não pode ser maior que a máxima.`;
    }
  }
  return null;
}

function formatMeasure(value: number | null): string {
  return value == null
    ? "—"
    : value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

export function formatLimitesEquipamento(equipment: Pick<Equipamento,
  "comp_min_mm" | "comp_max_mm" | "larg_min_mm" | "larg_max_mm" | "alt_min_mm" | "alt_max_mm"
>): string {
  const parts = [
    equipment.comp_min_mm != null || equipment.comp_max_mm != null
      ? `Comp ${formatMeasure(equipment.comp_min_mm)}–${formatMeasure(equipment.comp_max_mm)}`
      : null,
    equipment.larg_min_mm != null || equipment.larg_max_mm != null
      ? `Larg ${formatMeasure(equipment.larg_min_mm)}–${formatMeasure(equipment.larg_max_mm)}`
      : null,
    equipment.alt_min_mm != null || equipment.alt_max_mm != null
      ? `Alt ${formatMeasure(equipment.alt_min_mm)}–${formatMeasure(equipment.alt_max_mm)}`
      : null,
  ].filter((part): part is string => part !== null);
  return parts.length ? `${parts.join(" × ")} mm` : "—";
}

/**
 * Adaptação ao cadastro v2: o setor é `setor_slug` (14 setores produtivos, D-010).
 * O motor de alocação do S1 usa os nomes de setor antigos; esta tabela os recompõe.
 * Verniz faz parte do Silk no cadastro novo: a máquina de verniz volta a ser "Verniz".
 */
const SETOR_S1: Record<string, string> = {
  "impressao-offset": "Impressão",
  "corte-vinco": "Corte e Vinco",
  laminacao: "Laminação",
  "impressao-silk": "Silk",
  hotstamping: "Hot-Stamping",
  "corte-refile": "Guilhotina",
  fresa: "Fresa",
  "colagem-automatica": "Coladeira",
  "montagem-caixa-rigida": "Caixa Rígida",
};

export function setorS1(e: { setor_slug: string; nome: string }): string {
  if (e.setor_slug === "impressao-silk" && /verniz/i.test(e.nome)) return "Verniz";
  return SETOR_S1[e.setor_slug] ?? e.setor_slug;
}

async function fetchEquipamentos(): Promise<Equipamento[]> {
  const linhas = await lerTabela<Omit<Equipamento, "setor"> & { setor_slug: string }>("equipamentos", {
    ordem: ["setor_slug", "nome"],
  });
  return linhas.map((e) => ({ ...e, setor: setorS1(e) }));
}

export const equipamentosQuery = () => queryOptions({
  queryKey: ["equipamentos", "todos"],
  queryFn: fetchEquipamentos,
  staleTime: 60_000,
});
