import {
  PANTONE_BASE_HEX,
  PANTONE_NUMERIC_HEX,
  PANTONE_PALETTE,
  type PantonePaletteEntry,
} from "./pantonePalette";

/**
 * Resolve códigos Pantone e spot colors para visualização digital.
 * Os valores HEX são aproximações de tela/PDF e não substituem a cartela física.
 */

function norm(code: string): string {
  return (code || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/^PANTONE\s+/i, "")
    .replace(/^P\s+/i, "")
    .replace(/(\d)([CU])$/i, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

function keyWithoutSuffix(code: string): string {
  return norm(code).replace(/\s?[CU]$/, "").trim();
}


function hslToHex(hue: number, saturation: number, lightness: number): string {
  const hueToRgb = (p: number, q: number, t: number) => {
    let next = t;
    if (next < 0) next += 1;
    if (next > 1) next -= 1;
    if (next < 1 / 6) return p + (q - p) * 6 * next;
    if (next < 1 / 2) return q;
    if (next < 2 / 3) return p + (q - p) * (2 / 3 - next) * 6;
    return p;
  };
  if (saturation === 0) {
    const gray = Math.round(lightness * 255).toString(16).padStart(2, "0");
    return `#${gray}${gray}${gray}`.toUpperCase();
  }
  const q = lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation;
  const p = 2 * lightness - q;
  const r = Math.round(hueToRgb(p, q, hue + 1 / 3) * 255);
  const g = Math.round(hueToRgb(p, q, hue) * 255);
  const b = Math.round(hueToRgb(p, q, hue - 1 / 3) * 255);
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** Fallback determinístico para uma numeração Pantone nova/fora da base. */
function numericFallback(code: string): string | null {
  const match = keyWithoutSuffix(code).match(/\d{2,5}/);
  if (!match) return null;
  const number = Number(match[0]);
  const family = Math.floor(number / 100);
  const hue = ((family * 47 + number * 0.17) % 360) / 360;
  const saturation = number >= 8000 ? 0.72 : 0.58 + (number % 17) / 100;
  const lightness = 0.38 + (number % 29) / 100;
  return hslToHex(hue, Math.min(saturation, 0.82), Math.min(lightness, 0.72));
}

const LEGACY_SPOT_HEX: Record<string, string> = {
  "BLACK C": "#2D2926", "BLACK 2 C": "#332F21", "BLACK 3 C": "#212721", "BLACK 4 C": "#302A24",
  "BLACK 5 C": "#3E2B2E", "BLACK 6 C": "#101820", "BLACK 7 C": "#3B3B3B", "PROCESS BLACK C": "#27251F",
  "PROCESS BLUE C": "#0085CA", "PROCESS CYAN C": "#009FDA", "PROCESS MAGENTA C": "#D62598", "PROCESS YELLOW C": "#FEDD00",
  "REFLEX BLUE C": "#0A1172", "REFLEX BLUE": "#0A1172", "RUBINE RED C": "#CE0058", "RHODAMINE RED C": "#E10098",
  "PURPLE C": "#BB29BB", "VIOLET C": "#440099", "GREEN C": "#00AB84", "ORANGE 021 C": "#FE5000", "RED 032 C": "#EF3340",
  "BLUE 072 C": "#10069F", "YELLOW C": "#FEDD00", "YELLOW 012 C": "#FFD700", "WARM RED C": "#F9423A",
  "SILVER": "#C7C9C7", "GOLD": "#C5A253", "PRATA": "#C7C9C7", "OURO": "#C5A253", "BRANCA (SILK)": "#FFFFFF",
  "BRANCO": "#FFFFFF", "TINTA BRANCA (SILK)": "#FFFFFF",
  // Overrides da referência curada usada anteriormente pela produção.
  "485 C": "#DA291C", "WARM GRAY 1 C": "#D7D2CB", "WARM GRAY 3 C": "#C7C2BA",
  "WARM GRAY 5 C": "#B7B1A9", "WARM GRAY 7 C": "#A59C94", "WARM GRAY 9 C": "#8C8279",
  "WARM GRAY 11 C": "#6E6259", "COOL GRAY 1 C": "#D9D9D6", "COOL GRAY 3 C": "#C8C9C7",
  "COOL GRAY 5 C": "#B1B3B3", "COOL GRAY 7 C": "#97999B", "COOL GRAY 9 C": "#75787B",
  "COOL GRAY 11 C": "#53565A",
};

const PALETTE_HEX = new Map(PANTONE_PALETTE.map((entry) => [norm(entry.code), entry.hex]));

/** Retorna o HEX aproximado, ou uma aproximação numérica para códigos novos. */
export function pantoneHex(code: string): string | null {
  const key = norm(code);
  if (!key) return null;
  const exact = LEGACY_SPOT_HEX[key] ?? PALETTE_HEX.get(key);
  if (exact) return exact;
  const base = keyWithoutSuffix(key);
  return PANTONE_BASE_HEX[base] ?? PANTONE_NUMERIC_HEX[base] ?? numericFallback(key);
}

/** HEX final: override manual do usuário, dicionário, ou fallback cromático. */
export function resolveSwatch(code: string, overrides?: Record<string, string>): string | null {
  const key = norm(code);
  const manual = overrides?.[code] || overrides?.[ key ];
  return manual || pantoneHex(key);
}

/** Sugestões de autocomplete com nome oficial e amostra de cor. */
export function searchPantonePalette(query: string, limit = 8): PantonePaletteEntry[] {
  const term = norm(query).replace(/\s+/g, "");
  if (!term) return [];
  return PANTONE_PALETTE.filter((entry) => {
    const code = norm(entry.code).replace(/\s+/g, "");
    const name = norm(entry.name).replace(/\s+/g, "");
    return code.includes(term) || name.includes(term);
  }).slice(0, limit);
}

/** #RRGGBB → [r,g,b] */
export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "").trim();
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = Number.parseInt(full || "000000", 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const PANTONE_CODES = PANTONE_PALETTE.map((entry) => entry.code);
export { PANTONE_PALETTE } from "./pantonePalette";
