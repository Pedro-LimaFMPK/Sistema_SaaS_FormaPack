/**
 * Funções de servidor da Pré-Impressão (ficha F8) que mudam em relação ao S1:
 * - excluirF8Fn: no S1, "Excluir" no dashboard F8 e na ficha apagava a S.O.D.
 *   inteira (plano §5). Agora apaga só a F8; a ficha manual (que só existe como
 *   F8, sem S.O.D. nem pedido) continua sendo removida por inteiro.
 * - linkPublicoF8Fn / getF8PublicaFn: no S1 a F8 pública abria só com o ID da
 *   S.O.D. (fácil de adivinhar). Agora o QR leva um token longo; o QR antigo por
 *   ID continua funcionando (plano §4).
 */
import { createServerFn } from "@tanstack/react-start";
import { exigirLogin } from "@/lib/supabase/middleware";
import { f8IdCandidates } from "./f8-identifiers";
import { bucketDoArquivo, novoToken } from "./aprovacoes.functions";
import type { F8Doc } from "./requests";

/** O que fazer ao excluir a F8 de um registro. */
export function planoExclusaoF8(row: { origem_registro?: string | null; pedido?: unknown }) {
  return row.origem_registro === "F8_MANUAL" && !row.pedido ? "apagar_registro" : "limpar_f8";
}

export const excluirF8Fn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator((d: { id: string }) => {
    if (!d?.id || d.id.length > 120) throw new Error("Ficha inválida.");
    return d;
  })
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: row, error } = await sb
      .from("requests")
      .select("id, origem_registro, pedido, is_conjugada")
      .eq("id", data.id)
      .maybeSingle();
    if (error) {
      console.error("[F8] excluir:", error);
      throw new Error("Falha ao excluir a ficha.");
    }
    if (!row) throw new Error("Ficha não encontrada.");
    if (planoExclusaoF8(row) === "apagar_registro") {
      const { error: e } = await sb.from("requests").delete().eq("id", data.id);
      if (e) throw new Error("Falha ao excluir a ficha.");
      return { ok: true, registroApagado: true };
    }
    const { error: e } = await sb
      .from("requests")
      .update({ f8: null, updated_at: new Date().toISOString() })
      .eq("id", data.id);
    if (e) throw new Error("Falha ao excluir a ficha.");
    await sb.from("f8_links").delete().eq("request_id", data.id);
    return { ok: true, registroApagado: false };
  });

/** Token do link público da F8 (cria na primeira vez). */
export const linkPublicoF8Fn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator((d: { id: string }) => {
    if (!d?.id || d.id.length > 120) throw new Error("Ficha inválida.");
    return d;
  })
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: atual } = await sb.from("f8_links").select("token").eq("request_id", data.id).maybeSingle();
    if (atual?.token) return { token: atual.token as string };
    const token = novoToken();
    const { error } = await sb.from("f8_links").insert({ request_id: data.id, token });
    if (error) {
      // Outro usuário pode ter criado ao mesmo tempo: lê de novo.
      const { data: outro } = await sb.from("f8_links").select("token").eq("request_id", data.id).maybeSingle();
      if (outro?.token) return { token: outro.token as string };
      console.error("[F8] link público:", error);
      throw new Error("Não foi possível gerar o link do QR Code.");
    }
    return { token };
  });

const TOKEN_F8 = /^[a-zA-Z0-9]{32,64}$/;

/**
 * Leitura pública e enxuta da F8 para o Visualizador de Chão de Fábrica
 * (`/f8-view/:codigo`). Aceita o token do QR novo ou o ID do QR antigo.
 * Retorna apenas dados de conferência e URLs assinadas das artes.
 */
export const getF8PublicaFn = createServerFn({ method: "POST" })
  .inputValidator((input: { id: string; item?: number; component?: number }) => {
    if (!input?.id || input.id.length > 120) throw new Error("Código de ficha inválido.");
    if (!TOKEN_F8.test(input.id) && !f8IdCandidates(input.id).length) throw new Error("Código de ficha inválido.");
    for (const index of [input.item, input.component]) {
      if (index !== undefined && (!Number.isInteger(index) || index < 0)) throw new Error("Componente inválido.");
    }
    return input;
  })
  .handler(async ({ data }) => {
    const { supabaseAdmin: sb } = await import("@/lib/supabase/admin.server");
    let requestId: string | null = null;
    if (TOKEN_F8.test(data.id)) {
      const { data: link } = await sb.from("f8_links").select("request_id").eq("token", data.id).maybeSingle();
      requestId = (link?.request_id as string | undefined) ?? null;
    }
    const ids = requestId ? [requestId] : f8IdCandidates(data.id);
    if (!ids.length) throw new Error("Ficha não encontrada.");
    const { data: rows, error } = await sb
      .from("requests")
      .select("id, client, items, f8")
      .in("id", ids)
      .not("f8", "is", null);
    if (error) {
      console.error("[F8] pública:", error);
      throw new Error("Falha ao carregar a ficha.");
    }
    const row = ids.map((i) => (rows ?? []).find((r) => r.id === i)).find(Boolean) as
      | { id: string; client: { name?: string; nomeFantasia?: string }; items: Array<{ nomeProduto?: string }>; f8: F8Doc }
      | undefined;
    if (!row) throw new Error("Ficha não encontrada.");
    return projetarF8Publica(row, data.item, data.component, async (path) => {
      if (!path) return null;
      const { data: signed } = await sb.storage.from(bucketDoArquivo(path)).createSignedUrl(path, 60 * 60 * 12);
      return signed?.signedUrl ?? null;
    });
  });

/** Projeção pública: só dados de produção do produto/componente pedido (porte do S1). */
export async function projetarF8Publica(
  row: { id: string; client: { name?: string; nomeFantasia?: string } | null; items: Array<{ nomeProduto?: string }> | null; f8: F8Doc | null },
  item: number | undefined,
  component: number | undefined,
  sign: (path?: string | null) => Promise<string | null>,
) {
  const client = row.client ?? {};
  const f8 = row.f8;
  const items = row.items ?? [];
  const produtos = f8?.produtos?.length
    ? f8.produtos
    : [
        {
          itemId: "produto-1",
          nome: items[0]?.nomeProduto || "Produto",
          comps: f8?.componentes?.length ? f8.componentes : ["Principal"],
        },
      ];
  const itemIdx = Number.isInteger(item) ? (item as number) : null;
  const compIdx = Number.isInteger(component) ? (component as number) : null;
  const produtoAtivo = itemIdx !== null ? produtos[itemIdx] : undefined;
  if (itemIdx !== null && !produtoAtivo) throw new Error("Produto não encontrado na ficha.");
  const alvo = produtoAtivo ?? produtos[0];
  if (!alvo) throw new Error("Ficha sem componentes.");
  if (compIdx !== null && !alvo.comps[compIdx]) throw new Error("Componente não encontrado na ficha.");
  const compsAlvo = compIdx !== null && alvo.comps[compIdx] ? [alvo.comps[compIdx]!] : alvo.comps;

  function formOf(itemId: string, comp: string) {
    const forms = (f8?.forms ?? {}) as unknown as Record<string, Record<string, string | undefined>>;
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
    id: row.id,
    cliente: String(client.nomeFantasia || client.name || ""),
    produto: primeiro.produto || alvo.nome || items[0]?.nomeProduto || "",
    codigoFaca: primeiro.codigoFaca ?? "",
    statusProducao: primeiro.statusProducao ?? "",
    componentes,
  };
}
