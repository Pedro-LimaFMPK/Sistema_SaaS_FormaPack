/**
 * Monday — pedidos (porte de S1 src/lib/monday.functions.ts, parte "PEDIDOS 2026").
 * Regras puras: nome do quadro do cliente, valores das colunas e casamento das
 * colunas pelo título. A chamada à API fica em monday-pedidos.functions.ts.
 */
import { MODELS } from "@/lib/s1/pricing";
import type { PackagingRequest, RequestItem } from "@/lib/s1/requests";

/** Chaves internas das colunas (ids do quadro modelo do S1; o real é achado pelo título). */
export const PEDIDO_COLS = {
  numeroPedido: "text_mm2ym37m",
  codigoItem: "text_mm2ykckf",
  guiaOP: "text_mm2yjq6n",
  cnpj: "text_mm2ykqqm",
  dataEntrada: "date_mm363spc",
  entregaPrevista: "date_mm2y41gt",
  qtdSolicitada: "numeric_mm2ye8ag",
  qtdEntregue: "numeric_mm2yrhgb",
  valorUnitario: "numeric_mm2yescr",
  ipi: "numeric_mm2y9893",
  totalProduto: "numeric_mm2y9zqg",
  totalComIpi: "numeric_mm2yh6j3",
  enderecoEntrega: "long_text_mm2y79pd",
  email: "email_mm2y9mw2",
} as const;

export const normNome = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();

/** "RAZÃO SOCIAL - MARCA" — nome do quadro do cliente no workspace de pedidos. */
export function pedidoBoardName(client: PackagingRequest["client"]) {
  const razao = (client.name || "").trim();
  const marca = (client.nomeFantasia || "").trim() || razao;
  return `${razao || marca} - ${marca}`.toUpperCase();
}

export const nomeItemMonday = (item: RequestItem) =>
  item.nomeProduto?.trim() ||
  item.codigoItem?.trim() ||
  MODELS.find((m) => m.id === item.modelId)?.name ||
  item.modelId;

const mNum = (v: unknown): string | undefined => {
  const n =
    typeof v === "number"
      ? v
      : Number(
          String(v ?? "")
            .replace(",", ".")
            .trim(),
        );
  return v === "" || v === null || v === undefined || !Number.isFinite(n)
    ? undefined
    : String(Math.round(n * 10000) / 10000);
};
const mDate = (v?: string) => {
  const d = String(v ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? { date: d } : undefined;
};
const mText = (v?: string) => {
  const t = String(v ?? "").trim();
  return t ? t : undefined;
};

/** Valores de um item (produto) do pedido. Nunca envia vazios: o Monday apagaria valores. */
export function buildPedidoColumnValues(req: PackagingRequest, item: RequestItem) {
  const p = req.pedido;
  const qtd = Number(item.quantidadeConfirmada ?? 0);
  const unit = Number(item.valorUnitario ?? 0);
  const ipi = Number(item.ipiPercent ?? 0);
  const totalProduto = Math.round(qtd * unit * 100) / 100;
  const totalComIpi = Math.round(totalProduto * (1 + ipi / 100) * 100) / 100;
  const email = mText(req.client.email);
  const endereco = mText(req.client.enderecoEntrega || req.client.address);

  const cv: Record<string, unknown> = {
    [PEDIDO_COLS.numeroPedido]: mText(p?.numeroPedido),
    [PEDIDO_COLS.codigoItem]: mText(item.codigoItem),
    [PEDIDO_COLS.guiaOP]: mText(item.guiaOP || p?.guiaOP),
    [PEDIDO_COLS.cnpj]: mText(req.client.cnpj),
    [PEDIDO_COLS.dataEntrada]: mDate(p?.dataEntrada),
    [PEDIDO_COLS.entregaPrevista]: mDate(p?.previsaoEntrega),
    [PEDIDO_COLS.qtdSolicitada]: mNum(qtd),
    [PEDIDO_COLS.qtdEntregue]: "0",
    [PEDIDO_COLS.valorUnitario]: mNum(unit),
    [PEDIDO_COLS.totalProduto]: mNum(totalProduto),
    [PEDIDO_COLS.ipi]: mNum(ipi),
    [PEDIDO_COLS.totalComIpi]: mNum(totalComIpi),
    [PEDIDO_COLS.enderecoEntrega]: endereco ? { text: endereco } : undefined,
    [PEDIDO_COLS.email]: email ? { email, text: email } : undefined,
  };
  return Object.fromEntries(Object.entries(cv).filter(([, v]) => v !== undefined));
}

type ColMatcher = (t: string) => boolean;
const has = (t: string, ...parts: string[]) => parts.every((x) => t.includes(x));
/** Ordem importa: colunas mais específicas primeiro; cada coluna do quadro é usada uma vez. */
const COL_MATCHERS: [keyof typeof PEDIDO_COLS, ColMatcher][] = [
  ["numeroPedido", (t) => has(t, "NUMERO DO PEDIDO") || has(t, "N PEDIDO")],
  ["guiaOP", (t) => has(t, "GUIA")],
  ["totalComIpi", (t) => has(t, "TOTAL") && has(t, "IPI")],
  ["totalProduto", (t) => has(t, "TOTAL")],
  ["ipi", (t) => has(t, "IPI")],
  ["valorUnitario", (t) => has(t, "UNITARIO")],
  ["qtdSolicitada", (t) => has(t, "QTD SOLICITADA") || has(t, "SOLICITADA")],
  ["qtdEntregue", (t) => has(t, "QTD ENTREGUE")],
  ["dataEntrada", (t) => has(t, "DATA DE ENTRADA") || has(t, "ENTRADA")],
  ["enderecoEntrega", (t) => has(t, "ENDERECO")],
  ["entregaPrevista", (t) => has(t, "ENTREGA")],
  ["codigoItem", (t) => has(t, "COD") || (has(t, "ITEM") && !has(t, "NOME"))],
  ["cnpj", (t) => has(t, "CNPJ")],
  ["email", (t) => has(t, "E-MAIL") || has(t, "EMAIL")],
];

export type BoardCol = { id: string; type: string };

/** Casa as colunas do quadro do cliente pelo título. */
export function mapearColunas(colunas: { id: string; title: string; type: string }[]) {
  const map = new Map<string, BoardCol>();
  const cols = colunas.filter(
    (c) =>
      !["name", "formula", "subtasks", "mirror", "lookup"].includes(c.type) &&
      !normNome(c.title).includes("SALDO"),
  );
  const usadas = new Set<string>();
  for (const [key, match] of COL_MATCHERS) {
    const found = cols.find((c) => !usadas.has(c.id) && match(normNome(c.title)));
    if (found) {
      usadas.add(found.id);
      map.set(PEDIDO_COLS[key], { id: found.id, type: found.type });
    }
  }
  return map;
}

/** Converte "1,64" → 1.64 e "5.000,50" → 5000.5. */
export function toMondayNumber(v: unknown): string | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : undefined;
  let s = String(v ?? "").trim();
  if (!s) return undefined;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? String(n) : undefined;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function primeiroEmail(text: string): string | undefined {
  for (const part of text.split(/[;,]/)) {
    const e = part.trim();
    if (EMAIL_RE.test(e)) return e;
  }
  return undefined;
}

function formatarPorTipo(v: unknown, type: string): unknown {
  const raw = v && typeof v === "object" ? (v as Record<string, string>) : null;
  const text = raw ? (raw.text ?? raw.email ?? raw.date ?? "") : String(v ?? "");
  switch (type) {
    case "numbers":
      return toMondayNumber(text);
    case "date": {
      const d = raw?.date ?? text.slice(0, 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(d) ? { date: d } : undefined;
    }
    case "email": {
      const email = primeiroEmail(text);
      return email ? { email, text: email } : undefined;
    }
    case "long_text":
      return text ? { text } : undefined;
    default:
      return text.trim() || undefined;
  }
}

/** Troca as chaves internas pelos ids reais do quadro, no formato de cada tipo. */
export function remapearColunas(cv: Record<string, unknown>, ids: Map<string, BoardCol>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(cv)) {
    const col = ids.get(k);
    if (!col) continue;
    const f = formatarPorTipo(v, col.type);
    if (f !== undefined && f !== null && f !== "") out[col.id] = f;
  }
  return out;
}

/** Itens sem quantidade confirmada (bloqueiam PDF, salvar e Monday, como no S1). */
export function itensSemQuantidade(items: RequestItem[]): string[] {
  return items.flatMap((item, index) =>
    typeof item.quantidadeConfirmada !== "number" || item.quantidadeConfirmada <= 0
      ? [
          `Item #${index + 1} (${item.nomeProduto?.trim() || item.codigoItem?.trim() || "sem nome"})`,
        ]
      : [],
  );
}
