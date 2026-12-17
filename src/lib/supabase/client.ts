import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Falha com mensagem clara se faltar variável (CLAUDE.md: nada de valor padrão). */
function exigir(nome: string, valor: string | undefined): string {
  if (!valor) {
    throw new Error(
      `Variável de ambiente ${nome} não configurada. Copie .env.example para .env.local e preencha.`,
    );
  }
  return valor;
}

let cliente: SupabaseClient | undefined;

/** Cliente do navegador: chave publicável + sessão do usuário; o RLS decide o acesso. */
export function supabase(): SupabaseClient {
  if (!cliente) {
    cliente = createClient(
      exigir("VITE_SUPABASE_URL", import.meta.env.VITE_SUPABASE_URL),
      exigir("VITE_SUPABASE_PUBLISHABLE_KEY", import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY),
      { auth: { persistSession: true, autoRefreshToken: true } },
    );
  }
  return cliente;
}
