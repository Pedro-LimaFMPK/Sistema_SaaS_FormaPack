import { createClient } from "@supabase/supabase-js";

/**
 * Cliente com a chave service_role: ignora o RLS. SÓ em código de servidor
 * (arquivos *.server.ts e funções de servidor). Falha se a chave não existir.
 */
function criar() {
  const url = process.env.SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error("SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórias no servidor.");
  return createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
}

let cliente: ReturnType<typeof criar> | undefined;
export const supabaseAdmin = new Proxy({} as ReturnType<typeof criar>, {
  get(_, prop, receiver) {
    cliente ??= criar();
    return Reflect.get(cliente, prop, receiver);
  },
});
