/**
 * Porte de S1 src/lib/requests.functions.ts (funções de servidor da S.O.D.).
 * Mesmo comportamento; login exigido pelo middleware do sistema novo.
 * saveRequestEquipmentFn (orçamento), getPublicF8Fn (F8 pública) e deletePedidoFn (PCP)
 * dependem de funções do banco que entram nas fases de Orçamento, F8 e PCP.
 */
import { createServerFn } from "@tanstack/react-start";
import { exigirLogin as requireSupabaseAuth } from "@/lib/supabase/middleware";
import type {
  EngineeringData,
  MondayPedidoItemRef,
  MondaySubitemRef,
  PackagingRequest,
  PedidoData,
  RequestStatus,
  F8Doc,
} from "./requests";
import { f8IdCandidates } from "./f8-identifiers";
import { mergeClientMaster } from "./client-mapping";
import { validarConjugacao, instrucaoConjugada } from "./f8-conjugada";
import type { EquipmentAllocation } from "./equipamento-alocacao";

function rowToRequest(row: Record<string, unknown>): PackagingRequest {
  return {
    id: row.id as string,
    status: row.status as RequestStatus,
    client: row.client as unknown as PackagingRequest["client"],
    items: row.items as unknown as PackagingRequest["items"],
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    engineering: (row.engineering ?? undefined) as EngineeringData | undefined,
    mondayItemId: (row.monday_item_id ?? undefined) as string | undefined,
    mondaySubitemIds: (row.monday_subitem_ids ?? undefined) as MondaySubitemRef[] | undefined,
    mondayPedidoItemIds: (row.monday_pedido_item_ids ?? undefined) as
      | MondayPedidoItemRef[]
      | undefined,
    pedido: (row.pedido ?? undefined) as PedidoData | undefined,
    equipamentosAlocados: (row.equipamentos_alocados ?? []) as EquipmentAllocation[],
    f8: (row.f8 ?? undefined) as F8Doc | undefined,
    isConjugada: row.is_conjugada === true,
    tituloConjugacao: (row.titulo_conjugacao ?? undefined) as string | undefined,
    itensConjugados: (row.itens_conjugados ?? []) as PackagingRequest["itensConjugados"],
    previewMontagemUrl: (row.preview_montagem_url ?? undefined) as string | undefined,
    facaConjugadaId: (row.faca_conjugada_id ?? undefined) as string | undefined,
    semSod: (row.sem_sod ?? false) as boolean,
    origemRegistro: ((row.origem_registro as string) ?? "SOD") as PackagingRequest["origemRegistro"],
  };
}

function dbFail(scope: string, error: unknown): never {
  console.error(`[DB] ${scope}:`, error);
  throw new Error("Falha ao acessar os dados. Tente novamente.");
}

export const listRequestsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("requests")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) dbFail("listRequests", error);
    const requests = (data ?? []).map((row) => rowToRequest(row as unknown as Record<string, unknown>));
    const ids = [...new Set(requests.map((request) => request.client?.clienteId).filter((id): id is string => !!id))];
    if (!ids.length) return requests;
    const { data: clients } = await context.supabase.from("clientes").select("*").in("id", ids);
    const byId = new Map((clients ?? []).map((client) => [client.id, client as Record<string, unknown>]));
    return requests.map((request) => {
      const row = request.client?.clienteId ? byId.get(request.client.clienteId) : undefined;
      return row ? { ...request, client: mergeClientMaster(request.client, row) } : request;
    });
  });

export const getRequestFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("requests")
      .select("*")
      .eq("id", data.id)
      .single();
    if (error) dbFail("getRequest", error);
    if (!row) throw new Error("Solicitação não encontrada");
    const request = rowToRequest(row as unknown as Record<string, unknown>);
    const clienteId = request.client?.clienteId;
    if (!clienteId) return request;
    const { data: client } = await context.supabase
      .from("clientes")
      .select("*")
      .eq("id", clienteId)
      .maybeSingle();
    return client
      ? { ...request, client: mergeClientMaster(request.client, client as Record<string, unknown>) }
      : request;
  });

export const saveRequestEquipmentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { requestId: string; itemId: string; allocations: EquipmentAllocation[] }) => input)
  .handler(async ({ data, context }) => {
    if (!data.requestId || !data.itemId || !Array.isArray(data.allocations) || data.allocations.length > 500) {
      throw new Error("Alocações de equipamentos inválidas.");
    }
    const valid = data.allocations.every(allocation =>
      allocation.itemId === data.itemId && allocation.componentId && allocation.etapa &&
      allocation.equipamentoId && allocation.equipamentoNome &&
      Number.isFinite(allocation.custoHora) && allocation.custoHora >= 0 &&
      (allocation.produtividadeHora == null || Number.isFinite(allocation.produtividadeHora)));
    if (!valid) throw new Error("Revise as alocações antes de salvar.");

    const equipmentIds = [...new Set(data.allocations.map(allocation => allocation.equipamentoId))];
    if (equipmentIds.length) {
      const { data: active, error: equipmentError } = await context.supabase
        .from("equipamentos").select("id").eq("ativo", true).in("id", equipmentIds);
      if (equipmentError) dbFail("validateBudgetEquipment", equipmentError);
      if ((active ?? []).length !== equipmentIds.length) throw new Error("Um equipamento foi desativado. Selecione outra máquina ativa.");
    }

    const { data: saved, error } = await context.supabase.rpc("save_request_equipamentos", {
      p_request_id: data.requestId,
      p_item_id: data.itemId,
      p_allocations: data.allocations as any,
    });
    if (error) dbFail("saveBudgetEquipment", error);
    return { ok: true, equipamentosAlocados: (saved ?? []) as unknown as EquipmentAllocation[] };
  });

export const saveRequestFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { request: PackagingRequest }) => input)
  .handler(async ({ data, context }) => {
    const { request } = data;
    if (request.isConjugada) {
      const { data: faca } = await context.supabase.from("facas").select("total_poses").eq("id", request.facaConjugadaId ?? "").maybeSingle();
      const invalid = validarConjugacao(request.itensConjugados ?? [], faca?.total_poses ?? null);
      if (invalid) throw new Error(invalid);
      if (!request.client.clienteId) throw new Error("Selecione um cliente cadastrado.");
    }
    const payload = {
      id: request.id,
      status: request.status,
      client: request.client,
      items: request.items,
      created_at: request.createdAt,
      updated_at: request.updatedAt,
      engineering: request.engineering ?? null,
      monday_item_id: request.mondayItemId ?? null,
      monday_subitem_ids: request.mondaySubitemIds ?? null,
      monday_pedido_item_ids: request.mondayPedidoItemIds ?? null,
      pedido: request.pedido ?? null,
      // Alocações são gravadas somente pela operação granular saveRequestEquipmentFn.
      sem_sod: request.semSod ?? false,
      origem_registro: request.origemRegistro ?? "SOD",
      ...(request.isConjugada ? {
        is_conjugada: true,
        titulo_conjugacao: request.tituloConjugacao,
        itens_conjugados: request.itensConjugados,
        preview_montagem_url: request.previewMontagemUrl ?? null,
        faca_conjugada_id: request.facaConjugadaId,
        ...(request.f8 ? { f8: request.f8 } : {}),
      } : {}),
    } as unknown as Record<string, unknown>;
    const { data: saved, error } = await context.supabase.from("requests").upsert(payload as any).select("pedido, items").single();
    if (error) dbFail("saveRequest", error);
    // Número do pedido e Guias O.P. são gerados pelo banco (trigger) — devolve para o cliente.
    return { ok: true, pedido: (saved?.pedido ?? null) as unknown as PackagingRequest["pedido"] | null, items: (saved?.items ?? request.items) as unknown as PackagingRequest["items"] };
  });

export const updateRequestStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; status: RequestStatus }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("requests")
      .update({ status: data.status })
      .eq("id", data.id);
    if (error) dbFail("updateStatus", error);
    return { ok: true };
  });

export const updateRequestEngineeringFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; engineering: EngineeringData }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("requests")
      .update({ engineering: data.engineering as any })
      .eq("id", data.id);
    if (error) dbFail("updateEngineering", error);
    return { ok: true };
  });

export const updateRequestMondayItemIdFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; mondayItemId: string }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("requests")
      .update({ monday_item_id: data.mondayItemId })
      .eq("id", data.id);
    if (error) dbFail("updateMondayItemId", error);
    return { ok: true };
  });

export const updateRequestMondaySubitemIdsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; mondaySubitemIds: MondaySubitemRef[] }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("requests")
      .update({ monday_subitem_ids: data.mondaySubitemIds as any })
      .eq("id", data.id);
    if (error) dbFail("updateMondaySubitemIds", error);
    return { ok: true };
  });

export const updateRequestMondayPedidoItemIdsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; mondayPedidoItemIds: MondayPedidoItemRef[] }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("requests")
      .update({ monday_pedido_item_ids: data.mondayPedidoItemIds as any })
      .eq("id", data.id);
    if (error) dbFail("updateMondayPedidoItemIds", error);
    return { ok: true };
  });



export const deleteRequestFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("requests").delete().eq("id", data.id);
    if (error) dbFail("deleteRequest", error);
    return { ok: true };
  });

/** Salva o documento completo da Ficha F8 (componentes + formulários). */
export const updateRequestF8Fn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; f8: F8Doc; statusF8?: string }) => input)
  .handler(async ({ data, context }) => {
    const { data: existing, error: readError } = await context.supabase.from("requests").select("is_conjugada,itens_conjugados").eq("id", data.id).single();
    if (readError) dbFail("readF8", readError);
    if (existing.is_conjugada) {
      const instruction = instrucaoConjugada(existing.itens_conjugados as unknown as NonNullable<PackagingRequest["itensConjugados"]>);
      data.f8 = { ...data.f8, forms: Object.fromEntries(Object.entries(data.f8.forms).map(([key, form]) => [key, { ...form, observacoesGerais: [instruction, ...String(form.observacoesGerais ?? "").split("\n").filter((line) => !line.startsWith("CONJUGADO -"))].join("\n") }])) };
    }
    const patch: Record<string, unknown> = {
      f8: { ...data.f8, statusF8: data.statusF8 ?? data.f8.statusF8 } as any,
      updated_at: new Date().toISOString(),
      ...(existing.is_conjugada ? { preview_montagem_url: Object.values(data.f8.forms)[0]?.artAssetPath || null } : {}),
    };
    const { error } = await context.supabase
      .from("requests")
      .update(patch as any)
      .eq("id", data.id);
    if (error) {
      console.error("[DB] updateRequestF8:", error);
      throw new Error(error.message);
    }
    return { ok: true };
  });

/**
 * Leitura pública e enxuta da F8 para o Visualizador de Chão de Fábrica
 * (`/f8-view/:id`). Sem autenticação: exige conhecer o ID da SOD.
 * Retorna apenas dados de conferência e URLs assinadas das artes.
 */
export const getPublicF8Fn = createServerFn({ method: "POST" })
  .inputValidator((input: { id: string; item?: number; component?: number }) => {
    if (!input?.id || input.id.length > 120 || !f8IdCandidates(input.id).length) throw new Error("Código de ficha inválido.");
    for (const index of [input.item, input.component]) {
      if (index !== undefined && (!Number.isInteger(index) || index < 0)) throw new Error("Componente inválido.");
    }
    return input;
  })
  .handler(async ({ data }) => {
    const { createClient } = await import("@supabase/supabase-js");
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
    const url = process.env["SUPABASE_URL"];
    if (!key || !url) throw new Error("Visualização de produção temporariamente indisponível.");
    const publicClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      } },
    });
    const { data: projection, error } = await publicClient.rpc("lookup_public_f8", { p_ids: f8IdCandidates(data.id) });
    if (error) {
      console.error("[DB] getPublicF8:", error);
      throw new Error("Falha ao carregar a ficha.");
    }
    if (!projection) throw new Error("Ficha não encontrada.");
    const row = projection as { id: string; client: { name?: string }; items: Array<{ nomeProduto?: string }>; f8: F8Doc };

    const client = (row.client ?? {}) as { name?: string; nomeFantasia?: string };
    const f8 = (row.f8 ?? null) as F8Doc | null;
    const items = (row.items ?? []) as Array<{ nomeProduto?: string }>;
    // Privileged signing is limited to asset paths in the public production projection.
    const { supabaseAdmin } = await import("@/lib/supabase/admin.server");

    async function sign(path?: string | null) {
      if (!path) return null;
      const bucket = path.startsWith("engineering/") ? "request-files" : "system-assets";
      const { data: signed } = await supabaseAdmin.storage
        .from(bucket)
        .createSignedUrl(path, 60 * 60 * 12);
      return signed?.signedUrl ?? null;
    }

    // Árvore produto → componentes (com fallback para o formato antigo).
    const produtos =
      f8?.produtos?.length
        ? f8.produtos
        : [
            {
              itemId: "produto-1",
              nome: items[0]?.nomeProduto || "Produto",
              comps: f8?.componentes?.length ? f8.componentes : ["Principal"],
            },
          ];

    // Filtro granular vindo do QR Code (?item=&component=).
    const itemIdx = Number.isInteger(data.item) ? (data.item as number) : null;
    const compIdx = Number.isInteger(data.component) ? (data.component as number) : null;
    const produtoAtivo = itemIdx !== null ? produtos[itemIdx] : undefined;
    if (itemIdx !== null && !produtoAtivo) throw new Error("Produto não encontrado na ficha.");
    const alvo = produtoAtivo ?? produtos[0];
    if (!alvo) throw new Error("Ficha sem componentes.");
    if (compIdx !== null && !alvo.comps[compIdx]) throw new Error("Componente não encontrado na ficha.");
    const compsAlvo =
      compIdx !== null && alvo.comps[compIdx]
        ? [alvo.comps[compIdx]]
        : alvo.comps;

    function formOf(itemId: string, comp: string) {
      const forms = (f8?.forms ?? {}) as Record<string, Record<string, string | undefined>>;
      return forms[`${itemId}::${comp}`] ?? forms[comp] ?? {};
    }

    const componentes = await Promise.all(
      compsAlvo.map(async (nome) => {
        const f = formOf(alvo.itemId, nome);
        return {
          nome,
          codigoFaca: f.codigoFaca ?? "",
          substratoReal: f.substratoReal ?? "",
          tipoImpressao: f.tipoImpressao ?? "",
          ladosImpressao: f.ladosImpressao ?? "",
          frenteUrl: await sign(f.artAssetPath),
          versoUrl: await sign(f.artVersoPath),
          suporteUrl: await sign(f.artSuportePath),
          ferramentalUrl: await sign(f.ferramentalPath),
          desenhoUrl: await sign(f.desenhoTecnicoPath),
        };
      }),
    );

    const primeiro = formOf(alvo.itemId, compsAlvo[0] ?? alvo.comps[0] ?? "Principal");
    return {
      id: row.id as string,
      cliente: String(client.nomeFantasia || client.name || ""),
      produto: primeiro.produto || alvo.nome || items[0]?.nomeProduto || "",
      codigoFaca: primeiro.codigoFaca ?? "",
      statusProducao: primeiro.statusProducao ?? "",
      componentes,
    };
  });

/** Exclui o pedido e, em cascata, as Ordens de Produção (subelementos e anexos) do PCP.
 * Pedidos criados direto no módulo são apagados; pedidos vindos de uma SOD só perdem os dados de pedido. */
export const deletePedidoFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => {
    if (!input?.id || input.id.length > 120) throw new Error("Pedido inválido.");
    return input;
  })
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: row, error } = await sb.from("requests").select("id, origem_registro").eq("id", data.id).maybeSingle();
    if (error) dbFail("deletePedido", error);
    if (!row) throw new Error("Pedido não encontrado.");
    const { data: anexos } = await sb.from("op_anexos").select("path").eq("request_id", data.id);
    const paths = (anexos ?? []).map((a) => a.path).filter(Boolean);
    if (paths.length) await sb.storage.from("request-files").remove(paths);
    await sb.from("op_anexos").delete().eq("request_id", data.id);
    await sb.from("op_subelementos").delete().eq("request_id", data.id);
    if (row.origem_registro === "PEDIDO") {
      const { error: delErr } = await sb.from("requests").delete().eq("id", data.id);
      if (delErr) dbFail("deletePedido", delErr);
    } else {
      const { error: upErr } = await sb.from("requests").update({ pedido: null, monday_pedido_item_ids: null }).eq("id", data.id);
      if (upErr) dbFail("deletePedido", upErr);
    }
    return { ok: true };
  });

/** Operações granulares sobre UMA embalagem do array `items` — atômicas no banco,
 * evitando sobrescrever alterações simultâneas de outros usuários. */
type ItemsOut = PackagingRequest["items"];
export const patchRequestItemFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { requestId: string; itemId: string; patch: Record<string, unknown> }) => {
    if (!d?.requestId || !d.itemId || typeof d.patch !== "object") throw new Error("Payload inválido.");
    const { itemId: _ignored, ...patch } = d.patch;
    return { ...d, patch };
  })
  .handler(async ({ data, context }) => {
    const { data: items, error } = await context.supabase.rpc("patch_request_item", { p_request_id: data.requestId, p_item_id: data.itemId, p_patch: data.patch as any });
    if (error) dbFail("patchRequestItem", error);
    return items as unknown as ItemsOut;
  });

export const removeRequestItemFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { requestId: string; itemId: string }) => d)
  .handler(async ({ data, context }) => {
    const { data: items, error } = await context.supabase.rpc("remove_request_item", { p_request_id: data.requestId, p_item_id: data.itemId });
    if (error) dbFail("removeRequestItem", error);
    return items as unknown as ItemsOut;
  });

export const insertRequestItemAfterFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { requestId: string; afterItemId: string; item: Record<string, unknown> }) => d)
  .handler(async ({ data, context }) => {
    const { data: items, error } = await context.supabase.rpc("insert_request_item_after", { p_request_id: data.requestId, p_after_item_id: data.afterItemId, p_item: data.item as any });
    if (error) dbFail("insertRequestItem", error);
    return items as unknown as ItemsOut;
  });

export const reorderRequestItemsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { requestId: string; order: string[] }) => d)
  .handler(async ({ data, context }) => {
    const { data: items, error } = await context.supabase.rpc("reorder_request_items", { p_request_id: data.requestId, p_order: data.order });
    if (error) dbFail("reorderRequestItems", error);
    return items as unknown as ItemsOut;
  });
