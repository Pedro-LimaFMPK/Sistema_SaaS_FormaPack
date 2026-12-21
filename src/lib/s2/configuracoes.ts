/**
 * Regras puras de Configurações portadas do S2 (configuracoes.tsx, sectors.ts,
 * audit.functions.ts), sobre o modelo de acesso do sistema novo
 * (perfis, usuario_papeis, setores_acesso, setor_modulos).
 */
import type { Papel } from "@/lib/acesso";

export const PAPEIS: Papel[] = ["admin", "gestor", "usuario", "operador"];

/** Regras de senha exibidas na redefinição (S2, iguais). */
export function regrasSenha(senha: string, nome: string, email: string) {
  const lower = senha.toLowerCase();
  const n = nome.trim().toLowerCase();
  const u = (email.split("@")[0] ?? "").toLowerCase();
  const contemIdentidade =
    (!!n && n.length >= 3 && lower.includes(n)) || (!!u && u.length >= 3 && lower.includes(u));
  return [
    { rotulo: "No mínimo 8 caracteres", ok: senha.length >= 8 },
    { rotulo: "Pelo menos 1 letra maiúscula (A-Z)", ok: /[A-Z]/.test(senha) },
    {
      rotulo: "Pelo menos 1 caractere especial (@, #, $, %, &...)",
      ok: /[^A-Za-z0-9]/.test(senha),
    },
    {
      rotulo: "Não conter o nome do usuário nem o e-mail",
      ok: senha.length > 0 && !contemIdentidade,
    },
  ];
}

export const senhaValida = (senha: string, nome: string, email: string) =>
  regrasSenha(senha, nome, email).every((r) => r.ok);

/** Mensagens do Auth traduzidas (S2 traduzErroAuth). */
export function traduzErroAuth(mensagem: string): string {
  const m = mensagem.toLowerCase();
  if (m.includes("weak_password") || m.includes("weak password"))
    return "Esta senha é muito fraca ou fácil de adivinhar. Escolha uma senha mais forte.";
  if (m.includes("at least 6 characters") || m.includes("password should be"))
    return "A senha deve ter no mínimo 8 caracteres.";
  if (m.includes("same password")) return "A nova senha não pode ser igual à senha atual.";
  if (m.includes("already been registered") || m.includes("already registered"))
    return "Já existe um usuário com este e-mail.";
  if (m.includes("not authorized") || m.includes("unauthorized"))
    return "Você não tem permissão para realizar esta ação.";
  if (m.includes("rate limit") || m.includes("too many requests"))
    return "Muitas tentativas. Aguarde alguns instantes e tente novamente.";
  return mensagem && /[àáâãçéêíóôõú]/i.test(mensagem)
    ? mensagem
    : "Não foi possível concluir a operação. Tente novamente.";
}

/** Nome do setor → slug estável (S2 slugify). */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** "Navegador · Sistema" a partir do user agent (S2 describeDevice). */
export function descreverDispositivo(ua: string | null): string | null {
  if (!ua) return null;
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : /Firefox\//.test(ua)
            ? "Firefox"
            : "Navegador";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad|iOS/.test(ua)
        ? "iOS"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "Sistema desconhecido";
  return `${browser} · ${os}`;
}

export type AcaoAuditoria = "CRIOU" | "EDITOU" | "EXCLUIU" | "DESATIVOU" | "REATIVOU" | "CONVIDOU";

export type AlteracaoUsuario = {
  userId: string;
  nome: string;
  setorId: string | null;
  modulos: string[] | null;
  papeis: Papel[];
};

export type EstadoUsuario = {
  setorId: string | null;
  modulos: string[] | null;
  papeis: Papel[];
};

const mesmos = (a: readonly string[] | null, b: readonly string[] | null) =>
  JSON.stringify(a ? [...a].sort() : null) === JSON.stringify(b ? [...b].sort() : null);

/**
 * Ninguém altera o próprio setor, módulos ou papéis (no S2 o usuário podia,
 * pela política profiles_update_own). Só o nome pode mudar na própria conta.
 */
export function erroAlteracaoPropria(
  quemAltera: string,
  alteracao: AlteracaoUsuario,
  atual: EstadoUsuario,
): string | null {
  if (quemAltera !== alteracao.userId) return null;
  if (
    alteracao.setorId !== atual.setorId ||
    !mesmos(alteracao.modulos, atual.modulos) ||
    !mesmos(alteracao.papeis, atual.papeis)
  ) {
    return "Você não pode alterar o próprio setor, módulos ou papéis. Peça a outro administrador.";
  }
  return null;
}

/** Valida e normaliza os dados de convite/edição. */
export function validarUsuario(d: {
  email?: string;
  papeis: string[];
  modulos: string[] | null;
  modulosValidos: readonly string[];
}): string | null {
  if (d.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim()))
    return "Informe um e-mail válido.";
  if (!d.papeis.length) return "Escolha ao menos um papel.";
  if (d.papeis.some((p) => !PAPEIS.includes(p as Papel))) return "Papel inválido.";
  if (d.modulos && d.modulos.some((m) => !d.modulosValidos.includes(m))) return "Módulo inválido.";
  return null;
}

/** Ao escolher o setor, os módulos padrão dele já vêm marcados (S2 aplicarSetor). */
export function modulosDoSetor(
  setorId: string | null,
  setorModulos: { setor_id: string; modulo_slug: string }[],
): string[] {
  if (!setorId) return [];
  return setorModulos.filter((s) => s.setor_id === setorId).map((s) => s.modulo_slug);
}
