/** Preserve manual F8 identifiers and repair legacy QR prefixes. */
export function normalizeF8Id(value: string): string {
  const clean = String(value ?? "").trim().replace(/[^a-zA-Z0-9-]/g, "").replace(/^(SOD-)+/i, "");
  if (!clean) return "";
  return /^F8-/i.test(clean) ? clean : `SOD-${clean}`;
}

export function f8IdCandidates(value: string): string[] {
  const normalized = normalizeF8Id(value);
  if (!normalized) return [];
  return /^F8-/i.test(normalized) ? [normalized, `SOD-${normalized}`] : [normalized];
}

export function factoryF8Path(value: string, item?: number, component?: number): string {
  const base = `/f8-view/${encodeURIComponent(normalizeF8Id(value))}`;
  return item !== undefined && component !== undefined && item >= 0 && component >= 0
    ? `${base}?item=${item}&component=${component}` : base;
}