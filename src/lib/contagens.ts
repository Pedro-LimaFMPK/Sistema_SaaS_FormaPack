import { useQuery } from "@tanstack/react-query";
import { CADASTROS, carregarCadastro } from "@/lib/cadastros";
import type { ModuloSlug } from "@/lib/modulos";
import { MODO_PREVIA } from "@/lib/previa";
import { supabase } from "@/lib/supabase/client";

/** Um número do momento mostrado no cartão do módulo no HUB. */
export type Indicador = { valor: number; rotulo: string };

const TABELAS = {
  clientes: "clientes",
  fornecedores: "fornecedores",
  insumos: "insumos",
  equipamentos: "equipamentos",
  substratos: "substratos",
  acabamentos: "acabamentos",
} as const;
type Tabela = keyof typeof TABELAS;

async function contar(tabela: Tabela): Promise<number> {
  if (MODO_PREVIA) return (await carregarCadastro(CADASTROS[tabela]!)).length;
  const { count, error } = await supabase()
    .from(TABELAS[tabela])
    .select("*", { count: "exact", head: true });
  if (error) throw error;
  return count ?? 0;
}

/**
 * Indicadores do HUB por módulo. Nesta etapa vêm dos cadastros; S.O.D.,
 * pedidos, O.S. e notas entram conforme cada módulo for portado.
 */
export function useIndicadores() {
  return useQuery({
    queryKey: ["indicadores-hub"],
    staleTime: 60_000,
    queryFn: async (): Promise<Partial<Record<ModuloSlug, Indicador[]>>> => {
      const [clientes, fornecedores, insumos, equipamentos, substratos, acabamentos] =
        await Promise.all((Object.keys(TABELAS) as Tabela[]).map((t) => contar(t).catch(() => 0)));
      return {
        comercial: [{ valor: clientes!, rotulo: "clientes" }],
        compras: [
          { valor: fornecedores!, rotulo: "fornecedores" },
          { valor: insumos!, rotulo: "insumos" },
        ],
        producao: [{ valor: equipamentos!, rotulo: "equipamentos" }],
        cadastros: [
          {
            valor:
              clientes! + fornecedores! + insumos! + equipamentos! + substratos! + acabamentos!,
            rotulo: "registros",
          },
        ],
      };
    },
  });
}
