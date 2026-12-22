/**
 * Equipamentos — porte de S1 src/lib/equipamentos.ts.
 * Diferença do banco novo: o setor é `setor_slug` (14 setores produtivos, D-010)
 * no lugar do texto livre do S1. A validação é a mesma.
 */
export interface Equipamento {
  id: string;
  setor_slug: string;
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
  /** O que a produtividade conta (D-036). */
  unidade_produtividade?: UnidadeProducao;
  /** Impressoras offset: cores por passada (KBA 4, bicolor 2). */
  cores_por_passada?: number | null;
  perda_producao?: number | null;
  perda_producao_unidade?: UnidadePerda | null;
  perda_acerto?: number | null;
  perda_acerto_unidade?: UnidadePerda | null;
}

export type UnidadeProducao = "folhas" | "cartuchos";
export type UnidadePerda = "pct" | "folhas" | "cartuchos";
export const UNIDADES_PERDA: { id: UnidadePerda; rotulo: string }[] = [
  { id: "pct", rotulo: "%" },
  { id: "folhas", rotulo: "folhas" },
  { id: "cartuchos", rotulo: "cartuchos" },
];

/** "1,5%", "200 cartuchos" ou "-". */
export function formatPerda(valor: number | null | undefined, unidade?: UnidadePerda | null) {
  if (valor == null || !unidade) return "-";
  const v = Number(valor).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  return unidade === "pct" ? `${v}%` : `${v} ${unidade}`;
}

export type EquipamentoDraft = Partial<Omit<Equipamento, "id">> & { id?: string };

export const CAMPOS_NUMERICOS = [
  "produtividade_hora",
  "comp_min_mm",
  "comp_max_mm",
  "larg_min_mm",
  "larg_max_mm",
  "alt_min_mm",
  "alt_max_mm",
  "custo_hora",
  "tempo_acerto_min",
  "cores_por_passada",
  "perda_producao",
  "perda_acerto",
] as const;
export type CampoNumerico = (typeof CAMPOS_NUMERICOS)[number];

const PARES_LIMITE = [
  ["comp_min_mm", "comp_max_mm", "Comprimento"],
  ["larg_min_mm", "larg_max_mm", "Largura"],
  ["alt_min_mm", "alt_max_mm", "Altura"],
] as const;

export function validateEquipamento(draft: EquipamentoDraft): string | null {
  if (!draft.setor_slug?.trim()) return "Selecione o setor.";
  if (!draft.nome?.trim()) return "Informe o nome do equipamento.";
  for (const field of CAMPOS_NUMERICOS) {
    const value = draft[field];
    if (value != null && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
      return "Os valores numéricos devem ser zero ou maiores.";
    }
  }
  for (const [minField, maxField, label] of PARES_LIMITE) {
    const min = draft[minField];
    const max = draft[maxField];
    if (min != null && max != null && Number(min) > Number(max)) {
      return `${label}: a medida mínima não pode ser maior que a máxima.`;
    }
  }
  return null;
}

function formatMeasure(value: number | null): string {
  return value == null ? "—" : value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

export function formatLimitesEquipamento(
  equipment: Pick<
    Equipamento,
    "comp_min_mm" | "comp_max_mm" | "larg_min_mm" | "larg_max_mm" | "alt_min_mm" | "alt_max_mm"
  >,
): string {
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
