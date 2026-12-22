import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lerTabela } from "@/lib/cadastros/dados";
import { lerTabelaPrevia } from "@/lib/cadastros";
import { MODO_PREVIA } from "@/lib/previa";
import { supabase } from "@/lib/supabase/client";
import {
  n,
  type CodigoParametro,
  type ContextoPrecos,
  type Equipamento,
  type EtapaMaquina,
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
export interface EquipamentoLinha extends Equipamento {
  fabricante: string | null;
  tempo_acerto_min: number;
  unidade_produtividade: "folhas" | "cartuchos";
  updated_at?: string;
}
export type MaquinasPadrao = Partial<Record<EtapaMaquina, string>>;
export interface Precos {
  parametros: Parametro[];
  faixas: FaixaLinha[];
  materiais: MaterialLinha[];
  substratos: SubstratoPapel[];
  equipamentos: EquipamentoLinha[];
  markupPadrao: Markup;
  maquinasPadrao: MaquinasPadrao;
}

export const TABELAS_PRECO = [
  "equipamentos",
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

async function lerConfiguracao(): Promise<{ markup: Markup; maquinas: MaquinasPadrao }> {
  if (MODO_PREVIA) {
    const [l] = await lerTabelaPrevia("orcamento_configuracao");
    const json = (v: unknown) => (v ? JSON.parse(String(v)) : undefined);
    return {
      markup: (json(l?.["markup"]) as Markup | undefined) ?? MARKUP_VAZIO,
      maquinas: (json(l?.["maquinas_padrao"]) as MaquinasPadrao | undefined) ?? {},
    };
  }
  const { data, error } = await supabase()
    .from("orcamento_configuracao")
    .select("markup, maquinas_padrao")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw error;
  return {
    markup: (data?.markup as Markup | undefined) ?? MARKUP_VAZIO,
    maquinas: (data?.maquinas_padrao as MaquinasPadrao | undefined) ?? {},
  };
}

export async function carregarPrecos(): Promise<Precos> {
  const [parametros, faixas, materiais, substratos, equipamentos, config] = await Promise.all([
    lerTabela<Parametro>("orcamento_parametros", { ordem: ["ordem"] }),
    lerTabela<FaixaLinha>("orcamento_faixas", { ordem: ["etapa"] }),
    lerTabela<MaterialLinha>("orcamento_materiais", { ordem: ["tipo", "codigo"] }),
    lerTabela<SubstratoPapel>("substratos", { ordem: ["nome"] }),
    lerTabela<EquipamentoLinha>("equipamentos", { ordem: ["setor_slug", "nome"] }),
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
    equipamentos: equipamentos.map((e) => ({
      ...num(e, [
        "produtividade_hora",
        "custo_hora",
        "cores_por_passada",
        "comp_min_mm",
        "comp_max_mm",
        "larg_min_mm",
        "larg_max_mm",
        "tempo_acerto_min",
      ]),
      custo_hora: n(e.custo_hora),
      unidade_produtividade: e.unidade_produtividade === "cartuchos" ? "cartuchos" : "folhas",
      ativo: String(e.ativo) !== "false",
    })),
    markupPadrao: config.markup,
    maquinasPadrao: config.maquinas,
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
  const eq = new Map(p.equipamentos.map((e) => [e.id, e]));
  return {
    parametro: (c) => par.get(c) ?? 0,
    material: (tipo, codigo) => mat.get(`${tipo}:${codigo.trim()}`),
    papelKg: (f: Ficha) => {
      const s = sub.get(String(f.SUBSTRATO_ID ?? ""));
      return s && ehPapelPorKg(s) ? n(s.valor_unitario) : 0;
    },
    faixas: p.faixas,
    equipamento: (id) => eq.get(id),
    equipamentos: p.equipamentos,
    maquinaPadrao: (etapa) => p.maquinasPadrao[etapa],
  };
}
