import { isClienteSemNome, isNotaServico } from "./faturamento";

/** Fields only people fill in the app: an automatic resend never writes them. */
export const CAMPOS_MANUAIS_NOTA = [
  "banco_id",
  "status_nota",
  "segmento_obs",
  "observacoes_adicionais",
] as const;

/** Supporting files, the only fields a resend may add to a cancelled invoice. */
export const CAMPOS_ARQUIVO_NOTA = [
  "pdf_path",
  "pdf_name",
  "pdf_url",
  "xml_path",
  "xml_name",
  "xml_url",
  "xml_hash",
  "xml_cancelamento_url",
] as const;

type NotaExistente = {
  status_nota?: string | null;
  categoria_operacao?: string | null;
  tipo_nota?: string | null;
  cfop?: string | null;
  cliente_nome?: string | null;
};

const vazio = (v: unknown) => v === null || v === undefined || v === "";

/**
 * Builds the update for an invoice the integration sends again. Only values the payload
 * actually carries are written, so nothing stored is blanked; manual fields are never
 * touched; a filled category is kept (service invoices always use their own category);
 * a cancelled invoice only receives files; the client name is written only while the
 * stored one is empty or the "TOMADOR CNPJ..." placeholder and the incoming name is real
 * (cancelled invoices included).
 */
export function montarAtualizacaoNotaReenviada<T extends Record<string, unknown>>(
  existente: NotaExistente,
  recebido: T,
): Partial<T> {
  const cancelada = existente.status_nota === "Cancelada";
  const arquivos = new Set<string>(CAMPOS_ARQUIVO_NOTA);
  const manuais = new Set<string>(CAMPOS_MANUAIS_NOTA);
  const servico = isNotaServico(
    (recebido["tipo_nota"] as string | undefined) ?? existente.tipo_nota,
    (recebido["cfop"] as string | undefined) ?? existente.cfop,
  );
  const patch: Record<string, unknown> = {};
  for (const [campo, valor] of Object.entries(recebido)) {
    if (vazio(valor) || manuais.has(campo)) continue;
    if (campo === "cliente_nome") {
      if (
        typeof valor === "string" &&
        !isClienteSemNome(valor) &&
        isClienteSemNome(existente.cliente_nome) &&
        valor !== existente.cliente_nome
      ) {
        patch[campo] = valor;
      }
      continue;
    }
    if (cancelada && !arquivos.has(campo)) continue;
    if (campo === "categoria_operacao" && !servico && !vazio(existente.categoria_operacao))
      continue;
    patch[campo] = valor;
  }
  return patch as Partial<T>;
}
