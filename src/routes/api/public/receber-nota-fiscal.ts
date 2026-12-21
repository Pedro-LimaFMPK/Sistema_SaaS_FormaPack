import { createFileRoute } from "@tanstack/react-router";
/**
 * API pública da integração de notas fiscais (porte de S2
 * src/routes/api/public/receber-nota-fiscal.ts). Autorização, cancelamento e
 * Carta de Correção (CC-e) chegam aqui; os arquivos vão para o bucket privado
 * `faturamento-documentos`. Protegida pelo cabeçalho `x-api-key`
 * (FATURAMENTO_API_KEY, obrigatória). Grava com service_role, só no servidor;
 * a auditoria das notas é feita pelo gatilho do banco.
 */
import { z } from "zod";
import type { FaturamentoNotaInsert, FaturamentoNotaUpdate } from "@/lib/s2/tipos";
import { conferirChave } from "@/lib/s2/chave-api";
import {
  CATEGORIA_VENDA_FATURAMENTO,
  classifyCategoriaOperacao,
  isNotaDuplicada,
  limparCnpjDoNomeCliente,
  mergeCartaCorrecao,
  normalizarNumeroNf,
  normalizeEmpresaEmissora,
  normalizeNumeroNfKey,
  parseCartasCorrecao,
  shouldPromoteCategoriaFaturamento,
  type CartaCorrecao,
  type NotaIdentidade,
} from "@/lib/s2/faturamento";
import { montarAtualizacaoNotaReenviada } from "@/lib/s2/faturamento-reenvio";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-api-key",
};

/** Parses numeric values from numbers or PT-BR / EN numeric strings. */
function parseNumeric(val: unknown): number | undefined {
  if (val === null || val === undefined || val === "") return undefined;
  if (typeof val === "number") return Number.isFinite(val) ? val : undefined;
  if (typeof val === "string") {
    const cleaned = val.trim().replace(/^R\$\s*/i, "");
    const normalized =
      cleaned.includes(",") && cleaned.includes(".")
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.includes(",")
          ? cleaned.replace(",", ".")
          : cleaned;
    const n = Number(normalized);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

const optionalNum = z.preprocess((v) => parseNumeric(v), z.number().optional());
const optionalPositiveInt = z.preprocess((v) => {
  if (v === null || v === undefined || v === "") return undefined;
  const n = typeof v === "number" ? v : Number.parseInt(String(v).trim(), 10);
  return Number.isFinite(n) ? Math.trunc(n) : v;
}, z.number().int().positive().optional());

const bodySchema = z.object({
  acao: z.enum(["CANCELAR", "CARTA_CORRECAO"]).optional(),
  numero_nf: z.union([z.string(), z.number()]).transform((v) => normalizarNumeroNf(String(v))).optional(),
  serie: z.union([z.string(), z.number()]).transform((v) => String(v).trim()).nullish(),
  chave_acesso: z.string().trim().nullish(),
  protocolo: z.string().trim().nullish(),
  protocolo_autorizacao: z.string().trim().nullish(),
  tipo_nota: z.string().trim().min(1).optional(),
  categoria_operacao: z.string().trim().nullish(),
  nome_imposto: z.string().trim().nullish(),
  cfop: z.union([z.string(), z.number()]).transform((v) => String(v).trim()).nullish(),
  empresa_emissora: z.string().trim().nullish(),
  cnpj_emissor: z.string().trim().min(1).optional(),
  regime_tributario: z.string().trim().nullish(),
  cliente_nome: z.string().transform(limparCnpjDoNomeCliente).nullish(),
  cliente_cnpj: z.string().trim().nullish(),
  data_emissao: z.string().trim().nullish(),
  data_vencimento: z.string().trim().nullish(),
  justificativa_cancelamento: z.string().trim().nullish(),
  data_cancelamento: z.string().trim().nullish(),
  sequencia: optionalPositiveInt,
  texto_correcao: z.string().trim().nullish(),
  data_evento: z.string().trim().nullish(),
  promover_faturamento: z.boolean().optional(),
  dados_especiais: z.boolean().optional(),
  pdf_base64: z.string().nullish(),
  pdf_filename: z.string().nullish(),
  pdf_nome_arquivo: z.string().nullish(),
  pdf_url: z.string().trim().nullish(),
  xml_base64: z.string().nullish(),
  xml_filename: z.string().nullish(),
  xml_conteudo: z.string().nullish(),
  xml_nome_arquivo: z.string().nullish(),
  xml_url: z.string().trim().nullish(),
  xml_cancelamento_base64: z.string().nullish(),
  xml_cancelamento_conteudo: z.string().nullish(),
  xml_cancelamento_filename: z.string().nullish(),
  xml_cancelamento_nome_arquivo: z.string().nullish(),
  xml_cancelamento_url: z.string().trim().nullish(),
  valor_produtos_servicos: optionalNum,
  valor_icms: optionalNum,
  valor_icms_st: optionalNum,
  valor_ipi: optionalNum,
  valor_pis: optionalNum,
  valor_cofins: optionalNum,
  valor_iss: optionalNum,
  valor_ibs: optionalNum,
  valor_cbs: optionalNum,
  valor_is: optionalNum,
  total_impostos: optionalNum,
  valor_total_nf: optionalNum,
  valor_liquido: optionalNum,
}).superRefine((data, ctx) => {
  if (data.acao === "CARTA_CORRECAO") {
    const hasNfAndCnpj = Boolean(data.numero_nf && data.cnpj_emissor);
    const hasChave = Boolean(data.chave_acesso);
    if (!hasNfAndCnpj && !hasChave) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe numero_nf + cnpj_emissor ou chave_acesso para vincular a Carta de Correção",
        path: ["numero_nf"],
      });
    }
    return;
  }
  if (!data.numero_nf) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "numero_nf é obrigatório", path: ["numero_nf"] });
  }
  if (!data.tipo_nota) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "tipo_nota é obrigatório", path: ["tipo_nota"] });
  }
  if (!data.cnpj_emissor) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "cnpj_emissor é obrigatório", path: ["cnpj_emissor"] });
  }
});

function decodeBase64(value: string): Uint8Array {
  const raw = value.includes(",") ? value.slice(value.indexOf(",") + 1) : value;
  // Apps Script and other integrations may wrap lines or use base64url.
  const clean = raw.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!clean) throw new Error("Arquivo em base64 vazio");
  const padded = clean.padEnd(Math.ceil(clean.length / 4) * 4, "=");
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new Error("Conteúdo em base64 inválido");
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function sha256HexBytes(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const hashBuffer = await crypto.subtle.digest("SHA-256", copy.buffer);
  return Array.from(new Uint8Array(hashBuffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

function buildStoragePublicUrl(bucket: string, path: string): string {
  const base = (process.env["VITE_SUPABASE_URL"] || process.env["SUPABASE_URL"] || "").replace(
    /\/+$/,
    "",
  );
  const encodedPath = path
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  return base ? `${base}/storage/v1/object/public/${bucket}/${encodedPath}` : path;
}

function toDateOnly(value: string | null | undefined): string | null {
  if (!value) return null;
  const v = value.trim();
  const br = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

export const Route = createFileRoute("/api/public/receber-nota-fiscal")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS_HEADERS }),
      POST: async ({ request }) => {
        // Defeito do S2 corrigido: sem chave padrão no código. Sem a variável, a API não aceita nada.
        const chave = await conferirChave(request.headers.get("x-api-key"), "FATURAMENTO_API_KEY");
        if (chave === "sem-configuracao") {
          console.error("[receber-nota-fiscal] FATURAMENTO_API_KEY não configurada no servidor");
          return json({ ok: false, error: "Integração não configurada no servidor" }, 503);
        }
        if (chave !== "ok") {
          return json({ ok: false, error: "Chave de API inválida" }, 401);
        }

        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return json({ ok: false, error: "JSON inválido" }, 400);
        }

        const parsed = bodySchema.safeParse(raw);
        if (!parsed.success) {
          return json({ ok: false, error: "Dados inválidos", details: parsed.error.issues }, 400);
        }

        const d = parsed.data;
        const { supabaseAdmin } = await import("@/lib/supabase/admin.server");

        const uploadBytes = async (
          bytes: Uint8Array,
          filename: string,
          contentType: string,
          folderName: string,
        ): Promise<{ path: string; name: string; url: string; bytes: Uint8Array }> => {
          const safeName = filename.replace(/[^\w.-]/g, "_");
          const path = `${folderName}/${Date.now()}-${safeName}`;
          const { error } = await supabaseAdmin.storage
            .from("faturamento-documentos")
            .upload(path, bytes, { contentType, upsert: true });
          if (error) throw new Error(error.message);
          return {
            path,
            name: filename,
            url: buildStoragePublicUrl("faturamento-documentos", path),
            bytes,
          };
        };

        type ExistingNota = {
          id: string;
          numero_nf: string;
          chave_acesso: string | null;
          empresa_emissora: string | null;
          cnpj_emissor: string;
          tipo_nota: string;
          status_nota: string | null;
          categoria_operacao: string | null;
          cfop: string | null;
          cliente_nome: string | null;
          cartas_correcao: unknown;
        };
        const existingColumns =
          "id, numero_nf, chave_acesso, empresa_emissora, cnpj_emissor, tipo_nota, status_nota, categoria_operacao, cfop, cliente_nome, cartas_correcao";

        /**
         * Finds the stored invoice every action (authorization, cancellation, CC-e) refers to:
         * same chave_acesso, or number ignoring leading zeros + issuer + type. Without a type
         * (CC-e), any type matches and a Produto invoice is preferred.
         */
        const findExistingNota = async (
          candidate: NotaIdentidade,
        ): Promise<{ data: ExistingNota | null; error: { message: string } | null }> => {
          if (candidate.chave_acesso) {
            const { data, error } = await supabaseAdmin
              .from("faturamento_notas")
              .select(existingColumns)
              .eq("chave_acesso", candidate.chave_acesso)
              .maybeSingle();
            if (error) return { data: null, error };
            if (data) return { data, error: null };
          }

          const numeroKey = normalizeNumeroNfKey(candidate.numero_nf);
          if (!numeroKey) return { data: null, error: null };
          const escapedNumero = numeroKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          let query = supabaseAdmin.from("faturamento_notas").select(existingColumns);
          if (candidate.tipo_nota) query = query.eq("tipo_nota", candidate.tipo_nota);
          const { data, error } = await query.filter(
            "numero_nf",
            "match",
            `^\\s*0*${escapedNumero}\\s*$`,
          );
          if (error) return { data: null, error };
          const matches = (data ?? []).filter((n) =>
            isNotaDuplicada({ ...candidate, tipo_nota: candidate.tipo_nota ?? n.tipo_nota }, n),
          );
          return {
            data: matches.find((n) => n.tipo_nota === "Produto") ?? matches[0] ?? null,
            error: null,
          };
        };

        if (d.acao === "CARTA_CORRECAO") {
          const cceCandidate: NotaIdentidade = {
            numero_nf: d.numero_nf,
            chave_acesso: d.chave_acesso,
            empresa_emissora: normalizeEmpresaEmissora(d.empresa_emissora, d.cnpj_emissor),
            cnpj_emissor: d.cnpj_emissor,
            tipo_nota: d.tipo_nota,
          };
          let targetNota: {
            id: string;
            numero_nf: string;
            cnpj_emissor: string;
            tipo_nota: string;
            categoria_operacao: string | null;
            cartas_correcao: unknown;
          } | null = null;
          {
            const { data, error } = await findExistingNota(cceCandidate);
            if (error) {
              console.error("[receber-nota-fiscal] cce lookup error", error.message);
              return json(
                { ok: false, error: "Falha ao localizar a nota fiscal original", details: error.message },
                500,
              );
            }
            targetNota = data;
          }

          if (!targetNota) {
            if (!d.numero_nf || !d.cnpj_emissor) {
              return json(
                {
                  ok: false,
                  error: "Informe numero_nf e cnpj_emissor para criar a nota base da CC-e",
                },
                400,
              );
            }
            targetNota = {
              id: "",
              numero_nf: d.numero_nf,
              cnpj_emissor: d.cnpj_emissor,
              tipo_nota: "Produto",
              categoria_operacao: CATEGORIA_VENDA_FATURAMENTO,
              cartas_correcao: [],
            };
          }

          const existingCartas = parseCartasCorrecao(targetNota.cartas_correcao);
          const sequencia =
            d.sequencia ?? (existingCartas.reduce((max, c) => Math.max(max, c.sequencia), 0) + 1);

          let ccePdfUrl = d.pdf_url ?? null;
          let cceXmlUrl = d.xml_url ?? null;
          try {
            if (d.pdf_base64) {
              const res = await uploadBytes(
                decodeBase64(d.pdf_base64),
                d.pdf_nome_arquivo || d.pdf_filename || `NF-${targetNota.numero_nf}-CCe-${sequencia}.pdf`,
                "application/pdf",
                targetNota.numero_nf,
              );
              ccePdfUrl = res.url;
            }
            if (d.xml_conteudo || d.xml_base64) {
              const xmlBytes = d.xml_conteudo
                ? new TextEncoder().encode(d.xml_conteudo)
                : decodeBase64(d.xml_base64!);
              const res = await uploadBytes(
                xmlBytes,
                d.xml_nome_arquivo || d.xml_filename || `NF-${targetNota.numero_nf}-CCe-${sequencia}.xml`,
                "application/xml",
                targetNota.numero_nf,
              );
              cceXmlUrl = res.url;
            }
          } catch (e) {
            console.error("[receber-nota-fiscal] cce upload error", e);
            return json({ ok: false, error: "Falha ao guardar os arquivos da Carta de Correção" }, 500);
          }

          const novaCarta: CartaCorrecao = {
            sequencia,
            texto_correcao: d.texto_correcao ?? "",
            protocolo: d.protocolo || d.protocolo_autorizacao || null,
            data_evento: d.data_evento ?? null,
            xml_url: cceXmlUrl,
            pdf_url: ccePdfUrl,
          };
          let { cartas } = mergeCartaCorrecao(existingCartas, novaCarta);

          if (!targetNota.id) {
            const createdRow: FaturamentoNotaInsert = {
              numero_nf: targetNota.numero_nf,
              cnpj_emissor: targetNota.cnpj_emissor,
              empresa_emissora: normalizeEmpresaEmissora(d.empresa_emissora, targetNota.cnpj_emissor),
              chave_acesso: d.chave_acesso ?? null,
              data_emissao: toDateOnly(d.data_evento),
              tipo_nota: "Produto",
              categoria_operacao: CATEGORIA_VENDA_FATURAMENTO,
              status_nota: "Autorizada",
              observacoes_adicionais: "[Criada automaticamente via CC-e]",
              cartas_correcao: cartas,
            };
            const { data: created, error: createError } = await supabaseAdmin
              .from("faturamento_notas")
              .insert(createdRow)
              .select(
                "id, numero_nf, cnpj_emissor, empresa_emissora, chave_acesso, data_emissao, tipo_nota, categoria_operacao, status_nota, observacoes_adicionais, cartas_correcao",
              )
              .maybeSingle();
            // Another delivery may have stored the invoice after the lookup: attach to it instead.
            const racedNota =
              createError?.code === "23505" ? (await findExistingNota(cceCandidate)).data : null;
            if (racedNota) {
              targetNota = racedNota;
              cartas = mergeCartaCorrecao(parseCartasCorrecao(racedNota.cartas_correcao), novaCarta).cartas;
            } else if (createError) {
              console.error("[receber-nota-fiscal] cce create error", createError.message);
              return json(
                { ok: false, error: "Falha ao criar a nota base da Carta de Correção", details: createError.message },
                500,
              );
            }
            if (!racedNota) return json({ ok: true, record: created });
          }

          const updatePayload: FaturamentoNotaUpdate = {
            cartas_correcao: cartas,
          };
          if (shouldPromoteCategoriaFaturamento(targetNota.categoria_operacao, d.promover_faturamento)) {
            updatePayload.categoria_operacao = CATEGORIA_VENDA_FATURAMENTO;
          }

          const { data: updated, error: updateError } = await supabaseAdmin
            .from("faturamento_notas")
            .update(updatePayload)
            .eq("id", targetNota.id)
            .select("id, numero_nf, cnpj_emissor, tipo_nota, categoria_operacao, cartas_correcao")
            .maybeSingle();
          if (updateError) {
            console.error("[receber-nota-fiscal] cce update error", updateError.message);
            return json(
              { ok: false, error: "Falha ao vincular a Carta de Correção", details: updateError.message },
              500,
            );
          }
          return json({ ok: true, record: updated });
        }

        const numeroNf = d.numero_nf!;
        const cnpjEmissor = d.cnpj_emissor!;
        const empresaEmissora = normalizeEmpresaEmissora(d.empresa_emissora, cnpjEmissor);
        const tipoNota = d.tipo_nota!;

        let uploadedPdf: { path: string; name: string; url: string } | null = null;
        let uploadedXml: { path: string; name: string; url: string; hash: string } | null = null;
        let uploadedXmlCancelamento: { path: string; name: string; url: string } | null = null;
        try {
          if (d.pdf_base64) {
            const res = await uploadBytes(
              decodeBase64(d.pdf_base64),
              d.pdf_nome_arquivo || d.pdf_filename || `NF-${numeroNf}.pdf`,
              "application/pdf",
              numeroNf,
            );
            uploadedPdf = { path: res.path, name: res.name, url: res.url };
          }
          if (d.xml_conteudo || d.xml_base64) {
            const xmlBytes = d.xml_conteudo
              ? new TextEncoder().encode(d.xml_conteudo)
              : decodeBase64(d.xml_base64!);
            const res = await uploadBytes(
              xmlBytes,
              d.xml_nome_arquivo || d.xml_filename || `NF-${numeroNf}.xml`,
              "application/xml",
              numeroNf,
            );
            uploadedXml = {
              path: res.path,
              name: res.name,
              url: res.url,
              hash: await sha256HexBytes(res.bytes),
            };
          }
          if (d.xml_cancelamento_conteudo || d.xml_cancelamento_base64) {
            const cancelXmlBytes = d.xml_cancelamento_conteudo
              ? new TextEncoder().encode(d.xml_cancelamento_conteudo)
              : decodeBase64(d.xml_cancelamento_base64!);
            const res = await uploadBytes(
              cancelXmlBytes,
              d.xml_cancelamento_nome_arquivo ||
                d.xml_cancelamento_filename ||
                `NF-${numeroNf}-cancelamento.xml`,
              "application/xml",
              numeroNf,
            );
            uploadedXmlCancelamento = { path: res.path, name: res.name, url: res.url };
          }
        } catch (e) {
          console.error("[receber-nota-fiscal] upload error", e);
          return json(
            {
              ok: false,
              error: "Falha ao guardar os arquivos da nota fiscal",
              details: e instanceof Error ? e.message : "Erro desconhecido no upload",
            },
            500,
          );
        }

        const protocoloValor = d.protocolo_autorizacao || d.protocolo || null;
        const valorProdutos = d.valor_produtos_servicos ?? 0;
        const icms = d.valor_icms ?? 0;
        const icmsSt = d.valor_icms_st ?? 0;
        const ipi = d.valor_ipi ?? 0;
        const pis = d.valor_pis ?? 0;
        const cofins = d.valor_cofins ?? 0;
        const iss = d.valor_iss ?? 0;
        const ibs = d.valor_ibs ?? 0;
        const cbs = d.valor_cbs ?? 0;
        const isVal = d.valor_is ?? 0;

        const totalImpostos =
          d.total_impostos ?? icms + icmsSt + ipi + pis + cofins + iss + ibs + cbs + isVal;
        const valorTotalNf = d.valor_total_nf ?? valorProdutos;
        const valorLiquido = d.valor_liquido ?? valorTotalNf - totalImpostos;
        const dataEmissao = toDateOnly(d.data_emissao);
        const dataVencimento = toDateOnly(d.data_vencimento);
        const xmlCancelamentoUrl = uploadedXmlCancelamento?.url ?? d.xml_cancelamento_url ?? null;

        const candidate: NotaIdentidade = {
          numero_nf: numeroNf,
          chave_acesso: d.chave_acesso,
          empresa_emissora: empresaEmissora,
          cnpj_emissor: cnpjEmissor,
          tipo_nota: tipoNota,
        };

        if (d.acao === "CANCELAR") {
          const cancelPayload: FaturamentoNotaUpdate = {
            status_nota: "Cancelada",
            categoria_operacao: "Cancelada",
          };
          if (d.justificativa_cancelamento) {
            cancelPayload.justificativa_cancelamento = d.justificativa_cancelamento;
            cancelPayload.data_cancelamento = d.data_cancelamento || new Date().toISOString();
          } else if (d.data_cancelamento) {
            cancelPayload.data_cancelamento = d.data_cancelamento;
          }
          if (d.serie) cancelPayload.serie = d.serie;
          if (d.chave_acesso) cancelPayload.chave_acesso = d.chave_acesso;
          if (protocoloValor) {
            cancelPayload.protocolo = protocoloValor;
            cancelPayload.protocolo_autorizacao = protocoloValor;
          }
          if (d.empresa_emissora && empresaEmissora) cancelPayload.empresa_emissora = empresaEmissora;
          if (d.cliente_nome) cancelPayload.cliente_nome = d.cliente_nome;
          if (d.cliente_cnpj) cancelPayload.cliente_cnpj = d.cliente_cnpj;
          if (dataEmissao) cancelPayload.data_emissao = dataEmissao;
          if (dataVencimento) cancelPayload.data_vencimento = dataVencimento;
          if (uploadedPdf) {
            cancelPayload.pdf_path = uploadedPdf.path;
            cancelPayload.pdf_name = uploadedPdf.name;
            cancelPayload.pdf_url = uploadedPdf.url;
          } else if (d.pdf_url) {
            cancelPayload.pdf_url = d.pdf_url;
          }
          if (uploadedXml) {
            cancelPayload.xml_path = uploadedXml.path;
            cancelPayload.xml_name = uploadedXml.name;
            cancelPayload.xml_url = uploadedXml.url;
            cancelPayload.xml_hash = uploadedXml.hash;
          } else if (d.xml_url) {
            cancelPayload.xml_url = d.xml_url;
          }
          if (xmlCancelamentoUrl) {
            cancelPayload.xml_cancelamento_url = xmlCancelamentoUrl;
          }

          const cancelExisting = async (id: string): Promise<Response> => {
            const { data, error } = await supabaseAdmin
              .from("faturamento_notas")
              .update(cancelPayload)
              .eq("id", id)
              .select("id, numero_nf, cnpj_emissor, tipo_nota, status_nota, categoria_operacao")
              .maybeSingle();
            if (error) {
              console.error("[receber-nota-fiscal] cancel error", error.message);
              return json(
                { ok: false, error: "Falha ao cancelar a nota fiscal", details: error.message },
                500,
              );
            }
            return json({ ok: true, record: data });
          };

          const { data: notaParaCancelar, error: cancelLookupError } =
            await findExistingNota(candidate);
          if (cancelLookupError) {
            console.error("[receber-nota-fiscal] cancel lookup error", cancelLookupError.message);
            return json(
              {
                ok: false,
                error: "Falha ao consultar a nota fiscal",
                details: cancelLookupError.message,
              },
              500,
            );
          }
          if (notaParaCancelar) return cancelExisting(notaParaCancelar.id);

          const cancelledRow = {
            status_nota: "Cancelada",
            categoria_operacao: "Cancelada",
            numero_nf: numeroNf,
            tipo_nota: tipoNota,
            cnpj_emissor: cnpjEmissor,
            ...(d.serie ? { serie: d.serie } : {}),
            ...(d.chave_acesso ? { chave_acesso: d.chave_acesso } : {}),
            ...(protocoloValor
              ? { protocolo: protocoloValor, protocolo_autorizacao: protocoloValor }
              : {}),
            ...(d.nome_imposto ? { nome_imposto: d.nome_imposto } : {}),
            ...(d.dados_especiais !== undefined ? { dados_especiais: d.dados_especiais } : {}),
            ...(d.justificativa_cancelamento
              ? {
                  justificativa_cancelamento: d.justificativa_cancelamento,
                  data_cancelamento: d.data_cancelamento || new Date().toISOString(),
                }
              : d.data_cancelamento
                ? { data_cancelamento: d.data_cancelamento }
                : {}),
            ...(uploadedPdf
              ? { pdf_path: uploadedPdf.path, pdf_name: uploadedPdf.name, pdf_url: uploadedPdf.url }
              : d.pdf_url
                ? { pdf_url: d.pdf_url }
                : {}),
            ...(uploadedXml
              ? {
                  xml_path: uploadedXml.path,
                  xml_name: uploadedXml.name,
                  xml_url: uploadedXml.url,
                  xml_hash: uploadedXml.hash,
                }
              : d.xml_url
                ? { xml_url: d.xml_url }
                : {}),
            ...(xmlCancelamentoUrl ? { xml_cancelamento_url: xmlCancelamentoUrl } : {}),
            cfop: d.cfop ?? null,
            empresa_emissora: empresaEmissora,
            regime_tributario: d.regime_tributario ?? null,
            cliente_nome: d.cliente_nome ?? null,
            cliente_cnpj: d.cliente_cnpj ?? null,
            data_emissao: dataEmissao,
            data_vencimento: dataVencimento,
            valor_produtos_servicos: valorProdutos,
            valor_icms: icms,
            valor_icms_st: icmsSt,
            valor_ipi: ipi,
            valor_pis: pis,
            valor_cofins: cofins,
            valor_iss: iss,
            valor_ibs: ibs,
            valor_cbs: cbs,
            valor_is: isVal,
            total_impostos: totalImpostos,
            valor_total_nf: valorTotalNf,
            valor_liquido: valorLiquido,
          };

          const { data: created, error: createError } = await supabaseAdmin
            .from("faturamento_notas")
            .insert(cancelledRow)
            .select("id, numero_nf, cnpj_emissor, tipo_nota, status_nota, categoria_operacao")
            .maybeSingle();
          if (createError?.code === "23505") {
            // Another delivery may have stored the invoice after the lookup: cancel that one.
            const retry = await findExistingNota(candidate);
            if (retry.data) return cancelExisting(retry.data.id);
          }
          if (createError) {
            console.error("[receber-nota-fiscal] cancel create error", createError.message);
            return json(
              { ok: false, error: "Falha ao registrar a nota fiscal cancelada", details: createError.message },
              500,
            );
          }
          return json({ ok: true, record: created });
        }

        const categoriaOperacao = classifyCategoriaOperacao(
          tipoNota,
          dataVencimento,
          d.categoria_operacao,
          d.cfop,
        );

        const row: FaturamentoNotaInsert = {
          status_nota: "Autorizada",
          numero_nf: numeroNf,
          ...(d.serie ? { serie: d.serie } : {}),
          ...(d.chave_acesso ? { chave_acesso: d.chave_acesso } : {}),
          ...(protocoloValor
            ? { protocolo: protocoloValor, protocolo_autorizacao: protocoloValor }
            : {}),
          ...(d.nome_imposto ? { nome_imposto: d.nome_imposto } : {}),
          ...(d.dados_especiais !== undefined ? { dados_especiais: d.dados_especiais } : {}),
          ...(uploadedPdf
            ? { pdf_path: uploadedPdf.path, pdf_name: uploadedPdf.name, pdf_url: uploadedPdf.url }
            : d.pdf_url
              ? { pdf_url: d.pdf_url }
              : {}),
          ...(uploadedXml
            ? {
                xml_path: uploadedXml.path,
                xml_name: uploadedXml.name,
                xml_url: uploadedXml.url,
                xml_hash: uploadedXml.hash,
              }
            : d.xml_url
              ? { xml_url: d.xml_url }
              : {}),
          ...(xmlCancelamentoUrl ? { xml_cancelamento_url: xmlCancelamentoUrl } : {}),
          tipo_nota: tipoNota,
          categoria_operacao: categoriaOperacao,
          cfop: d.cfop ?? null,
          empresa_emissora: empresaEmissora,
          cnpj_emissor: cnpjEmissor,
          regime_tributario: d.regime_tributario ?? null,
          cliente_nome: d.cliente_nome ?? null,
          cliente_cnpj: d.cliente_cnpj ?? null,
          data_emissao: dataEmissao,
          data_vencimento: dataVencimento,
          valor_produtos_servicos: valorProdutos,
          valor_icms: icms,
          valor_icms_st: icmsSt,
          valor_ipi: ipi,
          valor_pis: pis,
          valor_cofins: cofins,
          valor_iss: iss,
          valor_ibs: ibs,
          valor_cbs: cbs,
          valor_is: isVal,
          total_impostos: totalImpostos,
          valor_total_nf: valorTotalNf,
          valor_liquido: valorLiquido,
        };

        const updateExistingNota = async (existing: ExistingNota): Promise<Response> => {
          // Only what this payload carries is written; manual fields (bank, status) are never
          // touched, and a cancelled invoice only receives its files, so it is not reactivated.
          const impostosEnviados = [
            d.valor_icms, d.valor_icms_st, d.valor_ipi, d.valor_pis, d.valor_cofins,
            d.valor_iss, d.valor_ibs, d.valor_cbs, d.valor_is,
          ].some((v) => v !== undefined);
          const totalEnviado = d.valor_total_nf ?? d.valor_produtos_servicos;
          const impostosTotal =
            d.total_impostos ?? (impostosEnviados ? totalImpostos : undefined);
          // Identificação da nota não muda na atualização.
          const dadosNota: Record<string, unknown> = { ...row };
          delete dadosNota.numero_nf;
          delete dadosNota.cnpj_emissor;
          delete dadosNota.tipo_nota;
          const recebido: Record<string, unknown> = {
            ...dadosNota,
            valor_produtos_servicos: d.valor_produtos_servicos,
            valor_icms: d.valor_icms,
            valor_icms_st: d.valor_icms_st,
            valor_ipi: d.valor_ipi,
            valor_pis: d.valor_pis,
            valor_cofins: d.valor_cofins,
            valor_iss: d.valor_iss,
            valor_ibs: d.valor_ibs,
            valor_cbs: d.valor_cbs,
            valor_is: d.valor_is,
            total_impostos: impostosTotal,
            valor_total_nf: totalEnviado,
            valor_liquido:
              d.valor_liquido ??
              (totalEnviado !== undefined && impostosTotal !== undefined
                ? totalEnviado - impostosTotal
                : undefined),
          };
          const patch = montarAtualizacaoNotaReenviada(
            existing,
            recebido,
          ) as FaturamentoNotaUpdate;
          const numeroExistente = normalizarNumeroNf(existing.numero_nf);
          if (numeroExistente !== existing.numero_nf) patch.numero_nf = numeroExistente;
          if (Object.keys(patch).length === 0) {
            return json({ ok: true, record: { numero_nf: numeroNf, status_nota: existing.status_nota } });
          }
          patch.updated_at = new Date().toISOString();
          const { data, error } = await supabaseAdmin
            .from("faturamento_notas")
            .update(patch)
            .eq("id", existing.id)
            .select("id, numero_nf, cnpj_emissor, tipo_nota, status_nota")
            .maybeSingle();
          if (error) {
            console.error("[receber-nota-fiscal] update error", error.message);
            return json(
              { ok: false, error: "Falha ao salvar a nota fiscal", details: error.message },
              500,
            );
          }
          return json({ ok: true, updated: true, record: data });
        };

        const { data: existing, error: lookupError } = await findExistingNota(candidate);
        if (lookupError) {
          console.error("[receber-nota-fiscal] lookup error", lookupError.message);
          return json(
            { ok: false, error: "Falha ao consultar a nota fiscal", details: lookupError.message },
            500,
          );
        }
        if (existing) return updateExistingNota(existing);

        const { data, error } = await supabaseAdmin
          .from("faturamento_notas")
          .insert(row)
          .select("id, numero_nf, cnpj_emissor, tipo_nota, status_nota")
          .maybeSingle();

        if (error?.code === "23505") {
          // Another delivery may have inserted the same invoice after the first lookup.
          const retry = await findExistingNota(candidate);
          if (retry.error) {
            console.error("[receber-nota-fiscal] retry lookup error", retry.error.message);
            return json(
              { ok: false, error: "Falha ao consultar a nota fiscal", details: retry.error.message },
              500,
            );
          }
          if (retry.data) return updateExistingNota(retry.data);
        }

        if (error) {
          console.error("[receber-nota-fiscal] insert error", error.message);
          return json(
            { ok: false, error: "Falha ao salvar a nota fiscal", details: error.message },
            500,
          );
        }

        return json({ ok: true, record: data });
      },
    },
  },
});