/**
 * Porte de S1 src/lib/clients.functions.ts sobre o cadastro v2 de clientes.
 * Mesmas regras: busca por código, razão, fantasia ou CNPJ; o cadastro mestre só
 * recebe campos vazios (dados oficiais nunca são sobrescritos).
 */
import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { exigirLogin as requireSupabaseAuth } from "@/lib/supabase/middleware";
import type { ClientData } from "./requests";
import { SELECT_CLIENTE, clientDataToRow, clientRowToData } from "./client-mapping";
import { acharPorNome } from "@/lib/cadastros/representantes";

export interface ClientRecord extends ClientData {
  id: string;
}

function rowToClient(row: Record<string, unknown>): ClientRecord {
  return { id: String(row.id ?? ""), ...clientRowToData(row) };
}

/**
 * Cadastro v2: colunas novas (S1 gravava codigo_cliente, cnpj, negociante…).
 * Representante (D-028): o id escolhido no formulário; sem id, o cadastro de
 * mesmo nome (Sara → Formapack, Plaza → Rodrigo Plaza). Nome sem cadastro fica vazio.
 */
async function clientPayload(supabase: SupabaseClient, client: ClientData) {
  const payload = clientDataToRow(client);
  if (!payload.representante_id && client.representante?.trim()) {
    const { data } = await supabase.from("representantes").select("id, nome");
    const rep = acharPorNome((data ?? []) as { id: string; nome: string }[], client.representante);
    if (rep) payload.representante_id = rep.id;
  }
  return payload;
}

export const searchClientsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { query: string }) => input)
  .handler(async ({ data, context }) => {
    const term = data.query.trim();
    const digits = term.replace(/\D/g, "");
    if (term.length < 2 && digits.length < 2) return [] as ClientRecord[];

    const searches = [
      context.supabase.from("clientes").select(SELECT_CLIENTE).eq("arquivado", false).ilike("codigo", `%${term}%`).limit(6),
      context.supabase.from("clientes").select(SELECT_CLIENTE).eq("arquivado", false).ilike("razao_social", `%${term}%`).limit(6),
      context.supabase.from("clientes").select(SELECT_CLIENTE).eq("arquivado", false).ilike("nome_fantasia", `%${term}%`).limit(6),
    ];
    if (digits.length >= 2) {
      searches.push(
        context.supabase.from("clientes").select(SELECT_CLIENTE).eq("arquivado", false).ilike("documento", `%${digits}%`).limit(6),
      );
    }

    const results = await Promise.all(searches);
    const failed = results.find((result) => result.error);
    if (failed?.error) throw new Error("Não foi possível buscar os clientes.");

    const unique = new Map<string, ClientRecord>();
    results.forEach(({ data: rows }) =>
      (rows ?? []).forEach((row) => unique.set(row.id, rowToClient(row as Record<string, unknown>))),
    );
    return [...unique.values()].slice(0, 6);
  });

export const upsertClientFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { client: ClientData }) => input)
  .handler(async ({ data, context }) => {
    const payload = await clientPayload(context.supabase, data.client);
    if (!payload.razao_social) throw new Error("Informe a Razão Social do cliente.");

    const digits = data.client.cnpj.replace(/\D/g, "");
    const lookup = digits
      ? context.supabase.from("clientes").select("id").eq("documento", digits).maybeSingle()
      : context.supabase
          .from("clientes")
          .select("id")
          .ilike("razao_social", data.client.name.trim())
          .limit(1)
          .maybeSingle();
    const { data: existing, error: lookupError } = await lookup;
    if (lookupError) throw new Error("Não foi possível verificar o cadastro do cliente.");

    const result = existing?.id
      ? await context.supabase.from("clientes").update(payload).eq("id", existing.id).select(SELECT_CLIENTE).single()
      : await context.supabase.from("clientes").insert(payload).select(SELECT_CLIENTE).single();
    if (result.error || !result.data) throw new Error("Não foi possível salvar o cliente.");
    return rowToClient(result.data as Record<string, unknown>);
  });
export const nextClientCodeFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.from("clientes").select("codigo").like("codigo", "CLI-%").order("codigo", { ascending: false }).limit(50);
    const max = (data ?? []).reduce((m: number, r: { codigo: string | null }) => { const n = Number(/^CLI-(\d+)$/.exec(r.codigo ?? "")?.[1]); return Number.isFinite(n) && n > m ? n : m; }, 0);
    return `CLI-${String(max + 1).padStart(4, "0")}`;
  });

/** Vincula o cliente ao cadastro mestre: enriquece campos vazios do cadastro existente ou cria um novo. */
export const syncClientMasterFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { client: ClientData; mode: "existente" | "novo" }) => input)
  .handler(async ({ data, context }) => {
    const payload = await clientPayload(context.supabase, data.client);
    if (!payload.razao_social) throw new Error("Informe a Razão Social do cliente.");
    const id = data.mode === "existente" ? data.client.clienteId : undefined;
    if (id) {
      const { data: row, error } = await context.supabase.from("clientes").select(SELECT_CLIENTE).eq("id", id).maybeSingle();
      if (error) throw new Error("Não foi possível ler o cadastro do cliente.");
      if (row) {
        const patch: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(payload)) {
          const cur = (row as Record<string, unknown>)[k];
          const blank = ["", "0", "nan", "null"].includes(String(cur ?? "").trim().toLowerCase());
          const vazioNovo = v === null || v === "" || (Array.isArray(v) && !v.length) || (k === "comissao_pct" && v === 0);
          if ((blank || (Array.isArray(cur) && !cur.length)) && !vazioNovo) patch[k] = v;
        }
        if (!Object.keys(patch).length) return rowToClient(row as Record<string, unknown>);
        const upd = await context.supabase.from("clientes").update(patch as never).eq("id", id).select(SELECT_CLIENTE).single();
        if (upd.error || !upd.data) throw new Error("Não foi possível atualizar o cadastro do cliente.");
        return rowToClient(upd.data as Record<string, unknown>);
      }
    }
    const ins = await context.supabase.from("clientes").insert(payload as never).select(SELECT_CLIENTE).single();
    if (ins.error || !ins.data) throw new Error(ins.error?.code === "23505" ? "Já existe um cliente cadastrado com este CNPJ. Use \"Buscar Cliente Cadastrado\"." : "Não foi possível cadastrar o cliente.");
    return rowToClient(ins.data as Record<string, unknown>);
  });

/** Cadastra (ou encontra) o cliente da SOD na base central e devolve o cliente já vinculado. */
export const linkRequestClientFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { client: ClientData }) => input)
  .handler(async ({ data, context }) => {
    const { data: linked, error } = await context.supabase.rpc("resolve_cliente_for_request", { p_client: data.client as never });
    if (error || !linked) throw new Error("Não foi possível cadastrar e vincular o cliente.");
    return linked as unknown as ClientData;
  });
