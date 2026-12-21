/**
 * Envio do pedido ao Monday (porte de S1 sendPedidoToMonday): um item por
 * produto no quadro do cliente, no workspace de pedidos; o quadro é criado a
 * partir do quadro modelo quando não existe. O token só é lido no servidor.
 */
import { createServerFn } from "@tanstack/react-start";
import { exigirLogin } from "@/lib/supabase/middleware";
import type { MondayPedidoItemRef, PackagingRequest } from "@/lib/s1/requests";
import {
  buildPedidoColumnValues,
  itensSemQuantidade,
  mapearColunas,
  nomeItemMonday,
  normNome,
  pedidoBoardName,
  remapearColunas,
} from "./monday-pedidos";

const MONDAY_API = "https://api.monday.com/v2";
/** Ids do S1 (não são segredos); podem ser trocados pelas variáveis. */
const WORKSPACE_PADRAO = "15284511";
const QUADRO_MODELO_PADRAO = "18425483124";

export interface ResultadoMondayPedido {
  itemRefs: MondayPedidoItemRef[];
  created: number;
  updated: number;
  warnings: string[];
  boardId: string;
  boardName: string;
  createdBoard: boolean;
}

type MondayId = string | number;

function tokenMonday(): string {
  const token = process.env.MONDAY_API_TOKEN;
  if (!token)
    throw new Error(
      "Integração com o Monday não configurada: falta a variável MONDAY_API_TOKEN no servidor. Fale com o administrador.",
    );
  return token;
}

async function gql<T>(token: string, query: string, variables: Record<string, unknown>) {
  const res = await fetch(MONDAY_API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: token, "API-Version": "2024-01" },
    body: JSON.stringify({ query, variables }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    data?: T;
    errors?: { message?: string }[];
    error_message?: string;
  };
  if (!res.ok || json.errors) {
    console.error("[Monday] erro GraphQL:", json.errors ?? json);
    const msg =
      (Array.isArray(json.errors) ? json.errors : [])
        .map((e) => e?.message)
        .filter(Boolean)
        .join("; ") || json.error_message;
    throw new Error(msg ? `Monday: ${msg}` : "Falha ao comunicar com o Monday.");
  }
  if (!json.data) throw new Error("Falha ao comunicar com o Monday.");
  return json.data;
}

async function quadroDoCliente(token: string, req: PackagingRequest) {
  const workspace = process.env.MONDAY_PEDIDOS_WORKSPACE_ID || WORKSPACE_PADRAO;
  const modelo = process.env.MONDAY_PEDIDOS_TEMPLATE_BOARD_ID || QUADRO_MODELO_PADRAO;
  const boardName = pedidoBoardName(req.client);
  const alvo = normNome(boardName);
  const razao = normNome(req.client.name || "");
  let reserva: string | null = null;
  for (let page = 1; page <= 20; page++) {
    const res = await gql<{ boards: { id: MondayId; name: string }[] }>(
      token,
      `query ($ws: [ID!], $page: Int!) { boards(workspace_ids: $ws, limit: 200, page: $page, state: active) { id name } }`,
      { ws: [workspace], page },
    );
    for (const b of res.boards) {
      const n = normNome(b.name);
      if (n.startsWith("SUBELEMENTOS DE")) continue;
      if (n === alvo) return { boardId: String(b.id), boardName: b.name, createdBoard: false };
      if (!reserva && razao && n.startsWith(`${razao} - `)) reserva = String(b.id);
    }
    if (res.boards.length < 200) break;
  }
  if (reserva) return { boardId: reserva, boardName, createdBoard: false };
  const dup = await gql<{ duplicate_board: { board: { id: MondayId } } }>(
    token,
    `mutation ($id: ID!, $name: String!, $ws: ID!) {
       duplicate_board(board_id: $id, duplicate_type: duplicate_board_with_structure, board_name: $name, workspace_id: $ws, keep_subscribers: false) { board { id } }
     }`,
    { id: modelo, name: boardName, ws: workspace },
  );
  return { boardId: String(dup.duplicate_board.board.id), boardName, createdBoard: true };
}

export const enviarPedidoMondayFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator(
    (d: { request: PackagingRequest; mondayPedidoItemIds?: MondayPedidoItemRef[] }) => {
      if (!d || typeof d !== "object" || !d.request) throw new Error("Pedido inválido.");
      const req = d.request;
      if (!Array.isArray(req.items) || req.items.length === 0 || req.items.length > 50)
        throw new Error("Quantidade de itens inválida (1 a 50).");
      if (!req.pedido?.numeroPedido?.trim())
        throw new Error("Salve o pedido antes de sincronizar: o número é gerado ao salvar.");
      const faltando = itensSemQuantidade(req.items);
      if (faltando.length)
        throw new Error(`Informe uma Quantidade maior que zero para: ${faltando.join(", ")}.`);
      return d;
    },
  )
  .handler(async ({ data }): Promise<ResultadoMondayPedido> => {
    const token = tokenMonday();
    const req = data.request;
    const warnings: string[] = [];
    const { boardId, boardName, createdBoard } = await quadroDoCliente(token, req);
    const colRes = await gql<{
      boards: { columns: { id: string; title: string; type: string }[] }[];
    }>(token, `query ($id: [ID!]) { boards(ids: $id) { columns { id title type } } }`, {
      id: [boardId],
    });
    const colIds = mapearColunas(colRes.boards[0]?.columns ?? []);
    if (colIds.size === 0)
      throw new Error(`Nenhuma coluna reconhecida no quadro "${boardName}" do Monday.`);
    const mesmoQuadro = req.pedido?.mondayBoardId === boardId;
    const existentes = new Map<string, string>(
      mesmoQuadro
        ? (data.mondayPedidoItemIds ?? req.mondayPedidoItemIds ?? []).map((r) => [
            r.itemId,
            r.mondayItemId,
          ])
        : [],
    );

    const itemRefs: MondayPedidoItemRef[] = [];
    let created = 0;
    let updated = 0;
    for (let i = 0; i < req.items.length; i++) {
      const item = req.items[i]!;
      const name = nomeItemMonday(item);
      const cv = JSON.stringify(remapearColunas(buildPedidoColumnValues(req, item), colIds));
      const existente = existentes.get(item.itemId);
      if (existente) {
        try {
          await gql(
            token,
            `mutation ($boardId: ID!, $itemId: ID!, $cv: JSON!) {
               change_multiple_column_values(board_id: $boardId, item_id: $itemId, column_values: $cv, create_labels_if_missing: true) { id }
             }`,
            { boardId, itemId: existente, cv },
          );
          updated++;
          itemRefs.push({ itemId: item.itemId, mondayItemId: existente });
          continue;
        } catch (e) {
          console.error(`[Monday/Pedidos] atualização do item ${i + 1} falhou, recriando:`, e);
        }
      }
      const res = await gql<{ create_item: { id: MondayId } }>(
        token,
        `mutation ($boardId: ID!, $name: String!, $cv: JSON!) {
           create_item(board_id: $boardId, item_name: $name, column_values: $cv, create_labels_if_missing: true) { id }
         }`,
        { boardId, name, cv },
      ).catch((e) => {
        throw new Error(
          `Monday recusou o item ${i + 1} (${name}): ${e instanceof Error ? e.message : String(e)}`,
        );
      });
      itemRefs.push({ itemId: item.itemId, mondayItemId: String(res.create_item.id) });
      created++;
    }
    return { itemRefs, created, updated, warnings, boardId, boardName, createdBoard };
  });
