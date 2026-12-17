// Define um usuário como administrador. Roda só na máquina de quem administra,
// com a service_role do .env.local (nunca no navegador).
//
//   npm run criar-admin -- email@formapack.ind.br
//
// Se o usuário ainda não existir no Auth, ele é convidado por e-mail (o Supabase
// envia o link para ele definir a senha). Nenhuma senha passa por este script.
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.argv[2]?.trim().toLowerCase();

if (!url || !chave) {
  console.error("Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local.");
  process.exit(1);
}
if (!email || !email.includes("@")) {
  console.error("Informe o e-mail: npm run criar-admin -- email@formapack.ind.br");
  process.exit(1);
}

const db = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });

async function acharUsuario() {
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const u = data.users.find((x) => x.email?.toLowerCase() === email);
    if (u || data.users.length < 200) return u;
  }
}

let usuario = await acharUsuario();
if (!usuario) {
  const { data, error } = await db.auth.admin.inviteUserByEmail(email);
  if (error) throw error;
  usuario = data.user;
  console.log(`Convite enviado para ${email}.`);
}

const { error } = await db
  .from("usuario_papeis")
  .upsert({ user_id: usuario.id, papel: "admin" }, { onConflict: "user_id,papel" });
if (error) throw error;

await db.from("auditoria").insert({
  user_id: null,
  acao: "papel_admin_concedido",
  entidade: "usuario_papeis",
  detalhes: { email, via: "scripts/criar-admin.mjs" },
});

console.log(`${email} agora é administrador.`);
