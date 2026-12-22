import { useTabela } from "@/lib/cadastros/dados";

/**
 * Insumos por grupo (D-030): um cadastro por material, sem fornecedor e sem medida
 * no nome. Quem fornece cada insumo fica em `insumo_fornecedores`.
 */
export interface GrupoInsumo {
  id: string;
  nome: string;
  grupo_pai_id: string | null;
  ordem: number;
}

export interface Insumo {
  id: string;
  nome: string | null;
  uso: string | null;
  grupo_id: string | null;
}

export interface FornecedorCompras {
  id: string;
  nome: string;
  telefone_comercial: string | null;
  emails_comercial: string[] | null;
  insumo_fornecedores: { insumo: { nome: string | null } | null }[] | null;
}

export const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");

export function useGruposInsumo() {
  return useTabela<GrupoInsumo>("grupos_insumo", { ordem: ["ordem", "nome"] });
}

export function useInsumos() {
  return useTabela<Insumo>("insumos", {
    ordem: ["nome"],
    somente: { ativo: true },
    select: "id, nome, uso, grupo_id",
  });
}

export function useFornecedoresCompras() {
  return useTabela<FornecedorCompras>("fornecedores", {
    ordem: ["nome"],
    somente: { ativo: true },
    select:
      "id, nome, telefone_comercial, emails_comercial, insumo_fornecedores(insumo:insumos(nome))",
  });
}

/** "Plastificação › BOPP" para um tipo; só o nome para um grupo de primeiro nível. */
export function caminhoGrupo(grupos: GrupoInsumo[], id: string | null): string | null {
  const g = grupos.find((x) => x.id === id);
  if (!g) return null;
  const pai = g.grupo_pai_id ? grupos.find((x) => x.id === g.grupo_pai_id) : null;
  return pai ? `${pai.nome} › ${g.nome}` : g.nome;
}

export function nomesInsumos(f: FornecedorCompras): string[] {
  return (f.insumo_fornecedores ?? [])
    .map((l) => l.insumo?.nome)
    .filter((n): n is string => !!n)
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
}
