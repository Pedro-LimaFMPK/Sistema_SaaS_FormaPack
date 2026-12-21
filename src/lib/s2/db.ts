import { exigirBanco } from "@/lib/gravacao";

/**
 * Cliente do banco no navegador para o código portado do S2 (lá era o objeto
 * `supabase`). Com a sessão do usuário: quem decide o acesso é o RLS.
 * No modo prévia falha com mensagem clara (nada é gravado).
 */
export function db() {
  return exigirBanco();
}
