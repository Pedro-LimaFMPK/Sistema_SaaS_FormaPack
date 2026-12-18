import type { FaturamentoNota } from "./tipos";

export type { FaturamentoNota };

/**
 * Columns left out of the invoice list: file locations and event texts that only
 * the details, edit and delete flows need. They are loaded per invoice on demand.
 */
export const FATURAMENTO_COLUNAS_SOB_DEMANDA = [
  "pdf_path",
  "pdf_name",
  "xml_path",
  "xml_name",
  "xml_hash",
  "pdf_url",
  "xml_url",
  "xml_cancelamento_url",
  "justificativa_cancelamento",
  "protocolo",
  "protocolo_autorizacao",
  "chave_acesso",
  "observacoes_adicionais",
  "dados_especiais",
  "updated_at",
] as const satisfies readonly (keyof FaturamentoNota)[];

/** An invoice as the list loads it: everything the table, totals and reports read. */
export type FaturamentoNotaLista = Omit<
  FaturamentoNota,
  (typeof FATURAMENTO_COLUNAS_SOB_DEMANDA)[number]
>;

export const FATURAMENTO_LISTA_COLUNAS = [
  "id",
  "numero_nf",
  "serie",
  "tipo_nota",
  "categoria_operacao",
  "cfop",
  "empresa_emissora",
  "cnpj_emissor",
  "regime_tributario",
  "cliente_nome",
  "cliente_cnpj",
  "data_emissao",
  "data_vencimento",
  "data_cancelamento",
  "valor_produtos_servicos",
  "valor_icms",
  "valor_icms_st",
  "valor_ipi",
  "valor_pis",
  "valor_cofins",
  "valor_iss",
  "valor_ibs",
  "valor_cbs",
  "valor_is",
  "total_impostos",
  "valor_total_nf",
  "valor_liquido",
  "criado_em",
  "status_nota",
  "nome_imposto",
  "cartas_correcao",
  "segmento_obs",
  "banco_id",
] as const satisfies readonly (keyof FaturamentoNotaLista)[];

export const FATURAMENTO_LISTA_SELECT = FATURAMENTO_LISTA_COLUNAS.join(",");

export const CATEGORIA_REMESSA_ESTOQUE = "Remessa / Retirada Estoque";
export const CATEGORIA_VENDA_SEM_COBRANCA = "Venda s/ Cobrança";
export const CATEGORIA_VENDA_FATURAMENTO = "Venda / Faturamento";
export const CATEGORIA_PRESTACAO_SERVICOS = "Prestação de Serviços";

export const EMPRESA_FORMA_PACK = "FORMA PACK";
const FORMA_PACK_CNPJ = "06037783000164";

/** Unifies every FORMA PACK issuer spelling (by CNPJ or name) under one display name. */
export function normalizeEmpresaEmissora(
  nome: string | null | undefined,
  cnpj: string | null | undefined,
): string | null {
  const trimmed = (nome ?? "").trim();
  if ((cnpj ?? "").replace(/\D/g, "") === FORMA_PACK_CNPJ) return EMPRESA_FORMA_PACK;
  if (trimmed.toUpperCase().replace(/\s+/g, " ").includes(EMPRESA_FORMA_PACK)) {
    return EMPRESA_FORMA_PACK;
  }
  return trimmed || null;
}

export type CartaCorrecao = {
  sequencia: number;
  texto_correcao: string;
  protocolo: string | null;
  data_evento: string | null;
  xml_url: string | null;
  pdf_url: string | null;
};

/** Parses and sorts the jsonb cartas_correcao column into typed entries. */
export function parseCartasCorrecao(raw: unknown): CartaCorrecao[] {
  if (!Array.isArray(raw)) return [];
  const result: CartaCorrecao[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const seqRaw = rec["sequencia"];
    const seq = typeof seqRaw === "number" ? seqRaw : Number.parseInt(String(seqRaw ?? ""), 10);
    if (!Number.isFinite(seq) || seq < 1) continue;
    result.push({
      sequencia: Math.trunc(seq),
      texto_correcao: typeof rec["texto_correcao"] === "string" ? rec["texto_correcao"] : "",
      protocolo:
        typeof rec["protocolo"] === "string" && rec["protocolo"].trim()
          ? rec["protocolo"].trim()
          : null,
      data_evento:
        typeof rec["data_evento"] === "string" && rec["data_evento"].trim()
          ? rec["data_evento"].trim()
          : null,
      xml_url:
        typeof rec["xml_url"] === "string" && rec["xml_url"].trim() ? rec["xml_url"].trim() : null,
      pdf_url:
        typeof rec["pdf_url"] === "string" && rec["pdf_url"].trim() ? rec["pdf_url"].trim() : null,
    });
  }
  return result.sort((a, b) => a.sequencia - b.sequencia);
}

/** Adds a CC-e entry without duplicating an existing sequencia (enriching missing fields if resent). */
export function mergeCartaCorrecao(
  existing: CartaCorrecao[],
  incoming: CartaCorrecao,
): { cartas: CartaCorrecao[]; duplicated: boolean } {
  const idx = existing.findIndex((c) => c.sequencia === incoming.sequencia);
  if (idx !== -1) {
    const current = existing[idx]!;
    const next = [...existing];
    next[idx] = {
      sequencia: current.sequencia,
      texto_correcao: incoming.texto_correcao || current.texto_correcao,
      protocolo: incoming.protocolo ?? current.protocolo,
      data_evento: incoming.data_evento ?? current.data_evento,
      xml_url: incoming.xml_url ?? current.xml_url,
      pdf_url: incoming.pdf_url ?? current.pdf_url,
    };
    return { cartas: next.sort((a, b) => a.sequencia - b.sequencia), duplicated: true };
  }
  return {
    cartas: [...existing, incoming].sort((a, b) => a.sequencia - b.sequencia),
    duplicated: false,
  };
}

/** Returns true when a CC-e should promote a 'Venda s/ Cobrança' invoice to 'Venda / Faturamento'. */
export function shouldPromoteCategoriaFaturamento(
  categoriaAtual: string | null | undefined,
  promoverFaturamento: boolean | undefined,
): boolean {
  if (!promoverFaturamento) return false;
  return (categoriaAtual ?? "").trim().toLowerCase() === CATEGORIA_VENDA_SEM_COBRANCA.toLowerCase();
}

export function isNotaCancelada(nota: Pick<FaturamentoNota, "status_nota">): boolean {
  return nota.status_nota === "Cancelada";
}

export type TableFilter = "faturadas" | "remessas" | "canceladas" | "todas";

export function matchesNotaFilter(nota: FaturamentoNotaLista, filter: TableFilter): boolean {
  if (filter === "todas") return true;
  if (filter === "canceladas") return isNotaCancelada(nota);
  if (filter === "faturadas") return isNotaFaturada(nota);
  return !isNotaCancelada(nota) && !isNotaFaturada(nota);
}

const REMESSA_CFOPS = new Set(["5117", "6117"]);

const NORMALIZED_VENDA_FATURAMENTO = "venda / faturamento";
const NORMALIZED_PRESTACAO_SERVICOS = "prestacao de servicos";
const NORMALIZED_REMESSA_ESTOQUE = "remessa / retirada estoque";
const NORMALIZED_VENDA_SEM_COBRANCA = "venda s/ cobranca";

export type ClienteResumo = {
  id: string;
  corporate_name: string;
  trade_name: string | null;
  cnpj: string | null;
};

/** Strips everything except digits for reliable CNPJ comparison. */
export function onlyDigits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

export type NfSortDirection = "asc" | "desc";

/** Parses numero_nf as a base-10 integer using its numeric digits, or null if none. */
export function parseNumeroNfInt(numeroNf: string | null | undefined): number | null {
  const digits = onlyDigits(numeroNf);
  if (!digits) return null;
  const parsed = Number.parseInt(digits, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/** Numeric comparator for invoices by numero_nf (ascending by default). */
export function compareNumeroNf(
  a: Pick<FaturamentoNota, "numero_nf">,
  b: Pick<FaturamentoNota, "numero_nf">,
  direction: NfSortDirection = "asc",
): number {
  const numA = parseNumeroNfInt(a.numero_nf);
  const numB = parseNumeroNfInt(b.numero_nf);
  const factor = direction === "asc" ? 1 : -1;

  if (numA !== null && numB !== null && numA !== numB) {
    return (numA - numB) * factor;
  }
  if (numA !== null && numB === null) return -1;
  if (numA === null && numB !== null) return 1;
  return a.numero_nf.localeCompare(b.numero_nf, "pt-BR", { numeric: true }) * factor;
}

/**
 * Parses a user-entered NF filter string supporting:
 * - single number: "451"
 * - comma/semicolon/pipe/space-separated numbers: "440, 445, 452", "451 440", "451 | 440"
 * - inclusive range: "440-450"
 * - combinations of both: "440-445, 452", "440-445 452"
 * Returns null when the query is blank; returns a matcher returning false for invalid non-numeric input.
 */
export function parseNumeroNfFilter(
  query: string,
): ((numeroNf: string | null | undefined) => boolean) | null {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const exact = new Set<number>();
  const ranges: Array<[number, number]> = [];

  const normalized = trimmed.replace(/\s*[-–]\s*/g, "-");
  const tokens = normalized
    .split(/[,;|\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  for (const token of tokens) {
    const rangeMatch = token.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      const start = Number.parseInt(rangeMatch[1] ?? "", 10);
      const end = Number.parseInt(rangeMatch[2] ?? "", 10);
      if (Number.isSafeInteger(start) && Number.isSafeInteger(end)) {
        ranges.push([Math.min(start, end), Math.max(start, end)]);
      }
      continue;
    }
    if (/^\d+$/.test(token)) {
      const num = Number.parseInt(token, 10);
      if (Number.isSafeInteger(num)) {
        exact.add(num);
      }
    }
  }

  if (exact.size === 0 && ranges.length === 0) {
    return () => false;
  }

  return (numeroNf) => {
    const num = parseNumeroNfInt(numeroNf);
    if (num === null) return false;
    if (exact.has(num)) return true;
    return ranges.some(([min, max]) => num >= min && num <= max);
  };
}

/** Returns true when numero_nf satisfies the NF filter query (or when query is blank). */
export function matchesNumeroNfFilter(numeroNf: string | null | undefined, query: string): boolean {
  const matcher = parseNumeroNfFilter(query);
  return matcher ? matcher(numeroNf) : true;
}

function normalizeSearchText(value: string | null | undefined): string {
  return (value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Matches an invoice against a combined search query covering:
 * - NF numbers (single, space/comma/semicolon/pipe-separated, or ranges like 440-450)
 * - Client name (raw cliente_nome or resolved Razão Social, accent/case-insensitive)
 * - Client CNPJ/CPF (formatted or raw digits)
 */
export function matchesNotaSearch(
  nota: Pick<FaturamentoNota, "numero_nf" | "cliente_nome" | "cliente_cnpj">,
  query: string,
  resolvedClienteNome?: string,
): boolean {
  const trimmed = query.trim();
  if (!trimmed) return true;

  const nfMatcher = parseNumeroNfFilter(trimmed);
  if (nfMatcher && nfMatcher(nota.numero_nf)) {
    return true;
  }

  const normQuery = normalizeSearchText(trimmed);
  if (normQuery) {
    const candidates = [nota.cliente_nome, resolvedClienteNome]
      .map((name) => normalizeSearchText(name))
      .filter(Boolean);
    const words = normQuery.split(" ").filter(Boolean);
    for (const candidate of candidates) {
      if (candidate.includes(normQuery)) return true;
      if (words.length > 1 && words.every((w) => candidate.includes(w))) return true;
    }
  }

  const looksLikeMultiNfOrRange = /[,;|\s]/.test(trimmed) || /^\d+\s*[-–]\s*\d+$/.test(trimmed);
  const queryDigits = onlyDigits(trimmed);
  if (
    !looksLikeMultiNfOrRange &&
    (queryDigits.length >= 6 || (/[./]/.test(trimmed) && queryDigits.length >= 3))
  ) {
    const cnpjDigits = onlyDigits(nota.cliente_cnpj);
    if (cnpjDigits && cnpjDigits.includes(queryDigits)) {
      return true;
    }
  }

  return false;
}

export type PeriodMode = "mensal" | "semanal" | "dias" | "todos";

export type PeriodFilter =
  | { mode: "todos" }
  | { mode: "mensal"; month: string }
  | { mode: "semanal"; start: string; end: string }
  | { mode: "dias"; start: string | null; end: string | null };

/** Extracts YYYY-MM-DD from an ISO date or timestamp string, or null when absent/invalid. */
export function extractIsoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? (m[1] ?? null) : null;
}

/** Parses a Brazilian DD/MM/YYYY date string into YYYY-MM-DD, rejecting invalid calendar dates. */
export function parseDateBRToIso(value: string): string | null {
  const m = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const day = Number.parseInt(m[1] ?? "", 10);
  const month = Number.parseInt(m[2] ?? "", 10);
  const year = Number.parseInt(m[3] ?? "", 10);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Applies DD/MM/YYYY input mask to user-typed text. */
export function maskDateBR(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function isDateInPeriod(isoDate: string | null, period: PeriodFilter): boolean {
  if (!isoDate) return false;
  if (period.mode === "todos") return true;
  if (period.mode === "mensal") {
    return Boolean(period.month) && isoDate.startsWith(period.month);
  }
  const rawStart = extractIsoDate(period.start);
  const rawEnd = extractIsoDate(period.end);
  if (rawStart && rawEnd) {
    const [min, max] = rawStart <= rawEnd ? [rawStart, rawEnd] : [rawEnd, rawStart];
    return isoDate >= min && isoDate <= max;
  }
  if (rawStart) return isoDate >= rawStart;
  if (rawEnd) return isoDate <= rawEnd;
  return true;
}

/**
 * Checks whether an invoice belongs to the selected period:
 * - "todos": includes every invoice.
 * - Cancelled invoices: strictly checks data_emissao or data_cancelamento (never falls back to criado_em).
 * - Active/remessa invoices: checks data_emissao (falling back to criado_em).
 */
export function matchesNotaPeriod(
  nota: Pick<FaturamentoNota, "status_nota" | "data_emissao" | "data_cancelamento" | "criado_em">,
  period: PeriodFilter,
): boolean {
  if (period.mode === "todos") return true;
  if (isNotaCancelada(nota)) {
    const emissao = extractIsoDate(nota.data_emissao);
    const cancelamento = extractIsoDate(nota.data_cancelamento);
    return isDateInPeriod(emissao, period) || isDateInPeriod(cancelamento, period);
  }
  const dt = extractIsoDate(nota.data_emissao) ?? extractIsoDate(nota.criado_em);
  return isDateInPeriod(dt, period);
}

function normalizeTipoNota(tipo: string | null | undefined): string {
  return (tipo ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Determines whether an invoice counts toward billing totals:
 * - Cancelada: never counts
 * - Explicit categoria_operacao:
 *   - 'Remessa / Retirada Estoque' or 'Venda s/ Cobrança' => never counts
 *   - 'Venda / Faturamento' or 'Prestação de Serviços' => counts
 * - Fallback when categoria_operacao is empty/other:
 *   - Serviço autorizada: counts regardless of data_vencimento
 *   - Produto: counts only when data_vencimento is present and CFOP is not 5117 / 6117
 */
export function isNotaFaturada(
  nota: Pick<
    FaturamentoNota,
    "tipo_nota" | "data_vencimento" | "cfop" | "status_nota" | "categoria_operacao"
  >,
): boolean {
  if (isNotaCancelada(nota)) return false;
  const categoria = normalizeTipoNota(nota.categoria_operacao);
  if (categoria === NORMALIZED_REMESSA_ESTOQUE || categoria === NORMALIZED_VENDA_SEM_COBRANCA) {
    return false;
  }
  if (categoria === NORMALIZED_VENDA_FATURAMENTO || categoria === NORMALIZED_PRESTACAO_SERVICOS) {
    return true;
  }
  const tipo = normalizeTipoNota(nota.tipo_nota);
  if (tipo === "servico") return true;
  if (tipo === "produto") {
    const hasVencimento = Boolean(nota.data_vencimento && nota.data_vencimento.trim().length > 0);
    if (!hasVencimento) return false;
    const cfopDigits = onlyDigits(nota.cfop);
    return !REMESSA_CFOPS.has(cfopDigits);
  }
  return false;
}

export type QuickToggleAction = "to_remessa" | "to_faturamento" | null;

/** Determines the quick 1-click billing/remessa toggle action available for an invoice. */
export function getQuickToggleAction(
  nota: Pick<
    FaturamentoNota,
    "status_nota" | "categoria_operacao" | "tipo_nota" | "data_vencimento" | "cfop"
  >,
): QuickToggleAction {
  if (isNotaCancelada(nota)) return null;
  const categoria = normalizeTipoNota(nota.categoria_operacao);
  if (categoria === NORMALIZED_VENDA_FATURAMENTO || categoria === NORMALIZED_PRESTACAO_SERVICOS) {
    return "to_remessa";
  }
  if (categoria === NORMALIZED_REMESSA_ESTOQUE || categoria === NORMALIZED_VENDA_SEM_COBRANCA) {
    return "to_faturamento";
  }
  return isNotaFaturada(nota) ? "to_remessa" : "to_faturamento";
}

export type WeeklyBucket = {
  index: number;
  label: string;
  emailLabel: string;
  start: string;
  end: string;
  total: number;
  count: number;
};

export type MonthWeeklySummary = {
  yearMonth: string;
  weeks: WeeklyBucket[];
  total: number;
};

/**
 * Splits a YYYY-MM calendar month into 4 or 5 Monday..Sunday weeks clipped to the month
 * (merging any 6th partial week's trailing days into the 5th week) and sums billable invoices.
 */
export function getMonthWeeklySummary(
  notas: FaturamentoNotaLista[],
  yearMonth: string,
): MonthWeeklySummary {
  const match = yearMonth.match(/^(\d{4})-(\d{2})$/);
  const year = match ? Number.parseInt(match[1] ?? "2026", 10) : 2026;
  const month = match ? Number.parseInt(match[2] ?? "1", 10) : 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  const toIso = (day: number) => `${year}-${pad(month)}-${pad(day)}`;

  const rawRanges: Array<{ startDay: number; endDay: number }> = [];
  let cursor = 1;
  while (cursor <= lastDay) {
    const dow = new Date(Date.UTC(year, month - 1, cursor)).getUTCDay(); // 0=Sun..6=Sat
    const daysUntilSun = dow === 0 ? 0 : 7 - dow;
    const endDay = Math.min(lastDay, cursor + daysUntilSun);
    rawRanges.push({ startDay: cursor, endDay });
    cursor = endDay + 1;
  }

  while (rawRanges.length > 5) {
    const overflow = rawRanges.pop()!;
    const last = rawRanges[rawRanges.length - 1]!;
    last.endDay = overflow.endDay;
  }

  const weeks: WeeklyBucket[] = rawRanges.map((r, idx) => ({
    index: idx + 1,
    label: `${idx + 1}ª Semana`,
    emailLabel: `${idx + 1}º SEMANA`,
    start: toIso(r.startDay),
    end: toIso(r.endDay),
    total: 0,
    count: 0,
  }));

  let total = 0;
  for (const n of notas) {
    if (!isNotaFaturada(n)) continue;
    const dt = (n.data_emissao ?? n.criado_em.slice(0, 10)).slice(0, 10);
    if (!dt.startsWith(yearMonth)) continue;
    const bucket = weeks.find((w) => dt >= w.start && dt <= w.end);
    const val = Number(n.valor_total_nf ?? 0);
    if (bucket) {
      bucket.total += val;
      bucket.count += 1;
    }
    total += val;
  }

  return { yearMonth, weeks, total };
}

/** Returns true for service invoices (tipo_nota 'Serviço' or cfop 'ISS'). */
export function isNotaServico(
  tipoNota: string | null | undefined,
  cfop?: string | null | undefined,
): boolean {
  return normalizeTipoNota(tipoNota) === "servico" || (cfop ?? "").trim().toUpperCase() === "ISS";
}

/** Billing category an invoice takes when it counts toward billing. */
export function categoriaFaturamentoPara(
  nota: Pick<FaturamentoNota, "tipo_nota" | "cfop">,
): typeof CATEGORIA_PRESTACAO_SERVICOS | typeof CATEGORIA_VENDA_FATURAMENTO {
  return isNotaServico(nota.tipo_nota, nota.cfop)
    ? CATEGORIA_PRESTACAO_SERVICOS
    : CATEGORIA_VENDA_FATURAMENTO;
}

export type TipoNotaFilter = "todos" | "produto" | "servico";

/** Quick table filter by invoice type (all / products only / services only). */
export function matchesTipoNotaFilter(
  nota: Pick<FaturamentoNota, "tipo_nota" | "cfop">,
  filter: TipoNotaFilter,
): boolean {
  if (filter === "todos") return true;
  const servico = isNotaServico(nota.tipo_nota, nota.cfop);
  return filter === "servico" ? servico : !servico;
}

/**
 * Classifies service invoices as Prestação de Serviços and Produto invoices
 * without data_vencimento as Remessa / Retirada Estoque.
 */
export function classifyCategoriaOperacao(
  tipoNota: string | null | undefined,
  dataVencimento: string | null | undefined,
  categoriaAtual: string | null | undefined,
  cfop?: string | null | undefined,
): string | null {
  if (isNotaServico(tipoNota, cfop)) return CATEGORIA_PRESTACAO_SERVICOS;
  const tipo = normalizeTipoNota(tipoNota);
  const hasVencimento = Boolean(dataVencimento && dataVencimento.trim().length > 0);
  if (tipo === "produto" && !hasVencimento) {
    return CATEGORIA_REMESSA_ESTOQUE;
  }
  return categoriaAtual?.trim() || null;
}

/** Formats 14-digit CNPJ as 00.000.000/0000-00 when possible. */
export function formatCnpj(value: string | null | undefined): string {
  const d = onlyDigits(value);
  if (d.length !== 14) return value?.trim() || "—";
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/** Formats BRL currency values. */
export function formatBRL(value: number | null | undefined): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(value ?? 0));
}

/** Formats YYYY-MM-DD as DD/MM/YYYY without timezone shift. */
export function formatDateBR(value: string | null | undefined): string {
  if (!value) return "—";
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return value;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Formats ISO timestamp as DD/MM/YYYY HH:mm in pt-BR. */
export function formatDateTimeBR(value: string | null | undefined): string {
  if (!value) return "—";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return formatDateBR(value);
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(dt);
}

/** Returns explicit nome_imposto or derives a concise tax label from non-zero tax fields. */
export function resolveNomeImposto(
  nota: Pick<
    FaturamentoNota,
    | "nome_imposto"
    | "valor_icms"
    | "valor_icms_st"
    | "valor_ipi"
    | "valor_pis"
    | "valor_cofins"
    | "valor_iss"
    | "valor_ibs"
    | "valor_cbs"
    | "valor_is"
  >,
): string {
  if (nota.nome_imposto?.trim()) return nota.nome_imposto.trim();
  const parts: string[] = [];
  if (Number(nota.valor_icms ?? 0) + Number(nota.valor_icms_st ?? 0) > 0) parts.push("ICMS");
  if (Number(nota.valor_ipi ?? 0) > 0) parts.push("IPI");
  if (Number(nota.valor_pis ?? 0) + Number(nota.valor_cofins ?? 0) > 0) parts.push("PIS/COFINS");
  if (Number(nota.valor_iss ?? 0) > 0) parts.push("ISS");
  if (Number(nota.valor_ibs ?? 0) + Number(nota.valor_cbs ?? 0) + Number(nota.valor_is ?? 0) > 0) {
    parts.push("IBS/CBS/IS");
  }
  return parts.length > 0 ? parts.join(" + ") : "Sem imposto";
}

/** True when an invoice has no real client name: empty, or the "TOMADOR CNPJ..." placeholder. */
export function isClienteSemNome(nome: string | null | undefined): boolean {
  const limpo = (nome ?? "").trim();
  return !limpo || /^TOMADOR\s+CNPJ/i.test(limpo);
}

/** Builds a Map from normalized 14-digit CNPJ to client corporate_name. */
export function buildClientCnpjMap(clients: ClienteResumo[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const c of clients) {
    const digits = onlyDigits(c.cnpj);
    if (digits.length === 14 && c.corporate_name.trim()) {
      map.set(digits, c.corporate_name.trim());
    }
  }
  return map;
}

/** Removes only a trailing CNPJ in parentheses; other parts of the name stay intact. */
export function limparCnpjDoNomeCliente(nome: string): string {
  return nome
    .trim()
    .replace(/\s*\(\s*\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\s*\)\s*$/, "")
    .trim();
}

/** Returns matched Razão Social from clients table, or falls back to cliente_nome. */
export function resolveClienteNome(
  nota: Pick<FaturamentoNota, "cliente_cnpj" | "cliente_nome">,
  cnpjMap: Map<string, string>,
): { nome: string; matchedClient: boolean } {
  const digits = onlyDigits(nota.cliente_cnpj);
  const razao = digits ? cnpjMap.get(digits) : undefined;
  if (razao) return { nome: limparCnpjDoNomeCliente(razao) || "—", matchedClient: true };
  return { nome: limparCnpjDoNomeCliente(nota.cliente_nome ?? "") || "—", matchedClient: false };
}

/** Returns Monday..Sunday YYYY-MM-DD bounds for the week containing `refDate` (YYYY-MM-DD). */
export function getWeekBounds(refDate: string): { start: string; end: string } {
  const [y = 2026, m = 1, d = 1] = refDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const startDt = new Date(dt);
  startDt.setUTCDate(dt.getUTCDate() + diffToMon);
  const endDt = new Date(startDt);
  endDt.setUTCDate(startDt.getUTCDate() + 6);
  return {
    start: startDt.toISOString().slice(0, 10),
    end: endDt.toISOString().slice(0, 10),
  };
}

/** Shifts a YYYY-MM-DD date by `days` days in UTC. */
export function shiftDate(refDate: string, days: number): string {
  const [y = 2026, m = 1, d = 1] = refDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export type FaturamentoTotals = {
  count: number;
  bruto: number;
  liquido: number;
  totalImpostos: number;
  icms: number;
  ipi: number;
  pisCofins: number;
  iss: number;
  ibsCbs: number;
};

/** Aggregates gross, tax breakdown, and net totals for billable invoices only. */
export function summarizeFaturamento(notas: FaturamentoNotaLista[]): FaturamentoTotals {
  let count = 0;
  let bruto = 0;
  let liquido = 0;
  let totalImpostos = 0;
  let icms = 0;
  let ipi = 0;
  let pisCofins = 0;
  let iss = 0;
  let ibsCbs = 0;

  for (const n of notas) {
    if (!isNotaFaturada(n)) continue;
    count += 1;
    bruto += Number(n.valor_total_nf ?? 0);
    liquido += Number(n.valor_liquido ?? 0);
    totalImpostos += Number(n.total_impostos ?? 0);
    icms += Number(n.valor_icms ?? 0) + Number(n.valor_icms_st ?? 0);
    ipi += Number(n.valor_ipi ?? 0);
    pisCofins += Number(n.valor_pis ?? 0) + Number(n.valor_cofins ?? 0);
    iss += Number(n.valor_iss ?? 0);
    ibsCbs += Number(n.valor_ibs ?? 0) + Number(n.valor_cbs ?? 0) + Number(n.valor_is ?? 0);
  }

  return {
    count,
    bruto,
    liquido,
    totalImpostos,
    icms,
    ipi,
    pisCofins,
    iss,
    ibsCbs,
  };
}

export type CanceladasSummary = {
  count: number;
  bruto: number;
  liquido: number;
};

/** Aggregates cancelled invoices for control only (always excluded from valid billing). */
export function summarizeCanceladas(notas: FaturamentoNotaLista[]): CanceladasSummary {
  let count = 0;
  let bruto = 0;
  let liquido = 0;
  for (const n of notas) {
    if (!isNotaCancelada(n)) continue;
    count += 1;
    bruto += Number(n.valor_total_nf ?? 0);
    liquido += Number(n.valor_liquido ?? 0);
  }
  return { count, bruto, liquido };
}

export type CategoriaResumo = {
  categoria: string;
  count: number;
  bruto: number;
  impostos: number;
  liquido: number;
};

/** Groups billable (active) invoices by categoria_operacao, sorted descending by net value. */
export function summarizePorCategoria(notas: FaturamentoNotaLista[]): CategoriaResumo[] {
  const map = new Map<string, CategoriaResumo>();
  for (const n of notas) {
    if (!isNotaFaturada(n)) continue;
    const categoria = isNotaServico(n.tipo_nota, n.cfop)
      ? CATEGORIA_PRESTACAO_SERVICOS
      : n.categoria_operacao?.trim() || "Sem categoria";
    const cur = map.get(categoria) ?? { categoria, count: 0, bruto: 0, impostos: 0, liquido: 0 };
    cur.count += 1;
    cur.bruto += Number(n.valor_total_nf ?? 0);
    cur.impostos += Number(n.total_impostos ?? 0);
    cur.liquido += Number(n.valor_liquido ?? 0);
    map.set(categoria, cur);
  }
  return Array.from(map.values()).sort((a, b) => b.liquido - a.liquido);
}
export const CATEGORIA_DEVOLUCAO_ABATIMENTO = "Devolução / Abatimento";

/** Categories offered when an invoice is edited by hand. */
export const CATEGORIAS_OPERACAO_EDITAVEIS = [
  CATEGORIA_VENDA_FATURAMENTO,
  CATEGORIA_PRESTACAO_SERVICOS,
  CATEGORIA_REMESSA_ESTOQUE,
  CATEGORIA_VENDA_SEM_COBRANCA,
  CATEGORIA_DEVOLUCAO_ABATIMENTO,
] as const;

/** Invoice number without surrounding spaces or leading zeros ("0001498" = "1498"). */
export function normalizarNumeroNf(numeroNf: string): string {
  const numero = numeroNf.trim();
  return /^\d+$/.test(numero) ? numero.replace(/^0+(?=\d)/, "") : numero;
}

/** Identity key used by duplicate checks (unchanged for legacy all-zero numbers). */
export function normalizeNumeroNfKey(numeroNf: string | null | undefined): string {
  return (numeroNf ?? "").trim().replace(/^0+/, "");
}

export type NotaIdentidade = {
  numero_nf: string | null | undefined;
  tipo_nota: string | null | undefined;
  chave_acesso?: string | null | undefined;
  empresa_emissora?: string | null | undefined;
  cnpj_emissor?: string | null | undefined;
};

/**
 * Two invoices are the same when they share the chave_acesso, or the invoice
 * number (ignoring leading zeros) + issuer (CNPJ or unified name) + type.
 */
export function isNotaDuplicada(a: NotaIdentidade, b: NotaIdentidade): boolean {
  const chaveA = onlyDigits(a.chave_acesso);
  if (chaveA && chaveA === onlyDigits(b.chave_acesso)) return true;

  if (normalizeNumeroNfKey(a.numero_nf) !== normalizeNumeroNfKey(b.numero_nf)) return false;
  if (!(a.numero_nf ?? "").trim()) return false;
  if (normalizeTipoNota(a.tipo_nota) !== normalizeTipoNota(b.tipo_nota)) return false;

  const cnpjA = onlyDigits(a.cnpj_emissor);
  if (cnpjA && cnpjA === onlyDigits(b.cnpj_emissor)) return true;
  const empresaA = (
    normalizeEmpresaEmissora(a.empresa_emissora, a.cnpj_emissor) ?? ""
  ).toUpperCase();
  const empresaB = (
    normalizeEmpresaEmissora(b.empresa_emissora, b.cnpj_emissor) ?? ""
  ).toUpperCase();
  return Boolean(empresaA) && empresaA === empresaB;
}

/** First already-registered invoice matching the candidate, skipping `ignoreId` (the one being edited). */
export function findNotaDuplicada<T extends NotaIdentidade & { id: string }>(
  candidate: NotaIdentidade,
  existentes: T[],
  ignoreId?: string | null,
): T | null {
  return existentes.find((n) => n.id !== ignoreId && isNotaDuplicada(candidate, n)) ?? null;
}

export function buildNotaDuplicadaMessage(
  numeroNf: string | null | undefined,
  empresaEmissora: string | null | undefined,
): string {
  const empresa = (empresaEmissora ?? "").trim() || "emissora não informada";
  return `Nota Fiscal nº ${(numeroNf ?? "").trim()} (${empresa}) já está cadastrada no sistema! Não é permitido inserir notas duplicadas.`;
}

export type ImpostosNota = {
  valor_icms: number;
  valor_icms_st: number;
  valor_ipi: number;
  valor_pis: number;
  valor_cofins: number;
  valor_iss: number;
  valor_ibs: number;
  valor_cbs: number;
  valor_is: number;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Total taxes and net value (total minus taxes, never negative) of an invoice. */
export function calcularValoresNota(
  valorTotal: number,
  impostos: ImpostosNota,
): { total_impostos: number; valor_liquido: number } {
  const total_impostos = round2(
    impostos.valor_icms +
      impostos.valor_icms_st +
      impostos.valor_ipi +
      impostos.valor_pis +
      impostos.valor_cofins +
      impostos.valor_iss +
      impostos.valor_ibs +
      impostos.valor_cbs +
      impostos.valor_is,
  );
  return { total_impostos, valor_liquido: Math.max(0, round2(valorTotal - total_impostos)) };
}

const FATURAMENTO_STORAGE_MARKER = "/storage/v1/object/public/faturamento-documentos/";

/** Storage paths of every file attached to an invoice (PDF, XML, cancellation and CC-e files). */
export function collectNotaStoragePaths(
  nota: Pick<
    FaturamentoNota,
    "pdf_path" | "xml_path" | "pdf_url" | "xml_url" | "xml_cancelamento_url" | "cartas_correcao"
  >,
): string[] {
  const fromUrl = (url: string | null | undefined): string | null => {
    if (!url) return null;
    const idx = url.indexOf(FATURAMENTO_STORAGE_MARKER);
    if (idx === -1) return null;
    return decodeURIComponent(url.slice(idx + FATURAMENTO_STORAGE_MARKER.length));
  };
  const paths = new Set<string>();
  const add = (p: string | null | undefined) => {
    if (p) paths.add(p);
  };
  add(nota.pdf_path);
  add(nota.xml_path);
  add(fromUrl(nota.pdf_url));
  add(fromUrl(nota.xml_url));
  add(fromUrl(nota.xml_cancelamento_url));
  for (const carta of parseCartasCorrecao(nota.cartas_correcao)) {
    add(fromUrl(carta.pdf_url));
    add(fromUrl(carta.xml_url));
  }
  return Array.from(paths);
}
