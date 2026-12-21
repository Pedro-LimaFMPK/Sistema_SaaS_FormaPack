/**
 * Porte de S2 src/lib/admin-users.functions.ts sobre o modelo de acesso do
 * sistema novo. Só administrador; a chave service_role só existe aqui (servidor).
 * Mudanças em relação ao S2:
 *  - "Novo usuário" vira convite por e-mail (o usuário define a própria senha).
 *  - Ninguém altera o próprio setor, módulos ou papéis (no S2 podia).
 *  - D-024 (provisória): enquanto valer, todo usuário mantém o papel admin.
 */
import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Papel } from "@/lib/acesso";
import { MODULOS } from "@/lib/modulos";
import { exigirLogin } from "@/lib/supabase/middleware";
import { erroAlteracaoPropria, senhaValida, validarUsuario } from "./configuracoes";

/**
 * D-024: todos administradores até a D-009. Quando a D-009 for decidida, troque
 * para `false` (junto com a migração que muda o gatilho novo_usuario).
 */
export const D024_TODOS_ADMIN = true;

const MODULOS_VALIDOS = MODULOS.map((m) => m.slug);

export function papeisEfetivos(papeis: Papel[]): Papel[] {
  const s = new Set<Papel>(papeis);
  if (D024_TODOS_ADMIN) s.add("admin");
  if (!s.size) s.add("usuario");
  return [...s];
}

async function exigirAdmin(db: SupabaseClient) {
  const { data, error } = await db.rpc("eh_admin");
  if (error) throw new Error("Não foi possível conferir o seu acesso.");
  if (data !== true) throw new Error("Acesso restrito a administradores.");
}

async function admin() {
  const { supabaseAdmin } = await import("@/lib/supabase/admin.server");
  return supabaseAdmin;
}

async function gravarPapeis(db: SupabaseClient, userId: string, papeis: Papel[]) {
  const finais = papeisEfetivos(papeis);
  const { error: e1 } = await db
    .from("usuario_papeis")
    .delete()
    .eq("user_id", userId)
    .not("papel", "in", `(${finais.join(",")})`);
  if (e1) throw new Error("Não foi possível atualizar os papéis.");
  const { error: e2 } = await db.from("usuario_papeis").upsert(
    finais.map((papel) => ({ user_id: userId, papel })),
    { onConflict: "user_id,papel", ignoreDuplicates: true },
  );
  if (e2) throw new Error("Não foi possível atualizar os papéis.");
}

export type UsuarioLista = {
  id: string;
  nome: string | null;
  email: string | null;
  setor_id: string | null;
  modulos_liberados: string[] | null;
  ativo: boolean;
  papeis: Papel[];
};

export const listarUsuariosFn = createServerFn({ method: "GET" })
  .middleware([exigirLogin])
  .handler(async ({ context }) => {
    await exigirAdmin(context.supabase);
    const db = await admin();
    const [{ data: perfis, error: e1 }, { data: papeis, error: e2 }] = await Promise.all([
      db.from("perfis").select("id, nome, email, setor_id, modulos_liberados, ativo").order("nome"),
      db.from("usuario_papeis").select("user_id, papel"),
    ]);
    if (e1 || e2) throw new Error("Não foi possível carregar os usuários.");
    return {
      meuId: context.userId,
      d024: D024_TODOS_ADMIN,
      usuarios: (perfis ?? []).map((p) => ({
        ...p,
        papeis: (papeis ?? []).filter((r) => r.user_id === p.id).map((r) => r.papel as Papel),
      })) as UsuarioLista[],
    };
  });

export const convidarUsuarioFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator(
    (d: {
      nome: string;
      email: string;
      setorId: string | null;
      modulos: string[] | null;
      papeis: Papel[];
    }) => {
      const erro = validarUsuario({
        email: d?.email ?? "",
        papeis: d?.papeis ?? [],
        modulos: d?.modulos ?? null,
        modulosValidos: MODULOS_VALIDOS,
      });
      if (erro) throw new Error(erro);
      return d;
    },
  )
  .handler(async ({ data, context }) => {
    await exigirAdmin(context.supabase);
    const db = await admin();
    const email = data.email.trim().toLowerCase();
    const nome = data.nome?.trim() || null;
    const redirectTo = process.env.APP_URL ? `${process.env.APP_URL}/login` : undefined;
    const { data: convite, error } = await db.auth.admin.inviteUserByEmail(email, {
      data: { nome },
      redirectTo,
    });
    if (error) throw new Error(error.message);
    const id = convite.user?.id;
    if (!id) throw new Error("Não foi possível convidar o usuário.");
    // O gatilho novo_usuario já criou o perfil; completa com setor e módulos.
    const { error: pErr } = await db.from("perfis").upsert({
      id,
      email,
      nome,
      setor_id: data.setorId,
      modulos_liberados: data.modulos?.length ? data.modulos : null,
    });
    if (pErr) throw new Error("Usuário convidado, mas o perfil não foi salvo. Edite o usuário.");
    await gravarPapeis(db, id, data.papeis);
    return { ok: true as const };
  });

export const atualizarUsuarioFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator(
    (d: {
      userId: string;
      nome: string;
      setorId: string | null;
      modulos: string[] | null;
      papeis: Papel[];
    }) => {
      if (!d?.userId) throw new Error("Dados inválidos.");
      const erro = validarUsuario({
        papeis: d.papeis ?? [],
        modulos: d.modulos ?? null,
        modulosValidos: MODULOS_VALIDOS,
      });
      if (erro) throw new Error(erro);
      return d;
    },
  )
  .handler(async ({ data, context }) => {
    await exigirAdmin(context.supabase);
    const db = await admin();
    const [{ data: perfil }, { data: papeis }] = await Promise.all([
      db.from("perfis").select("setor_id, modulos_liberados").eq("id", data.userId).maybeSingle(),
      db.from("usuario_papeis").select("papel").eq("user_id", data.userId),
    ]);
    const modulos = data.modulos?.length ? data.modulos : null;
    const erro = erroAlteracaoPropria(
      context.userId,
      { ...data, modulos, papeis: papeisEfetivos(data.papeis) },
      {
        setorId: perfil?.setor_id ?? null,
        modulos: perfil?.modulos_liberados ?? null,
        papeis: (papeis ?? []).map((p) => p.papel as Papel),
      },
    );
    if (erro) throw new Error(erro);
    const { error } = await db
      .from("perfis")
      .update({
        nome: data.nome?.trim() || null,
        setor_id: data.setorId,
        modulos_liberados: modulos,
      })
      .eq("id", data.userId);
    if (error) throw new Error("Não foi possível salvar o usuário.");
    if (data.userId !== context.userId) await gravarPapeis(db, data.userId, data.papeis);
    return { ok: true as const };
  });

export const redefinirSenhaFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator((d: { userId: string; senha: string; nome: string; email: string }) => {
    if (!d?.userId || !senhaValida(d.senha ?? "", d.nome ?? "", d.email ?? ""))
      throw new Error("A nova senha não atende às regras.");
    return d;
  })
  .handler(async ({ data, context }) => {
    await exigirAdmin(context.supabase);
    const db = await admin();
    const { error } = await db.auth.admin.updateUserById(data.userId, { password: data.senha });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const alterarAtivoFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator((d: { userId: string; ativo: boolean }) => {
    if (!d?.userId || typeof d.ativo !== "boolean") throw new Error("Dados inválidos.");
    return d;
  })
  .handler(async ({ data, context }) => {
    await exigirAdmin(context.supabase);
    if (data.userId === context.userId && !data.ativo)
      throw new Error("Você não pode desativar a própria conta.");
    const db = await admin();
    const { error } = await db.from("perfis").update({ ativo: data.ativo }).eq("id", data.userId);
    if (error) throw new Error("Não foi possível alterar o acesso.");
    const { error: banErr } = await db.auth.admin.updateUserById(data.userId, {
      ban_duration: data.ativo ? "none" : "876000h",
    });
    if (banErr) throw new Error(banErr.message);
    return { ok: true as const };
  });
