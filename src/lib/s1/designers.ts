/** Designers disponíveis para atribuição em uma SOD. */
export const DESIGNERS = ["Ariane", "Daniela", "Joselito", "Júlio"] as const;

/** Lista de opções incluindo um valor legado que não esteja no catálogo. */
export function designerOptions(current?: string): string[] {
  const base: string[] = [...DESIGNERS];
  const c = (current ?? "").trim();
  if (c && !base.includes(c)) base.unshift(c);
  return base;
}
