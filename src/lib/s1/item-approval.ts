export const APPROVAL_STATUSES = ["aprovado", "em_analise", "reprovado"] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const APPROVAL_LABELS: Record<ApprovalStatus, string> = {
  aprovado: "Aprovado p/ F8",
  em_analise: "Em Análise",
  reprovado: "Não Aprovado (Histórico)",
};

type Approvable = { statusAprovacao?: ApprovalStatus | null; liberadoF8?: boolean | null };

/** Itens antigos (sem o campo) contam como liberados. */
export function isLiberadoF8(item: Approvable): boolean {
  return item.liberadoF8 !== false;
}

export function approvalStatusOf(item: Approvable): ApprovalStatus {
  return item.statusAprovacao ?? "em_analise";
}

/** "Não Aprovado" sempre bloqueia a F8; os demais liberam. */
export function approvalPatch(status: ApprovalStatus) {
  return { statusAprovacao: status, liberadoF8: status !== "reprovado" };
}

/** Patch aplicado pelo modal de finalização: marcados liberam, desmarcados viram histórico. */
export function releasePatch(checked: boolean) {
  return checked ? { liberadoF8: true } : { liberadoF8: false, statusAprovacao: "reprovado" as const };
}

export function liberadosF8<T extends Approvable>(items: T[] | null | undefined): T[] {
  return (items ?? []).filter(isLiberadoF8);
}
