/**
 * Porte de S2 src/routes/api/public/solicitacoes-entrega.ts (robô do Apps Script).
 * Mesmos campos, mesmo formato de resposta. Validação sem zod (mesmas regras do
 * esquema original) e token comparado em tempo constante.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { STATUS_PREVISAO, normalizarStatus } from "./logistica";

const TEXTOS = [
  "order_code",
  "invoice_number",
  "city",
  "state",
  "address",
  "contact",
  "phone",
  "carrier",
  "delivery_date",
  "cargo_segment",
  "delivery_window",
  "status",
  "notes",
] as const;

export type LinhaSolicitacao = {
  client_name: string;
  order_code: string | null;
  invoice_number: string | null;
  city: string | null;
  state: string | null;
  address: string | null;
  contact: string | null;
  phone: string | null;
  carrier: string | null;
  volumes: number | null;
  delivery_date: string | null;
  cargo_segment: string | null;
  delivery_window: string | null;
  notes: string | null;
  status: string;
};

export type Problema = { path: (string | number)[]; message: string };

/** Máximo de linhas por chamada (o S2 não limitava; evita carga abusiva). */
export const MAX_ITENS = 500;

/**
 * Compara o token recebido com o esperado em tempo constante. Sem token
 * configurado no servidor, nenhuma chamada é aceita (sem valor padrão).
 */
export function tokenValido(esperado: string | undefined, recebido: string | null): boolean {
  if (!esperado) return false;
  const a = createHash("sha256")
    .update(recebido ?? "")
    .digest();
  const b = createHash("sha256").update(esperado).digest();
  return timingSafeEqual(a, b) && (recebido ?? "").length === esperado.length;
}

function validarLinha(
  raw: unknown,
  base: (string | number)[],
  problemas: Problema[],
): LinhaSolicitacao | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    problemas.push({ path: base, message: "Esperado um objeto." });
    return null;
  }
  const r = raw as Record<string, unknown>;
  const ini = problemas.length;
  if (typeof r.client_name !== "string" || r.client_name.length < 1) {
    problemas.push({ path: [...base, "client_name"], message: "client_name é obrigatório." });
  }
  for (const k of TEXTOS) {
    const v = r[k];
    if (v != null && typeof v !== "string")
      problemas.push({ path: [...base, k], message: `${k} deve ser texto.` });
  }
  const vol = r.volumes;
  if (vol != null && !(typeof vol === "number" && Number.isInteger(vol))) {
    problemas.push({ path: [...base, "volumes"], message: "volumes deve ser número inteiro." });
  }
  if (problemas.length > ini) return null;
  const t = (k: (typeof TEXTOS)[number]) => (r[k] as string | null | undefined) ?? null;
  return {
    client_name: r.client_name as string,
    order_code: t("order_code"),
    invoice_number: t("invoice_number"),
    city: t("city"),
    state: t("state"),
    address: t("address"),
    contact: t("contact"),
    phone: t("phone"),
    carrier: t("carrier"),
    volumes: (vol as number | null | undefined) ?? null,
    delivery_date: t("delivery_date"),
    cargo_segment: t("cargo_segment"),
    delivery_window: t("delivery_window"),
    notes: t("notes"),
    status: normalizarStatus(t("status")) || STATUS_PREVISAO,
  };
}

/** Aceita um objeto ou `{ items: [...] }` com ao menos um item. */
export function validarCorpo(
  raw: unknown,
): { ok: true; linhas: LinhaSolicitacao[] } | { ok: false; problemas: Problema[] } {
  const problemas: Problema[] = [];
  if (raw && typeof raw === "object" && !Array.isArray(raw) && "items" in raw) {
    const items = (raw as { items: unknown }).items;
    if (!Array.isArray(items) || items.length < 1) {
      return { ok: false, problemas: [{ path: ["items"], message: "items deve ter ao menos 1." }] };
    }
    if (items.length > MAX_ITENS) {
      return {
        ok: false,
        problemas: [{ path: ["items"], message: `No máximo ${MAX_ITENS} itens por chamada.` }],
      };
    }
    const linhas = items.map((it, i) => validarLinha(it, ["items", i], problemas));
    return problemas.length
      ? { ok: false, problemas }
      : { ok: true, linhas: linhas as LinhaSolicitacao[] };
  }
  const linha = validarLinha(raw, [], problemas);
  return linha ? { ok: true, linhas: [linha] } : { ok: false, problemas };
}
