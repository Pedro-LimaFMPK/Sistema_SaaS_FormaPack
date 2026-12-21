/**
 * Porte de S1 sendRequestToMonday e updateMondayItemStatus (monday.functions.ts).
 * Login obrigatório; MONDAY_API_TOKEN lido só no servidor. Sem o token, a função
 * devolve `{ configurado: false }` com mensagem clara em vez de quebrar a tela
 * (no S1 ela lançava "Serviço indisponível." e a S.O.D. nova parecia não salvar).
 */
import { createServerFn } from "@tanstack/react-start";
import { exigirLogin } from "@/lib/supabase/middleware";
import {
  MONDAY_API,
  MONDAY_SEM_TOKEN,
  MONDAY_SOD_BOARD_PADRAO,
  PARENT_COLS,
  colunasItem,
  colunasSubitem,
  nomeItemMonday,
  nomeSubitemMonday,
  validarEnvioMonday,
  type MondaySodInput,
  type MondaySodResult,
} from "./monday-sod";
import type { MondaySubitemRef } from "./requests";

type MondayId = string | number;

async function gql<T>(token: string, query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(MONDAY_API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: token, "API-Version": "2024-01" },
    body: JSON.stringify({ query, variables }),
  });
  const json = (await res.json().catch(() => ({}))) as { data?: T; errors?: unknown; error_message?: string };
  if (!res.ok || json.errors) {
    console.error("[Monday] GraphQL error:", json.errors ?? json);
    const errs = Array.isArray(json.errors) ? (json.errors as { message?: string }[]) : [];
    const msg = errs.map((e) => e?.message).filter(Boolean).join("; ") || json.error_message;
    throw new Error(msg ? `Monday: ${msg}` : "Falha ao comunicar com o Monday.");
  }
  if (!json.data) throw new Error("Falha ao comunicar com o Monday.");
  return json.data;
}

function config() {
  const token = process.env.MONDAY_API_TOKEN;
  // O quadro não é segredo: o id do S1 é o padrão, trocável por variável.
  const boardId = process.env.MONDAY_BOARD_ID || MONDAY_SOD_BOARD_PADRAO;
  return { token, boardId };
}

export type RespostaMonday =
  | ({ configurado: true } & MondaySodResult)
  | { configurado: false; mensagem: string };

export const enviarSodMondayFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator((d: MondaySodInput) => validarEnvioMonday(d))
  .handler(async ({ data }): Promise<RespostaMonday> => {
    const { token, boardId } = config();
    if (!token) return { configurado: false, mensagem: MONDAY_SEM_TOKEN };

    const req = data.request;
    const warnings: string[] = [];
    const existingParentId = (data.mondayItemId ?? req.mondayItemId ?? "").trim();
    const existingSubs = new Map<string, string>(
      (data.mondaySubitemIds ?? req.mondaySubitemIds ?? []).map((r) => [r.itemId, r.mondaySubitemId]),
    );

    const parentCv = JSON.stringify(colunasItem(req));
    let parentId: string;
    let updated = false;
    if (existingParentId) {
      await gql(
        token,
        `mutation ($boardId: ID!, $itemId: ID!, $cv: JSON!) {
           change_multiple_column_values(board_id: $boardId, item_id: $itemId, column_values: $cv) { id }
         }`,
        { boardId, itemId: existingParentId, cv: parentCv },
      );
      parentId = existingParentId;
      updated = true;
    } else {
      const created = await gql<{ create_item: { id: MondayId } }>(
        token,
        `mutation ($boardId: ID!, $name: String!, $cv: JSON!) {
           create_item(board_id: $boardId, item_name: $name, column_values: $cv) { id }
         }`,
        { boardId, name: nomeItemMonday(req), cv: parentCv },
      );
      parentId = String(created.create_item.id);
    }

    const subitemIds: string[] = [];
    const subitemRefs: MondaySubitemRef[] = [];
    for (let i = 0; i < req.items.length; i++) {
      const item = req.items[i]!;
      const subName = nomeSubitemMonday(item, i);
      const subCv = JSON.stringify(colunasSubitem(item, req.id));
      const existingSubId = existingSubs.get(item.itemId);
      if (existingSubId) {
        try {
          await gql(
            token,
            `mutation ($itemId: ID!, $cv: JSON!) {
               change_multiple_column_values(item_id: $itemId, column_values: $cv) { id }
             }`,
            { itemId: existingSubId, cv: subCv },
          );
        } catch (e) {
          console.error(`[Monday] atualização do subitem ${i + 1} falhou:`, e);
          warnings.push(`Subitem ${i + 1}: colunas não puderam ser atualizadas automaticamente.`);
        }
        subitemIds.push(existingSubId);
        subitemRefs.push({ itemId: item.itemId, mondaySubitemId: existingSubId });
        continue;
      }
      const sub = await gql<{ create_subitem: { id: MondayId } }>(
        token,
        `mutation ($parentId: ID!, $name: String!, $cv: JSON!) {
           create_subitem(parent_item_id: $parentId, item_name: $name, column_values: $cv) { id }
         }`,
        { parentId, name: subName, cv: subCv },
      ).catch(async (e) => {
        console.error(`[Monday] subitem ${i + 1} sem colunas:`, e);
        warnings.push(`Subitem ${i + 1}: colunas não puderam ser preenchidas automaticamente.`);
        return gql<{ create_subitem: { id: MondayId } }>(
          token,
          `mutation ($parentId: ID!, $name: String!) {
             create_subitem(parent_item_id: $parentId, item_name: $name) { id }
           }`,
          { parentId, name: subName },
        );
      });
      const newId = String(sub.create_subitem.id);
      subitemIds.push(newId);
      subitemRefs.push({ itemId: item.itemId, mondaySubitemId: newId });
    }
    return { configurado: true, itemId: parentId, subitemIds, subitemRefs, warnings, updated };
  });

export const atualizarStatusMondayFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator((d: { itemId: string; status: string }) => {
    if (!d || typeof d.itemId !== "string" || typeof d.status !== "string") throw new Error("Payload inválido.");
    if (d.itemId.length > 64 || d.status.length > 64) throw new Error("Payload inválido.");
    return d;
  })
  .handler(async ({ data }): Promise<{ configurado: boolean; mensagem?: string }> => {
    const { token, boardId } = config();
    if (!token) return { configurado: false, mensagem: MONDAY_SEM_TOKEN };
    await gql(
      token,
      `mutation ($boardId: ID!, $itemId: ID!, $cv: JSON!) {
         change_multiple_column_values(board_id: $boardId, item_id: $itemId, column_values: $cv) { id }
       }`,
      { boardId, itemId: data.itemId, cv: JSON.stringify({ [PARENT_COLS.status]: { label: data.status } }) },
    );
    return { configurado: true };
  });
