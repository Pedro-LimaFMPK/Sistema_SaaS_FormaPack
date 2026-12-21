/**
 * Representantes comerciais (D-028). Cadastro em Cadastros → Representantes;
 * cada cliente aponta para um (`clientes.representante_id`). "Formapack" é a
 * conta da casa.
 */
import { nomeCanonicoRepresentante } from "./clientes";

export interface Representante {
  id: string;
  nome: string;
  email: string | null;
  telefone: string | null;
  comissao_padrao_pct: number;
  meta_mensal: number | null;
  ativo: boolean;
}

export const COLUNAS_REPRESENTANTE =
  "id, nome, email, telefone, comissao_padrao_pct, meta_mensal, ativo";

/** Chave de comparação de nomes: sem acentos, espaços simples, minúsculas. */
export const chaveNome = (nome: string | null | undefined) =>
  String(nome ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/** Representante de mesmo nome (já com os apelidos do D-028 resolvidos). */
export function acharPorNome<T extends Pick<Representante, "nome">>(
  lista: T[],
  nome: string | null | undefined,
): T | undefined {
  const alvo = chaveNome(nomeCanonicoRepresentante(String(nome ?? "")));
  if (!alvo) return undefined;
  return lista.find((r) => chaveNome(r.nome) === alvo);
}

/** Nomes da importação que ainda não têm cadastro (sem repetir), no formato canônico. */
export function nomesSemCadastro(nomes: (string | null | undefined)[], lista: Representante[]) {
  const vistos = new Map<string, string>();
  for (const n of nomes) {
    const canon = nomeCanonicoRepresentante(String(n ?? ""));
    const k = chaveNome(canon);
    if (!k || vistos.has(k) || acharPorNome(lista, canon)) continue;
    vistos.set(k, canon);
  }
  return [...vistos.values()];
}
