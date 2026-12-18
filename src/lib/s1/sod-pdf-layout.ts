/** Each production sheet has exactly two columns and two rows. */
export function sodComponentPages<T>(components: readonly T[]): T[][] {
  if (!components.length) return [[]];
  const pages: T[][] = [];
  for (let i = 0; i < components.length; i += 4) pages.push(components.slice(i, i + 4));
  return pages;
}

/** Adaptive grid: one component fills the sheet, two sit side by side, three or four keep 2×2. */
export function sodGridLayout(count: number): { cols: number; rows: number } {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count === 2) return { cols: 2, rows: 1 };
  return { cols: 2, rows: 2 };
}

/** Proportional contain, never crop or stretch the technical drawing. */
export function containDrawing(width: number, height: number, maxWidth: number, maxHeight: number) {
  if (width <= 0 || height <= 0 || maxWidth <= 0 || maxHeight <= 0) return { width: 0, height: 0 };
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return { width: width * scale, height: height * scale };
}

/** Placeholder dots are not production knife identifiers. */
export function sodKnifeCodes(codes: readonly (string | null | undefined)[]): string[] {
  return [...new Set(codes.map(code => code?.trim() || "").filter(code => code && code !== "-" && !/^[.\s]+$/.test(code)))];
}

/** An explicit F8 choice overrides the inherited SOD choice, including false. */
export function existingKnife(component: { faca_existente?: boolean }, form?: { faca_existente?: boolean }): boolean {
  return (form?.faca_existente ?? component.faca_existente) === true;
}

export function sodComponentKnifeCodes(components: readonly { codigoFaca?: string; faca_existente?: boolean }[]): string[] {
  return sodKnifeCodes(components.map(c => c.codigoFaca)).map(code =>
    components.some(c => c.codigoFaca?.trim() === code && c.faca_existente === true)
      ? `${code} (Existente)` : code,
  );
}

/** Client notes are a continuous paragraph, not a stack of manual line breaks. */
export function sodClientObservation(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}