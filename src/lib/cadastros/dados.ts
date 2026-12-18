import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lerTabelaPrevia } from "@/lib/cadastros";
import { MODO_PREVIA } from "@/lib/previa";
import { supabase } from "@/lib/supabase/client";

type Linha = Record<string, unknown>;

const NUMERICOS = new Set([
  "valor_unitario",
  "prazo_entrega_dias",
  "gramatura_g",
  "espessura_mm",
  "produtividade_hora",
  "comp_min_mm",
  "comp_max_mm",
  "larg_min_mm",
  "larg_max_mm",
  "alt_min_mm",
  "alt_max_mm",
  "custo_hora",
  "tempo_acerto_min",
  "comissao_pct",
  "validade_meses",
  "ordem",
]);

/** Converte uma linha de CSV do seed (modo prévia) para os tipos do banco. */
function tiparLinhaCsv(l: Linha): Linha {
  const out: Linha = {};
  for (const [k, v] of Object.entries(l)) {
    const s = String(v ?? "");
    if (s === "") out[k] = null;
    else if (s === "True" || s === "False") out[k] = s === "True";
    else if (s.startsWith("{") && s.endsWith("}"))
      out[k] = s
        .slice(1, -1)
        .split(",")
        .map((x) => x.replace(/^"|"$/g, ""))
        .filter(Boolean);
    else if (NUMERICOS.has(k) && /^-?\d+(\.\d+)?$/.test(s)) out[k] = Number(s);
    else out[k] = s;
  }
  return out;
}

/** Lê uma tabela de cadastro (banco real ou CSV do seed no modo prévia). */
export async function lerTabela<T>(
  tabela: string,
  opcoes: { ordem: string[]; select?: string; somente?: Record<string, unknown> } = { ordem: [] },
): Promise<T[]> {
  if (MODO_PREVIA) {
    let linhas = (await lerTabelaPrevia(tabela)).map(tiparLinhaCsv);
    for (const [k, v] of Object.entries(opcoes.somente ?? {})) {
      linhas = linhas.filter((l) => (l[k] ?? null) === v || (v === false && l[k] == null));
    }
    const [o1, o2] = opcoes.ordem;
    linhas.sort(
      (a, b) =>
        String(a[o1 ?? ""] ?? "").localeCompare(String(b[o1 ?? ""] ?? ""), "pt-BR", {
          numeric: true,
        }) ||
        String(a[o2 ?? ""] ?? "").localeCompare(String(b[o2 ?? ""] ?? ""), "pt-BR", {
          numeric: true,
        }),
    );
    return linhas as T[];
  }
  let q = supabase()
    .from(tabela)
    .select(opcoes.select ?? "*");
  for (const [k, v] of Object.entries(opcoes.somente ?? {})) q = q.eq(k, v as never);
  for (const o of opcoes.ordem) q = q.order(o);
  const { data, error } = await q.limit(5000);
  if (error) throw error;
  return (data ?? []) as T[];
}

/** Consulta de uma tabela com chave compartilhada (invalida HUB e listas juntos). */
export function useTabela<T>(tabela: string, opcoes: Parameters<typeof lerTabela>[1]) {
  return useQuery({
    queryKey: ["tabela", tabela, opcoes],
    queryFn: () => lerTabela<T>(tabela, opcoes),
  });
}

/** Recarrega a tabela e os números do HUB depois de gravar. */
export function useRecarregar() {
  const qc = useQueryClient();
  return (tabela: string) =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["tabela", tabela] }),
      qc.invalidateQueries({ queryKey: ["indicadores-hub"] }),
      qc.invalidateQueries({ queryKey: ["cadastro"] }),
    ]);
}
