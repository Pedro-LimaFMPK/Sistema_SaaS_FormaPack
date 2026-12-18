/** Funções puras (client-safe) para localizar anexos perdidos no Storage. */

export type StorageObjectRef = { bucket: string; path: string; updatedAt?: string | null };

function safeDecode(s: string): string {
  let out = s;
  for (let i = 0; i < 3; i++) {
    try {
      const d = decodeURIComponent(out);
      if (d === out) break;
      out = d;
    } catch {
      break;
    }
  }
  return out;
}

/** Normaliza um nome de arquivo para comparação (decodifica %20 duplo, remove acentos e símbolos). */
export function normalizeFileName(name: string): string {
  const base = safeDecode(name).split("?")[0]!.split("/").pop() ?? "";
  return base
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9.]+/g, "_")
    .toLowerCase();
}

/** Remove o prefixo gerado no upload (ex.: "desenho-ab12cd-") para obter o nome original. */
export function stripUploadPrefix(normalized: string): string {
  return normalized.replace(/^(desenho|prototipo|anexo|arte)_[a-z0-9]{4,}_/, "");
}

/**
 * Escolhe o objeto físico que corresponde ao nome procurado.
 * Prioriza nome idêntico; depois nome original sem prefixo de upload; desempata pelo mais recente
 * e por estar na mesma pasta de referência.
 */
export function pickStorageMatch(
  wanted: string[],
  objects: StorageObjectRef[],
  hintPath?: string,
): StorageObjectRef | null {
  const keys = wanted.filter(Boolean).map(normalizeFileName).filter((k) => k.length > 2);
  if (!keys.length) return null;
  const stripped = keys.map(stripUploadPrefix);
  const hintDir = hintPath ? safeDecode(hintPath).split("/").slice(0, -1).join("/") : "";
  const scored: Array<{ o: StorageObjectRef; s: number }> = [];
  for (const o of objects) {
    const n = normalizeFileName(o.path);
    let s = 0;
    if (keys.includes(n)) s = 3;
    else if (stripped.includes(stripUploadPrefix(n))) s = 2;
    else if (stripped.some((k) => k.length > 4 && n.endsWith(k))) s = 1;
    if (!s) continue;
    if (hintDir && o.path.startsWith(hintDir)) s += 0.5;
    scored.push({ o, s });
  }
  scored.sort((a, b) => b.s - a.s || String(b.o.updatedAt ?? "").localeCompare(String(a.o.updatedAt ?? "")));
  return scored[0]?.o ?? null;
}

/** Substitui, em profundidade, toda string igual a `from` por `to`. Retorna se algo mudou. */
export function deepReplaceStrings(value: unknown, map: Map<string, string>): { value: unknown; changed: boolean } {
  let changed = false;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      const r = map.get(v);
      if (r !== undefined && r !== v) { changed = true; return r; }
      return v;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) out[k] = walk(x);
      return out;
    }
    return v;
  };
  const value2 = walk(value);
  return { value: value2, changed };
}

/** Coleta referências de arquivo (chaves *Url / *Path) com o nome amigável do mesmo objeto. */
export function collectFileRefs(value: unknown): Array<{ ref: string; name?: string }> {
  const out: Array<{ ref: string; name?: string }> = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== "object") return;
    const obj = v as Record<string, unknown>;
    for (const [k, x] of Object.entries(obj)) {
      if (typeof x === "string" && /(Url|Path|url|path)$/.test(k) && x && !x.startsWith("data:") && !x.startsWith("blob:")) {
        if (/^https?:\/\//i.test(x) && !x.includes("/storage/v1/object/")) continue;
        const prefix = k.replace(/(Url|Path|url|path)$/, "");
        const name = obj[`${prefix}Name`] ?? obj[`${prefix}name`] ?? obj["name"];
        out.push({ ref: x, name: typeof name === "string" ? name : undefined });
      } else walk(x);
    }
  };
  walk(value);
  return out;
}
