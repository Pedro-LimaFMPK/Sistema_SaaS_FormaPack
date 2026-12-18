import { createMiddleware } from "@tanstack/react-start";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";

/**
 * No navegador: anexa o token da sessão a cada chamada de função de servidor.
 * Registrado como middleware global em src/start.ts.
 */
export const anexarSessao = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
});

function exigirEnv(nome: string, valor: string | undefined): string {
  if (!valor) throw new Error(`Variável de ambiente ${nome} não configurada no servidor.`);
  return valor;
}

/**
 * No servidor: exige login (Bearer) e entrega um cliente Supabase com a sessão
 * do usuário, para o RLS valer também nas funções de servidor.
 * (Porte de S1 auth-middleware.ts.)
 */
export const exigirLogin = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { getRequest } = await import("@tanstack/react-start/server");
  const url = exigirEnv("SUPABASE_URL", process.env.SUPABASE_URL);
  const chave = exigirEnv(
    "SUPABASE_PUBLISHABLE_KEY",
    process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  );
  const auth = getRequest()?.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ")) throw new Error("Sessão expirada. Entre de novo no sistema.");
  const token = auth.slice("Bearer ".length);

  const db: SupabaseClient = createClient(url, chave, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getClaims(token);
  if (error || !data?.claims?.sub) throw new Error("Sessão expirada. Entre de novo no sistema.");
  return next({ context: { supabase: db, userId: data.claims.sub } });
});
