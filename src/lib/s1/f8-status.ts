/** Status da ficha F8 (porte de F8StatusBadge do S1). */
export const F8_STATUSES = [
  "Aguardando Fechamento",
  "Em Pré-Impressão",
  "Aguardando Aprovação",
  "Aprovado (Liberado produção)",
] as const;

export type F8Status = (typeof F8_STATUSES)[number];

export function normalizeF8Status(s?: string | null): F8Status {
  return (F8_STATUSES as readonly string[]).includes(s ?? "") ? (s as F8Status) : "Aguardando Fechamento";
}
