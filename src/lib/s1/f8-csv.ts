/**
 * Importação rápida de dados da Ficha F8 via CSV.
 * Aceita separador ";" ou "," e cabeçalhos acentuados/maiúsculos.
 */

export interface F8CsvRow {
  cliente?: string;
  produto?: string;
  substrato?: string;
  formatoAberto?: string;
  formatoFechado?: string;
  codigoFaca?: string;
  aproveitamento?: string;
  tipoImpressao?: string;
  lados?: string;
  pantones?: string[];
}

function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === sep && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

const ALIASES: Record<string, keyof F8CsvRow> = {
  cliente: "cliente",
  produto: "produto",
  substrato: "substrato",
  papel: "substrato",
  formato_aberto: "formatoAberto",
  formato_fechado: "formatoFechado",
  codigo_faca: "codigoFaca",
  faca: "codigoFaca",
  aproveitamento: "aproveitamento",
  tipo_impressao: "tipoImpressao",
  impressao: "tipoImpressao",
  lados: "lados",
  lados_impressao: "lados",
  pantones: "pantones",
  pantone: "pantones",
};

/** Converte o conteúdo de um CSV em linhas normalizadas da F8. */
export function parseF8Csv(text: string): F8CsvRow[] {
  const clean = text.replace(/^\uFEFF/, "").trim();
  if (!clean) return [];
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length);
  if (!lines.length) return [];
  const sep = (lines[0]!.match(/;/g)?.length ?? 0) >= (lines[0]!.match(/,/g)?.length ?? 0) ? ";" : ",";
  const headers = splitLine(lines[0]!, sep).map((h) => ALIASES[norm(h)]);

  const rows: F8CsvRow[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitLine(line, sep);
    const row: F8CsvRow = {};
    headers.forEach((key, i) => {
      const raw = (cells[i] ?? "").trim();
      if (!key || !raw) return;
      if (key === "pantones") {
        row.pantones = raw
          .split(/[|/,]+/)
          .map((p) => p.trim().toUpperCase())
          .filter(Boolean);
      } else {
        (row as Record<string, string>)[key] = raw;
      }
    });
    if (Object.keys(row).length) rows.push(row);
  }
  return rows;
}

/** "300 x 200" ou "300x200x80" → partes numéricas. */
export function splitDims(value?: string): string[] {
  if (!value) return [];
  return value
    .replace(/mm/gi, "")
    .split(/[x×*]/i)
    .map((p) => p.replace(",", ".").trim())
    .filter(Boolean);
}

export const F8_CSV_SESSION_KEY = "f8-csv-import";
