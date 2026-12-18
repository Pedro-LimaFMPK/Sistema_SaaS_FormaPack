/** Porte de S1 src/lib/acabamentos.ts (aplicações como slugs do cadastro v2). */
import { queryOptions } from "@tanstack/react-query";
import { lerTabela } from "@/lib/cadastros/dados";
import { mapCategoryToApplication } from "./substratos";
import { FINISHINGS, type FinishingGroup } from "./pricing";

export interface Acabamento {
  id: string;
  nome: string;
  grupo: string | null;
  aplicacoes: string[];
  ativo: boolean;
  codigo: string | null;
  valor_unitario?: number | null;
  unidade_cobranca?: "m2" | "un" | "kg" | "folha" | null;
  prazo_entrega_dias?: number | null;
}

export const ACABAMENTO_GRUPOS = [
  "Vernizes",
  "Laminação",
  "Estampagem / Hotstamping",
  "Relevos",
  "Estruturais & Acessórios",
];
export const ACABAMENTO_APLICACOES = ["Caixas Rígidas", "Cartuchos", "Sacolas", "Food / Alimentício", "Outros"];

export const acabamentosQuery = (somenteAtivos: boolean) =>
  queryOptions({
    queryKey: ["acabamentos", somenteAtivos],
    queryFn: (): Promise<Acabamento[]> =>
      lerTabela<Acabamento>("acabamentos", {
        ordem: ["grupo", "nome"],
        select: "id,nome,grupo,aplicacoes,ativo,codigo,valor_unitario,unidade_cobranca,prazo_entrega_dias",
        somente: somenteAtivos ? { ativo: true } : undefined,
      }),
  });

/** Slug estável do grupo, usado no id dinâmico e nas regras de campos condicionais. */
const GRUPO_SLUG: Record<string, string> = {
  Vernizes: "vernizes",
  Laminação: "laminacao",
  "Estampagem / Hotstamping": "hotstamping",
  Relevos: "relevos",
  "Estruturais & Acessórios": "estruturais",
};

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function acabamentoGrupoSlug(grupo?: string | null): string {
  if (!grupo) return "outros";
  return GRUPO_SLUG[grupo] ?? slugify(grupo) ?? "outros";
}

/**
 * Id persistido em config.finishings. Acabamentos legados usam o 'codigo' (compatível com
 * regras de preço e PDFs); os novos usam 'novo:<grupo>:<nome codificado>', mantendo o rótulo
 * recuperável sem consulta ao banco.
 */
export function acabamentoFinishingId(a: Acabamento): string {
  if (a.codigo) return a.codigo;
  return `novo:${acabamentoGrupoSlug(a.grupo)}:${encodeURIComponent(a.nome)}`;
}

/** Grupo legado (pricing) equivalente — usado para o toggle "Aplicar no Verso / Interno". */
export function acabamentoLegacyGroup(a: Acabamento): FinishingGroup {
  const legacy = a.codigo ? FINISHINGS.find((f) => f.id === a.codigo) : undefined;
  if (legacy) return legacy.group;
  const slug = acabamentoGrupoSlug(a.grupo);
  if (slug === "vernizes") return "varnish";
  if (slug === "laminacao") return "lamination";
  if (slug === "hotstamping") return "hotstamping";
  return "structural";
}

/** Lista estrita da SOD: só acabamentos com a tag da categoria, ordenados por grupo e nome. */
export function acabamentosDaCategoria(
  list: Acabamento[],
  categoria?: string | null,
): Acabamento[] {
  const app = mapCategoryToApplication(categoria);
  if (!app) return [];
  return list
    .filter((a) => Array.isArray(a.aplicacoes) && a.aplicacoes.includes(app))
    .sort(
      (x, y) =>
        (x.grupo ?? "").localeCompare(y.grupo ?? "", "pt-BR") ||
        x.nome.localeCompare(y.nome, "pt-BR"),
    );
}

/** Comparação de nomes de acabamento (case-insensitive / trim). */
export function normAcabamento(nome: string): string {
  return nome.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
}

/** Grupos fixos de exibição da F8 (Seção 4). */
export const F8_GRUPOS = [
  "Vernizes",
  "Laminações",
  "Hotstamping",
  "Estruturais & Acessórios",
  "Outros Acabamentos",
] as const;

/** Enquadra o grupo cadastrado num dos grupos da F8; desconhecidos vão para "Outros Acabamentos". */
export function f8GrupoDe(grupo?: string | null): (typeof F8_GRUPOS)[number] {
  const slug = acabamentoGrupoSlug(grupo);
  if (slug === "vernizes") return "Vernizes";
  if (slug === "laminacao" || /lamina/.test(slug)) return "Laminações";
  if (slug === "hotstamping" || /hot/.test(slug)) return "Hotstamping";
  if (slug === "estruturais" || slug === "relevos" || /relevo|estrutur|acess/.test(slug))
    return "Estruturais & Acessórios";
  return "Outros Acabamentos";
}

/**
 * Mescla os grupos base da F8 com o catálogo do banco. `labelFor` devolve o rótulo usado na F8
 * (acabamentos legados mantêm o rótulo histórico); nomes repetidos (case-insensitive) não duplicam.
 */
export function buildF8AcabamentoGroups(
  base: { label: string; options: string[] }[],
  catalogo: Acabamento[],
  labelFor: (a: Acabamento) => string,
): { label: string; options: string[] }[] {
  const groups = F8_GRUPOS.map((label) => ({
    label,
    options: [...(base.find((g) => g.label === label)?.options ?? [])],
  }));
  const seen = new Set(groups.flatMap((g) => g.options.map(normAcabamento)));
  for (const a of catalogo) {
    const label = labelFor(a).trim();
    if (!label || seen.has(normAcabamento(label))) continue;
    seen.add(normAcabamento(label));
    groups.find((g) => g.label === f8GrupoDe(a.grupo))!.options.push(label);
  }
  return groups.filter((g) => g.options.length > 0);
}

/** Nome legível de um id 'novo:<grupo>:<nome>' salvo pela SOD; null para ids legados. */
export function nomeDeFinishingNovo(id: string): string | null {
  if (!id.startsWith("novo:")) return null;
  const raw = id.split(":").slice(2).join(":");
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
