import { useQuery } from "@tanstack/react-query";
import { logAudit } from "./auditoria";
import { db } from "./db";
import type { Banco } from "./tipos";

export type { Banco };

export const BANCOS_QUERY_KEY = ["bancos_faturamento"] as const;

/** Bank filter values: every invoice, only those without a bank, or one bank id. */
export const BANCO_FILTER_TODOS = "todos";
export const BANCO_FILTER_SEM = "sem";

/** Comparison key for bank names: ignores case, accents and repeated spaces. */
export function normalizeNomeBanco(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/** True when another bank already uses this name. */
export function isNomeBancoDuplicado(nome: string, existentes: Pick<Banco, "nome">[]): boolean {
  const key = normalizeNomeBanco(nome);
  return existentes.some((b) => normalizeNomeBanco(b.nome) === key);
}

export function matchesBancoFilter(nota: { banco_id: string | null }, filter: string): boolean {
  if (filter === BANCO_FILTER_TODOS) return true;
  if (filter === BANCO_FILTER_SEM) return !nota.banco_id;
  return nota.banco_id === filter;
}

/** Options for a bank picker: active banks plus the one already selected, even if inactive. */
export function bancosSelecionaveis(bancos: Banco[], selecionadoId: string | null): Banco[] {
  return bancos.filter((b) => b.ativo || b.id === selecionadoId);
}

/** Number of invoices linked to each bank. */
export function contarUsoPorBanco(notas: { banco_id: string | null }[]): Record<string, number> {
  const uso: Record<string, number> = {};
  for (const n of notas) {
    if (n.banco_id) uso[n.banco_id] = (uso[n.banco_id] ?? 0) + 1;
  }
  return uso;
}

/** Clean form of a typed bank name: trimmed, single spaces. */
export function limparNomeBanco(nome: string): string {
  return nome.trim().replace(/\s+/g, " ");
}

export function mensagemBancoDuplicado(nome: string): string {
  return `Já existe um banco cadastrado com o nome "${nome}".`;
}

/** Thrown when the name is empty or already taken; the message is shown to the user as is. */
export class BancoInvalidoError extends Error {}

const UNIQUE_VIOLATION = "23505";

/** Registers a bank, refusing empty and repeated names, and returns the saved row. */
export async function cadastrarBanco(
  nome: string,
  existentes: Pick<Banco, "nome">[],
): Promise<Banco> {
  const clean = limparNomeBanco(nome);
  if (!clean) throw new BancoInvalidoError("Informe o nome do banco.");
  if (isNomeBancoDuplicado(clean, existentes)) {
    throw new BancoInvalidoError(mensagemBancoDuplicado(clean));
  }
  const { data, error } = await db()
    .from("bancos_faturamento")
    .insert({ nome: clean })
    .select("*")
    .single();
  if (error?.code === UNIQUE_VIOLATION) throw new BancoInvalidoError(mensagemBancoDuplicado(clean));
  if (error) throw error;
  await logAudit("CRIOU", `bancos_faturamento:${clean}`, `Cadastro do banco ${clean}.`);
  return data as Banco;
}

/**
 * Banks are only loaded for those who may manage them. The page loads the list
 * once and hands it to every row; rows never query banks themselves.
 */
export function useBancos(enabled: boolean) {
  return useQuery({
    enabled,
    staleTime: 5 * 60_000,
    queryKey: BANCOS_QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await db()
        .from("bancos_faturamento")
        .select("*")
        .order("created_at")
        .order("nome");
      if (error) throw error;
      return (data ?? []) as Banco[];
    },
  });
}
