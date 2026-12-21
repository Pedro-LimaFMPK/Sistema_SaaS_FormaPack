/**
 * Porte de S2 src/lib/audit.functions.ts sobre a tabela `auditoria` do sistema
 * novo. O usuário vem sempre da sessão (registrar_auditoria usa auth.uid());
 * nome, login, IP e dispositivo vão em `detalhes`, como no S2.
 */
import { createServerFn } from "@tanstack/react-start";
import { exigirLogin } from "@/lib/supabase/middleware";
import { descreverDispositivo, type AcaoAuditoria } from "./configuracoes";

export const registrarAuditoriaFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator((d: { acao: AcaoAuditoria; entidade: string; texto?: string | null }) => {
    if (!d?.acao || !d?.entidade) throw new Error("Dados de auditoria inválidos.");
    return {
      acao: String(d.acao).slice(0, 40),
      entidade: String(d.entidade).slice(0, 300),
      texto: d.texto ? String(d.texto).slice(0, 2000) : null,
    };
  })
  .handler(async ({ data, context }) => {
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const ip =
      (getRequestHeader("cf-connecting-ip") ??
        getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
        getRequestHeader("x-real-ip")) ||
      null;
    const dispositivo = descreverDispositivo(getRequestHeader("user-agent") ?? null);
    const { data: perfil } = await context.supabase
      .from("perfis")
      .select("nome, email")
      .eq("id", context.userId)
      .maybeSingle();
    const { error } = await context.supabase.rpc("registrar_auditoria", {
      _acao: data.acao,
      _entidade: data.entidade,
      _detalhes: {
        texto: data.texto,
        nome: perfil?.nome ?? perfil?.email ?? null,
        email: perfil?.email ?? null,
        ip,
        dispositivo,
      },
    });
    if (error) throw new Error("Não foi possível registrar a auditoria.");
    return { ok: true as const };
  });
