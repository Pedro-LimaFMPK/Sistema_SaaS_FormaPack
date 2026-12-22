import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lerTabela } from "@/lib/cadastros/dados";
import { lerTabelaPrevia } from "@/lib/cadastros";
import { MODO_PREVIA } from "@/lib/previa";
import { supabase } from "@/lib/supabase/client";
import {
  n,
  type CodigoParametro,
  type ContextoPrecos,
  type Faixa,
  type Ficha,
  type Markup,
  type MaterialPreco,
  type TipoMaterial,
} from "./motor";

/** Preços e parâmetros do orçamento (Cadastros › Orçamentos, D-035). */
export interface Parametro {
  codigo: CodigoParametro;
  codigo_legado: string | null;
  grupo: string;
  nome: string;
  unidade: string;
  valor: number;
  ordem: number;
  ajuda: string | null;
  updated_at?: string;
}
export interface FaixaLinha extends Faixa {
  id: string;
}
export interface MaterialLinha extends MaterialPreco {
  id: string;
  tipo: TipoMaterial;
  codigo: string;
  unidade: string;
  preco_minimo: number;
  ativo: boolean;
}
export interface SubstratoPapel {
  id: string;
  nome: string;
  categoria: string | null;
  gramatura_g: number | null;
  valor_unitario: number | null;
  unidade_cobranca: string | null;
  ativo: boolean | null;
}
export interface Precos {
  parametros: Parametro[];
  faixas: FaixaLinha[];
  materiais: MaterialLinha[];
  substratos: SubstratoPapel[];
  markupPadrao: Markup;
}

export const TABELAS_PRECO = [
  "orcamento_parametros",
  "orcamento_faixas",
  "orcamento_materiais",
  "orcamento_configuracao",
] as const;

export const MARKUP_VAZIO: Markup = {
  encargos: [],
  lucro_pct: 0,
  desp_fin_30dd_pct: 0,
  prazos_dias: [30],
};

async function lerConfiguracao(): Promise<Markup> {
  if (MODO_PREVIA) {
    const [l] = await lerTabelaPrevia("orcamento_configuracao");
    return l ? (JSON.parse(String(l["markup"])) as Markup) : MARKUP_VAZIO;
  }
  const { data, error } = await supabase()
    .from("orcamento_configuracao")
    .select("markup")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw error;
  return (data?.markup as Markup | undefined) ?? MARKUP_VAZIO;
}

export async function carregarPrecos(): Promise<Precos> {
  const [parametros, faixas, materiais, substratos, markupPadrao] = await Promise.all([
    lerTabela<Parametro>("orcamento_parametros", { ordem: ["ordem"] }),
    lerTabela<FaixaLinha>("orcamento_faixas", { ordem: ["maquina", "etapa"] }),
    lerTabela<MaterialLinha>("orcamento_materiais", { ordem: ["tipo", "codigo"] }),
    lerTabela<SubstratoPapel>("substratos", { ordem: ["nome"] }),
    lerConfiguracao(),
  ]);
  const num = <T extends object>(l: T, campos: (keyof T)[]) => {
    for (const c of campos) (l as Record<keyof T, unknown>)[c] = l[c] == null ? null : n(l[c]);
    return l;
  };
  return {
    parametros: parametros.map((p) => num(p, ["valor", "ordem"])),
    faixas: faixas.map((f) => num(f, ["ate_folhas", "folhas_hora"])),
    materiais: materiais.map((m) => ({
      ...num(m, ["preco", "preco_minimo"]),
      ativo: String(m.ativo) !== "false",
    })),
    substratos: substratos.map((s) => num(s, ["gramatura_g", "valor_unitario"])),
    markupPadrao,
  };
}

export function usePrecos() {
  return useQuery({ queryKey: ["orcamento-precos"], queryFn: carregarPrecos, staleTime: 60_000 });
}

export function useRecarregarPrecos() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["orcamento-precos"] });
}

/** Papel cobrado por kg: substratos de papel/papelão/plástico com unidade kg. */
export const ehPapelPorKg = (s: SubstratoPapel) =>
  (s.unidade_cobranca ?? "").toLowerCase() === "kg";

/** Monta o contexto que o motor usa a partir dos preços carregados. */
export function contextoDe(p: Precos): ContextoPrecos {
  const par = new Map(p.parametros.map((x) => [x.codigo, n(x.valor)]));
  const mat = new Map(p.materiais.map((m) => [`${m.tipo}:${m.codigo.trim()}`, m]));
  const sub = new Map(p.substratos.map((s) => [s.id, s]));
  return {
    parametro: (c) => par.get(c) ?? 0,
    material: (tipo, codigo) => mat.get(`${tipo}:${codigo.trim()}`),
    papelKg: (f: Ficha) => {
      const s = sub.get(String(f.SUBSTRATO_ID ?? ""));
      return s && ehPapelPorKg(s) ? n(s.valor_unitario) : 0;
    },
    faixas: p.faixas,
  };
}
