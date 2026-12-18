import { MODO_PREVIA } from "@/lib/previa";
import { supabase } from "@/lib/supabase/client";

/** Erro com mensagem pronta para o usuário. */
export class ErroGravacao extends Error {}

/** No modo prévia não há banco: nada é gravado. */
export function exigirBanco() {
  if (MODO_PREVIA) {
    throw new ErroGravacao(
      "Modo prévia: as alterações não são gravadas. Entre com um usuário do banco para editar.",
    );
  }
  return supabase();
}

type ErroPostgrest = { code?: string; message?: string } | null;

/** Traduz erros do banco para mensagens que dizem o que fazer. */
export function mensagemErro(
  erro: ErroPostgrest,
  duplicado = "Já existe um cadastro com esses dados.",
): string {
  if (!erro) return "";
  if (erro.code === "23505") return duplicado;
  if (erro.code === "42501" || /row-level security/i.test(erro.message ?? ""))
    return "Seu usuário não tem permissão para alterar este cadastro. Fale com o administrador.";
  if (erro.code === "23514") return "Algum campo está fora do formato aceito. Confira os dados.";
  return "Não foi possível salvar. Tente de novo em instantes.";
}

export function textoErro(e: unknown): string {
  return e instanceof ErroGravacao
    ? e.message
    : "Não foi possível salvar. Tente de novo em instantes.";
}

export const digitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");
export const vazioParaNulo = (v: unknown) => {
  const s = String(v ?? "").trim();
  return s ? s : null;
};
/** "1,5" ou "1.5" → 1.5; vazio → null. */
export function numeroOuNulo(v: unknown): number | null {
  const s = String(v ?? "")
    .trim()
    .replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
