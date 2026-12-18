/**
 * Porte de S1 src/lib/op-subelementos.functions.ts (Ordens de Produção do PCP).
 * Mesmo comportamento; login exigido e acesso pelo RLS do usuário
 * (lê quem trabalha com S.O.D.; grava quem tem Produção).
 */
import { createServerFn } from "@tanstack/react-start";
import { exigirLogin as requireSupabaseAuth } from "@/lib/supabase/middleware";

export const SUB_STATUSES = ["PENDENTE", "ESTOQUE", "SOLICITADO", "CONFERIDO"] as const;
export type SubStatus = (typeof SUB_STATUSES)[number];
export const SUB_TIPOS = ["materia_prima", "ferramental", "tinta", "acabamento", "checklist"] as const;
export type SubTipo = (typeof SUB_TIPOS)[number];

export interface Subelemento {
  id: string;
  op_id: string;
  ordem: number;
  nome: string;
  tipo: SubTipo;
  status: SubStatus;
  data_solicitacao: string | null;
  data_prevista: string | null;
  data_chegada: string | null;
  conferencia: boolean;
  conferido_por: string | null;
  observacao: string | null;
  numero_os: string | null;
}

export interface OrdemProducao {
  opId: string;
  requestId: string;
  numeroPedido: string;
  guiaOP: string;
  cliente: string;
  produto: string;
  componente: string;
  previsaoEntrega: string;
  statusPedido: string;
  hasF8: boolean;
  /** Item (produto) do pedido ao qual a OP pertence. */
  itemId: string;
  /** Pedido derivado de uma SOD comercial (tem Ficha de SOD). */
  hasSod: boolean;
}

/** OP = um componente da F8 de um pedido confirmado (requestId::componente). */
export const opIdOf = (requestId: string, comp: string) => `${requestId}::${comp}`;

type Row = {
  id: string;
  client: Record<string, string> | null;
  items: { itemId?: string; nomeProduto?: string; guiaOP?: string }[] | null;
  origem_registro?: string | null;
  sem_sod?: boolean | null;
  pedido: Record<string, string> | null;
  f8: {
    componentes?: string[];
    produtos?: { itemId: string; nome: string; comps: string[] }[];
    forms?: Record<string, Record<string, unknown>>;
  } | null;
};

function falha(scope: string, error: unknown): never {
  console.error(`[PCP] ${scope}:`, error);
  throw new Error("Falha ao acessar as ordens de produção. Tente novamente.");
}

/** Monta as O.P. (uma por componente da F8, ou por item quando não há F8). */
export function ordensDoPedido(r: Row): OrdemProducao[] {
  const p = r.pedido ?? {};
  if (!String(p.numeroPedido ?? "").trim()) return [];
  const base = {
    requestId: r.id,
    numeroPedido: String(p.numeroPedido ?? ""),
    guiaOP: String(p.guiaOP ?? ""),
    cliente: String(r.client?.nomeFantasia || r.client?.name || "—"),
    previsaoEntrega: String(p.previsaoEntrega ?? ""),
    statusPedido: String(p.statusPedido ?? "Aguardando PCP"),
    hasSod: (r.origem_registro ?? "SOD") === "SOD" && !r.sem_sod,
  };
  const out: OrdemProducao[] = [];
  const guiaOf = (itemId?: string) =>
    (r.items ?? []).find((it) => it.itemId === itemId)?.guiaOP || base.guiaOP;
  const comps = r.f8?.forms ? Object.keys(r.f8.forms) : [];
  if (comps.length) {
    for (const comp of comps) {
      const prod = r.f8?.produtos?.find((x) => x.comps.includes(comp) || x.comps.some((c) => `${x.itemId}::${c}` === comp));
      out.push({
        ...base,
        opId: opIdOf(r.id, comp),
        componente: comp,
        produto: prod?.nome || String(r.f8!.forms![comp]?.produto ?? comp),
        hasF8: true,
        itemId: prod?.itemId ?? "",
        guiaOP: guiaOf(prod?.itemId),
      });
    }
  } else {
    (r.items ?? []).forEach((it, i) => {
      const comp = it.nomeProduto || `Item ${i + 1}`;
      out.push({
        ...base,
        opId: opIdOf(r.id, it.itemId ?? comp),
        componente: comp,
        produto: comp,
        hasF8: false,
        itemId: it.itemId ?? "",
        guiaOP: it.guiaOP || base.guiaOP,
      });
    });
  }
  return out;
}

export const listOrdensFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<OrdemProducao[]> => {
    const { data, error } = await context.supabase
      .from("requests")
      .select("id, client, items, pedido, f8, origem_registro, sem_sod")
      .not("pedido", "is", null)
      .order("updated_at", { ascending: false })
      .limit(300);
    if (error) falha("listOrdens", error);
    return ((data ?? []) as unknown as Row[]).flatMap(ordensDoPedido);
  });

const up = (v: unknown) =>
  String(v ?? "")
    .trim()
    .toUpperCase();

function tintas(state: Record<string, unknown> | undefined): string[] {
  if (!state) return [];
  const out: string[] = [];
  if (state.pantoneAtivo && Array.isArray(state.pantoneList)) {
    for (const p of state.pantoneList as string[])
      if (String(p).trim()) out.push(`PANT. ${up(p).replace(/^(PANTONE|PANT\.?)\s*/, "")}`);
  }
  if (state.tintaBrancaSilk) out.push("TINTA BRANCA SILK");
  if (state.tintaEspecialAtiva && String(state.tintaEspecialOutra ?? "").trim())
    out.push(`TINTA ${up(state.tintaEspecialOutra)}`);
  return out;
}

const ACAB_RE = /lamina|bopp|pel[ií]cula|filme|hot|soft|verniz|uv|relevo|p\.?e\./i;

/** Lista de subelementos gerada a partir do formulário da F8 (sem o status da faca). */
export function subelementosDaF8(form: Record<string, unknown>) {
  const list: { nome: string; tipo: SubTipo; status: SubStatus }[] = [
    { nome: "CHAPAS", tipo: "checklist", status: "PENDENTE" },
    { nome: "PADRÃO DE CORES", tipo: "checklist", status: "PENDENTE" },
    { nome: "PASTA DE DOCUMENTO / PRODUÇÃO", tipo: "checklist", status: "PENDENTE" },
  ];
  if (up(form.substratoReal))
    list.push({ nome: up(form.substratoReal), tipo: "materia_prima", status: "PENDENTE" });
  const codFaca = String(form.codigoFaca ?? "").trim();
  if (codFaca) list.push({ nome: `FACA - ${up(codFaca)}`, tipo: "ferramental", status: "PENDENTE" });
  const seen = new Set(list.map((l) => l.nome));
  const push = (nome: string, tipo: SubTipo) => {
    if (!nome || seen.has(nome)) return;
    seen.add(nome);
    list.push({ nome, tipo, status: "PENDENTE" });
  };
  [
    ...tintas(form.frente as Record<string, unknown>),
    ...tintas(form.verso as Record<string, unknown>),
  ].forEach((t) => push(t, "tinta"));
  const acabs = [
    ...((form.acabamentos as string[]) ?? []),
    ...((form.acabamentosVerso as string[]) ?? []),
  ];
  for (const a of acabs) {
    if (!ACAB_RE.test(a)) continue;
    if (/hot/i.test(a)) {
      push("FILME HOTSTAMPING", "acabamento");
      for (const c of (form.hotstampingCores as string[]) ?? [])
        push(`FILME HOTSTAMPING ${up(c)}`, "acabamento");
    } else push(up(a), "acabamento");
  }
  return { list, codFaca };
}

/** Gera os subelementos da OP a partir da F8 (somente se a OP ainda não tiver nenhum). */
export const generateSubelementosFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { opId: string; force?: boolean }) => {
    if (!d?.opId || !d.opId.includes("::") || d.opId.length > 300) throw new Error("OP inválida.");
    return d;
  })
  .handler(async ({ data, context }): Promise<Subelemento[]> => {
    const sb = context.supabase;
    const { count } = await sb
      .from("op_subelementos")
      .select("id", { count: "exact", head: true })
      .eq("op_id", data.opId);
    if ((count ?? 0) > 0 && !data.force) {
      const { data: rows } = await sb
        .from("op_subelementos")
        .select("*")
        .eq("op_id", data.opId)
        .order("ordem");
      return (rows ?? []) as unknown as Subelemento[];
    }
    const sep = data.opId.indexOf("::");
    const requestId = data.opId.slice(0, sep);
    const comp = data.opId.slice(sep + 2);
    const { data: req } = await sb
      .from("requests")
      .select("id, f8, pedido, items")
      .eq("id", requestId)
      .maybeSingle();
    const f8 = (req?.f8 ?? null) as Row["f8"];
    const form = (f8?.forms?.[comp] ?? {}) as Record<string, unknown>;
    const reqItems = (req?.items ?? []) as NonNullable<Row["items"]>;
    const prodItemId =
      f8?.produtos?.find((x) => x.comps.includes(comp) || x.comps.some((c) => `${x.itemId}::${c}` === comp))?.itemId ?? comp;
    const guia =
      reqItems.find((it) => it.itemId === prodItemId)?.guiaOP ||
      String((req?.pedido as Record<string, string> | null)?.guiaOP ?? "") ||
      null;

    const { list, codFaca } = subelementosDaF8(form);
    if (codFaca) {
      const limpo = codFaca.replace(/[,()]/g, "");
      const { data: facas } = await sb
        .from("facas")
        .select("ativo")
        .or(`numero.eq.${limpo},referencia.eq.${limpo}`)
        .limit(1);
      const emEstoque =
        !!facas?.length &&
        String(facas[0]!.ativo ?? "Sim")
          .toLowerCase()
          .startsWith("s");
      const faca = list.find((l) => l.tipo === "ferramental");
      if (faca && emEstoque) faca.status = "ESTOQUE";
    }

    if (data.force) await sb.from("op_subelementos").delete().eq("op_id", data.opId);
    const rows = list.map((l, i) => ({
      ...l,
      op_id: data.opId,
      request_id: requestId,
      ordem: i,
      numero_os: guia,
    }));
    const { data: inserted, error } = await sb.from("op_subelementos").insert(rows).select("*");
    if (error) falha("generateSubelementos", error);
    return ((inserted ?? []) as unknown as Subelemento[]).sort((a, b) => a.ordem - b.ordem);
  });

type Patch = Partial<
  Pick<
    Subelemento,
    | "nome"
    | "tipo"
    | "status"
    | "data_solicitacao"
    | "data_prevista"
    | "data_chegada"
    | "conferencia"
    | "conferido_por"
    | "observacao"
    | "numero_os"
  >
>;

const CAMPOS_PATCH = [
  "nome",
  "tipo",
  "status",
  "data_solicitacao",
  "data_prevista",
  "data_chegada",
  "conferencia",
  "conferido_por",
  "observacao",
  "numero_os",
];

/** Regras do S1 ao mudar o status: conferido marca conferência; solicitado data a solicitação. */
export function aplicarRegrasStatus(p: Patch, hoje = new Date()): Patch {
  const patch = { ...p };
  if (patch.status === "CONFERIDO") patch.conferencia = true;
  else if (patch.status) patch.conferencia = false;
  if (patch.status === "SOLICITADO" && !patch.data_solicitacao)
    patch.data_solicitacao = hoje.toISOString().slice(0, 10);
  return patch;
}

export const updateSubelementoFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; patch: Patch }) => {
    if (!d?.id) throw new Error("Payload inválido.");
    const patch = Object.fromEntries(
      Object.entries(d.patch ?? {})
        .filter(([k]) => CAMPOS_PATCH.includes(k))
        .map(([k, v]) => [k, v === "" ? null : v]),
    ) as Patch;
    if (patch.status && !SUB_STATUSES.includes(patch.status)) throw new Error("Status inválido.");
    if (patch.tipo && !SUB_TIPOS.includes(patch.tipo)) throw new Error("Tipo inválido.");
    return { id: d.id, patch };
  })
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("op_subelementos")
      .update(aplicarRegrasStatus(data.patch))
      .eq("id", data.id)
      .select("*")
      .single();
    if (error) falha("updateSubelemento", error);
    return row as unknown as Subelemento;
  });

export const addSubelementoFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { opId: string; nome: string; tipo: SubTipo }) => {
    if (!d?.opId?.includes("::") || !d.nome?.trim() || d.nome.length > 200)
      throw new Error("Informe o nome do subelemento.");
    if (!SUB_TIPOS.includes(d.tipo)) throw new Error("Tipo inválido.");
    return d;
  })
  .handler(async ({ data, context }) => {
    const requestId = data.opId.slice(0, data.opId.indexOf("::"));
    const { count } = await context.supabase
      .from("op_subelementos")
      .select("id", { count: "exact", head: true })
      .eq("op_id", data.opId);
    const { data: row, error } = await context.supabase
      .from("op_subelementos")
      .insert({
        op_id: data.opId,
        request_id: requestId,
        nome: data.nome.trim().toUpperCase(),
        tipo: data.tipo,
        ordem: count ?? 0,
      })
      .select("*")
      .single();
    if (error) falha("addSubelemento", error);
    return row as unknown as Subelemento;
  });

export const deleteSubelementoFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => {
    if (!d?.id) throw new Error("Payload inválido.");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("op_subelementos").delete().eq("id", data.id);
    if (error) falha("deleteSubelemento", error);
    return { ok: true };
  });

export interface OpAnexo {
  id: string;
  op_id: string;
  nome: string;
  path: string;
  mime: string | null;
  size: number | null;
  created_at: string;
}

export const listAnexosFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { opId: string }) => {
    if (!d?.opId?.includes("::")) throw new Error("OP inválida.");
    return d;
  })
  .handler(async ({ data, context }): Promise<OpAnexo[]> => {
    const { data: rows, error } = await context.supabase
      .from("op_anexos")
      .select("*")
      .eq("op_id", data.opId)
      .order("created_at", { ascending: false });
    if (error) falha("listAnexos", error);
    return (rows ?? []) as unknown as OpAnexo[];
  });

export const addAnexoFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { opId: string; nome: string; path: string; mime?: string; size?: number }) => {
    if (!d?.opId?.includes("::") || !d.path?.startsWith("op-anexos/") || !d.nome)
      throw new Error("Anexo inválido.");
    return d;
  })
  .handler(async ({ data, context }): Promise<OpAnexo> => {
    const requestId = data.opId.slice(0, data.opId.indexOf("::"));
    if (!data.path.startsWith(`op-anexos/${requestId}/`)) throw new Error("Anexo inválido.");
    const { data: row, error } = await context.supabase
      .from("op_anexos")
      .insert({
        op_id: data.opId,
        request_id: requestId,
        nome: data.nome.slice(0, 250),
        path: data.path,
        mime: data.mime ?? null,
        size: data.size ?? null,
      })
      .select("*")
      .single();
    if (error) falha("addAnexo", error);
    return row as unknown as OpAnexo;
  });

export const deleteAnexoFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => {
    if (!d?.id) throw new Error("Anexo inválido.");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase
      .from("op_anexos")
      .select("path")
      .eq("id", data.id)
      .maybeSingle();
    if (row?.path) await context.supabase.storage.from("request-files").remove([row.path]);
    const { error } = await context.supabase.from("op_anexos").delete().eq("id", data.id);
    if (error) falha("deleteAnexo", error);
    return { ok: true };
  });
