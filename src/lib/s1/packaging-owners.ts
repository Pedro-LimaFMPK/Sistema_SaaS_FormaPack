export const PACKAGING_OWNERS = ["Sem Dono", "Joselito", "Ariane", "Daniela", "Júlio"] as const;
export type PackagingOwner = Exclude<(typeof PACKAGING_OWNERS)[number], "Sem Dono">;

export function ownerValue(value?: string | null): (typeof PACKAGING_OWNERS)[number] {
  return PACKAGING_OWNERS.find((owner) => owner === value) ?? "Sem Dono";
}

/** Apenas este campo é enviado ao merge atômico da embalagem. */
export function ownerPatch(value: string): { responsavel: PackagingOwner | null } {
  if (!PACKAGING_OWNERS.some((owner) => owner === value)) throw new Error("Responsável inválido.");
  return { responsavel: value === "Sem Dono" ? null : value as PackagingOwner };
}