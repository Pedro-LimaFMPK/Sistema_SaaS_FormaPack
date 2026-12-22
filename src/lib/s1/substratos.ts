/** Porte de S1 src/lib/substratos.ts (aplicações como slugs do cadastro v2). */
import { queryOptions } from "@tanstack/react-query";
import { lerTabela } from "@/lib/cadastros/dados";
import { BUDGET_SUBSTRATES } from "./substratos-legado";

export interface Substrato {
  id: string;
  nome: string;
  categoria: string | null;
  valor_unitario: number;
  /** Cadastro v2: unidade de medida saiu (repetia a de cobrança). */
  unidade_cobranca: "kg" | "folha" | "m2" | "un";
  gramatura_g?: number | null;
  espessura_mm?: number | null;
  prazo_entrega_dias: number | null;
  ativo: boolean;
  aplicacoes: string[];
}

export const SUBSTRATO_CATEGORIAS = ["Papel", "Papelão", "Plástico", "EVA"];
export const SUBSTRATO_UNIDADES = ["Folha", "Placa", "Kg"];
export const SUBSTRATO_APLICACOES = [
  "Caixas Rígidas",
  "Cartuchos",
  "Sacolas",
  "Food / Alimentício",
  "Berços / Acessórios",
  "Outros",
];

/** Esclarece o alcance de cada linha na hora de marcar as aplicações. */
export const SUBSTRATO_APLICACAO_DICA: Record<string, string> = {
  Outros: "tags, envelopes, cartelas e flyers",
};

/**
 * Adaptação ao cadastro v2: as aplicações gravadas são os slugs de
 * categorias_produto (a tela mostra os rótulos de SUBSTRATO_APLICACOES).
 */
const APLICACAO_POR_CATEGORIA: Record<string, string> = {
  "caixa-rigida": "caixa-rigida",
  cartucho: "cartucho",
  sacolas: "sacola",
  "food-box": "food-box",
  "berco-cartao": "bercos-acessorios",
  "berco-parana": "bercos-acessorios",
  "berco-eva": "bercos-acessorios",
  outros: "outros",
};

/** Mantém substratos da linha do produto (ou sem tags) e coloca os marcados primeiro. */
export function filtrarPorAplicacao<T extends { aplicacoes?: string[] | null }>(
  list: T[],
  categoria?: string,
): T[] {
  const app = categoria ? APLICACAO_POR_CATEGORIA[categoria] : undefined;
  if (!app) return list;
  const tagged = list.filter((s) => s.aplicacoes?.includes(app));
  const untagged = list.filter((s) => !s.aplicacoes?.length);
  return [...tagged, ...untagged];
}

async function fetchSubstratos(onlyActive: boolean): Promise<Substrato[]> {
  return lerTabela<Substrato>("substratos", {
    ordem: ["categoria", "nome"],
    somente: onlyActive ? { ativo: true } : undefined,
  });
}

export const substratosQuery = (onlyActive = true) =>
  queryOptions({
    queryKey: ["substratos", onlyActive ? "ativos" : "todos"],
    queryFn: () => fetchSubstratos(onlyActive),
    staleTime: 60_000,
  });

/** Nome exibido do substrato de um componente (novo campo ou id legado). */
export function substratoNomeOf(c: { substratoNome?: string; substrateId?: string }): string | undefined {
  if (c.substratoNome) return c.substratoNome;
  if (!c.substrateId) return undefined;
  // Componentes antigos sem substratoNome conservam a gramatura registrada na época.
  if (c.substrateId === "klafold-276") return "Klafold 276g";
  if (c.substrateId.startsWith("db:")) return c.substrateId.slice(3);
  return BUDGET_SUBSTRATES.find((s) => s.id === c.substrateId)?.label;
}

/** Converte o nome escolhido no par {substratoNome, substrateId} mantendo o id legado do orçamento. */
export function substratoPatch(nome: string) {
  if (!nome) return { substratoNome: undefined, substrateId: undefined };
  const legacy = BUDGET_SUBSTRATES.find((s) => s.label === nome);
  return { substratoNome: nome, substrateId: legacy?.id ?? `db:${nome}` };
}

export const isPapelEspecial = (nome?: string) => !!nome && /papel especial/i.test(nome);

/** Converte a categoria do Passo 1 (id ou rótulo) na tag de aplicação dos substratos. */
export function mapCategoryToApplication(categoria?: string | null): string | undefined {
  if (!categoria) return undefined;
  if (APLICACAO_POR_CATEGORIA[categoria]) return APLICACAO_POR_CATEGORIA[categoria];
  const n = categoria.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (n.startsWith("caixa rigida")) return "caixa-rigida";
  if (n.startsWith("cartucho")) return "cartucho";
  if (n.startsWith("sacola")) return "sacola";
  if (n.startsWith("food")) return "food-box";
  if (n.startsWith("outro")) return "outros";
  return undefined;
}

/** Lista estrita da SOD: só substratos com a tag da categoria, em ordem alfabética. */
export function substratosDaCategoria<T extends { nome: string; aplicacoes?: string[] | null }>(
  list: T[],
  categoria?: string | null,
): T[] {
  const app = mapCategoryToApplication(categoria);
  if (!app) return [];
  return list
    .filter((s) => Array.isArray(s.aplicacoes) && s.aplicacoes.includes(app))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}
