import { useQuery } from "@tanstack/react-query";
import { MODULOS, type ModuloSlug } from "@/lib/modulos";
import { MODO_PREVIA, previaLogada, previaSair } from "@/lib/previa";
import { supabase } from "@/lib/supabase/client";

export type Papel = "admin" | "gestor" | "usuario" | "operador";

export const ROTULO_PAPEL: Record<Papel, string> = {
  admin: "Administrador",
  gestor: "Gestor",
  usuario: "Usuário",
  operador: "Operador",
};

export type Acesso = {
  nome: string | null;
  email: string | null;
  ativo: boolean;
  setor: string | null;
  papeis: Papel[];
  modulos: ModuloSlug[];
};

const ACESSO_PREVIA: Acesso = {
  nome: "Administrador (prévia)",
  email: "previa@formapack.local",
  ativo: true,
  setor: null,
  papeis: ["admin"],
  modulos: MODULOS.map((m) => m.slug),
};

/** Há sessão? Usado na proteção das rotas (beforeLoad). */
export async function temSessao(): Promise<boolean> {
  if (MODO_PREVIA) return previaLogada();
  const { data } = await supabase().auth.getSession();
  return !!data.session;
}

export async function sair(): Promise<void> {
  if (MODO_PREVIA) return previaSair();
  await supabase().auth.signOut();
}

async function carregarAcesso(): Promise<Acesso> {
  if (MODO_PREVIA) return ACESSO_PREVIA;
  const { data, error } = await supabase().rpc("meu_acesso");
  if (error) throw error;
  const a = data as Acesso;
  // Admin vê tudo (D-009 pendente); a lista do banco já vem assim, isto só garante a ordem.
  const ordem = MODULOS.map((m) => m.slug);
  return { ...a, modulos: ordem.filter((s) => a.modulos.includes(s)) };
}

/**
 * Papel, setor e módulos liberados do usuário logado (modelo do S2).
 * O filtro na tela é conveniência: quem garante o acesso é o RLS no banco.
 */
export function useAcesso() {
  const q = useQuery({ queryKey: ["acesso"], queryFn: carregarAcesso, staleTime: 5 * 60_000 });
  const acesso = q.data;
  const eAdmin = !!acesso?.papeis.includes("admin");
  return {
    acesso,
    carregando: q.isLoading,
    erro: q.error,
    eAdmin,
    pode: (modulo: ModuloSlug) => eAdmin || !!acesso?.modulos.includes(modulo),
    modulosLiberados: MODULOS.filter((m) => eAdmin || acesso?.modulos.includes(m.slug)),
  };
}
