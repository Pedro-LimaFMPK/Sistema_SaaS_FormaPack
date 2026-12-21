// =============================================================================
// TV do PCP — Chão de Fábrica (porte de fetchTvDashboardItems do S1).
// Lê os quadros ativos do workspace PCP no Monday e mostra os itens liberados
// na coluna "TV" com status de produção ativo.
// Mudança de segurança: no S1 a função não pedia login; aqui exige login e
// acesso ao módulo Produção (plano §4). Sem MONDAY_API_TOKEN, avisa na tela.
// =============================================================================

import { createServerFn } from "@tanstack/react-start";
import { exigirLogin } from "@/lib/supabase/middleware";

export interface TvDashboardItem {
  id: string;
  pedido: string;
  cliente: string;
  produto: string;
  quantidade: string;
  status: string;
  urgente: boolean;
  /** ISO yyyy-mm-dd quando disponível */
  dataEntrega: string | null;
}

export interface TvDashboardResposta {
  itens: TvDashboardItem[];
  aviso: string | null;
}

const MONDAY_API = "https://api.monday.com/v2";
const WORKSPACE_PADRAO = "10174184";
const BOARD_BATCH_SIZE = 5;

function normalize(s: string) {
  return (s || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** Título de coluna sem acentos, sem pontuação, espaços colapsados. */
function normTitle(s: string) {
  return normalize(s).replace(/[.\-_/]/g, " ").replace(/\s+/g, " ").trim();
}

const TV_RELEASED_VALUES = ["liberado", "v", "true", "sim", "ok", "liberada"];
const TV_ALERT_STATUSES = ["parado", "urgente", "atrasado"];
const TV_INACTIVE_STATUSES = [
  "",
  "concluido",
  "concluida",
  "finalizado",
  "finalizada",
  "entregue",
  "cancelado",
  "cancelada",
  "faturado",
];

/** Primeira data (ISO ou dd/mm/aaaa) do texto/valor de uma coluna do Monday. */
export function extractDate(text: string | null | undefined, value?: string | null): string | null {
  for (const c of [text, value]) {
    if (!c) continue;
    const iso = c.match(/\d{4}-\d{2}-\d{2}/);
    if (iso) return iso[0];
    const br = c.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  }
  return null;
}

/** Cliente, produto e O.P. a partir do nome do quadro ("O.P. - CLIENTE - PRODUTO"). */
export function partesDoQuadro(boardName: string) {
  const parts = (boardName || "")
    .trim()
    .split(/\s+-\s+|\s-\s/)
    .map((p) => p.trim())
    .filter(Boolean);
  return {
    cliente: (parts.length >= 3 ? parts[1] : parts[0]) || "—",
    produto: (parts.length >= 3 ? parts.slice(2).join(" - ") : parts.slice(1).join(" - ")) || "—",
    op: parts.length >= 3 ? parts[0]! : "",
  };
}

export type ColunaMonday = { text: string | null; value?: string | null; column?: { title?: string | null } | null };

/** Converte um item do Monday em linha da TV, ou null se não deve aparecer. */
export function itemTv(
  board: { id: string; name: string },
  it: { id: string; name: string; column_values: ColunaMonday[] },
): TvDashboardItem | null {
  const quadro = partesDoQuadro(board.name);
  const cols = (it.column_values ?? []).map((c) => ({
    title: normTitle(c.column?.title ?? ""),
    text: (c.text ?? "").trim(),
    value: c.value ?? null,
  }));
  const find = (matchers: string[]): string => {
    for (const m of matchers) {
      const hit = cols.find((c) => c.title && c.title.includes(m));
      if (hit && hit.text) return hit.text;
    }
    return "";
  };
  if (!TV_RELEASED_VALUES.includes(normalize(find(["tv"])))) return null;
  const status = find(["status producao", "status de producao", "status"]);
  const statusNorm = normalize(status);
  if (TV_INACTIVE_STATUSES.includes(statusNorm)) return null;
  const pedidoBase = find(["o p", "op", "ordem", "pedido"]) || quadro.op || it.name || "—";
  const entregaCol = cols.find((c) => c.title.includes("entrega") || c.title.includes("data"));
  return {
    id: `${board.id}-${it.id}`,
    pedido: pedidoBase.startsWith("#") ? pedidoBase : `#${pedidoBase}`,
    cliente: quadro.cliente,
    produto: it.name || quadro.produto || "—",
    quantidade: find(["tiragem", "qtd", "quantidade"]) || "—",
    status,
    urgente: TV_ALERT_STATUSES.includes(statusNorm),
    dataEntrega: entregaCol ? extractDate(entregaCol.text, entregaCol.value) : null,
  };
}

async function gql<T>(token: string, query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(MONDAY_API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: token, "API-Version": "2024-01" },
    body: JSON.stringify({ query, variables }),
  });
  const json = (await res.json()) as { data?: T; errors?: unknown };
  if (!res.ok || json.errors || !json.data) {
    console.error("[Monday] GraphQL:", json.errors ?? res.status);
    throw new Error("Falha ao comunicar com o Monday.");
  }
  return json.data;
}

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export const fetchTvDashboardItems = createServerFn({ method: "GET" })
  .middleware([exigirLogin])
  .handler(async ({ context }): Promise<TvDashboardResposta> => {
    const { data: pode, error } = await context.supabase.rpc("pode_acessar_modulo", { _modulo: "producao" });
    if (error || pode !== true) throw new Error("Sem acesso ao módulo Produção.");

    const token = process.env["MONDAY_API_TOKEN"];
    const workspaceId = process.env["MONDAY_PCP_WORKSPACE_ID"] || WORKSPACE_PADRAO;
    if (!token) {
      return { itens: [], aviso: "Integração com o Monday não configurada (MONDAY_API_TOKEN)." };
    }

    let boards: Array<{ id: string; name: string }> = [];
    try {
      const list = await gql<{ boards: Array<{ id: string; name: string }> }>(
        token,
        `query ($workspaceId: [ID!]) { boards(workspace_ids: $workspaceId, state: active, limit: 100) { id name } }`,
        { workspaceId: [workspaceId] },
      );
      boards = (list.boards ?? []).filter((b) => !normalize(b.name).startsWith("subelementos de"));
    } catch (e) {
      console.warn("[Monday] falha ao listar quadros do workspace PCP:", e);
      return { itens: [], aviso: "Não foi possível ler os quadros do Monday agora." };
    }

    const rows: TvDashboardItem[] = [];
    for (const batch of chunk(boards, BOARD_BATCH_SIZE)) {
      try {
        const data = await gql<{
          boards: Array<{
            id: string;
            name: string;
            items_page: { items: Array<{ id: string; name: string; column_values: ColunaMonday[] }> };
          }>;
        }>(
          token,
          `query ($ids: [ID!]) {
             boards(ids: $ids) { id name items_page(limit: 50) { items { id name column_values { id text value type column { title } } } } }
           }`,
          { ids: batch.map((b) => b.id) },
        );
        for (const board of data.boards ?? []) {
          for (const it of board.items_page?.items ?? []) {
            const row = itemTv(board, it);
            if (row) rows.push(row);
          }
        }
      } catch (e) {
        console.warn("[Monday] lote de quadros ignorado:", e);
      }
    }
    return { itens: rows, aviso: null };
  });
