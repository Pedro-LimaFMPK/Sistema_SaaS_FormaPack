import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MODO_PREVIA } from "@/lib/previa";
import { supabase } from "@/lib/supabase/client";
import { ordenarPagamentos, type PermissoesCompras, type Solicitacao } from "./solicitacoes";

/**
 * Colunas lidas (sem `*`): o valor da compra é restrito (D-032) e não pode ser lido
 * direto da tabela; vem de `valores_solicitacoes_compra`, que devolve vazio para quem
 * não é de PCP, Compras ou Financeiro com cargo de coordenação para cima.
 */
const SELECT = [
  "id, numero, tipo, insumo_id, descricao, quantidade, unidade, medida, tem_os, numero_os",
  "prioridade, data_ideal, observacao, status, fornecedor_id, fornecedor_outro",
  "motivo_cancelamento, solicitante_id, solicitante_nome, created_at, aprovado_em",
  "finalizado_em, cancelado_em, ordem_pagamento",
  "insumo:insumos(nome, grupo_id), fornecedor:fornecedores(nome)",
].join(", ");

/** Junta o valor de cada solicitação, para quem pode ver; os demais ficam sem valor. */
async function comValores(linhas: Solicitacao[]): Promise<Solicitacao[]> {
  if (!linhas.length) return linhas;
  const { data, error } = await supabase().rpc("valores_solicitacoes_compra", {
    ids: linhas.map((l) => l.id),
  });
  if (error) throw error;
  const valores = new Map(
    ((data ?? []) as { id: string; valor_total: number | null }[]).map((v) => [
      v.id,
      v.valor_total === null ? null : Number(v.valor_total),
    ]),
  );
  return linhas.map((l) => ({ ...l, valor_total: valores.get(l.id) ?? null }));
}

/** Quem pode gerir (Compras) e quem vê todas (gestor, admin, Compras): decide o banco. */
export function usePermissoesCompras() {
  return useQuery({
    queryKey: ["compras", "permissoes"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<PermissoesCompras> => {
      if (MODO_PREVIA)
        return {
          gerir: true,
          ver_todas: true,
          ver_valores: true,
          ver_pagamentos: true,
          priorizar_pagamentos: true,
          usuario: null,
        };
      const { data, error } = await supabase().rpc("minhas_permissoes_compras");
      if (error) throw error;
      return data as PermissoesCompras;
    },
  });
}

/** Solicitações visíveis ao usuário (o RLS filtra: as suas, ou todas). */
export function useSolicitacoes() {
  return useQuery({
    queryKey: ["compras", "solicitacoes"],
    queryFn: async (): Promise<Solicitacao[]> => {
      if (MODO_PREVIA) return [];
      const { data, error } = await supabase()
        .from("solicitacoes_compra")
        .select(SELECT)
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      return comValores((data ?? []) as unknown as Solicitacao[]);
    },
  });
}

/** O que aguarda pagamento (o banco libera para PCP, Compras e Financeiro), já na ordem. */
export function usePagamentos(liberado: boolean) {
  return useQuery({
    queryKey: ["compras", "solicitacoes", "pagamentos"],
    enabled: liberado,
    queryFn: async (): Promise<Solicitacao[]> => {
      if (MODO_PREVIA) return [];
      const { data, error } = await supabase()
        .from("solicitacoes_compra")
        .select(SELECT)
        .eq("status", "aguardando_pagamento")
        .limit(2000);
      if (error) throw error;
      return ordenarPagamentos(await comValores((data ?? []) as unknown as Solicitacao[]));
    },
  });
}

export function useSolicitacao(id: string) {
  return useQuery({
    queryKey: ["compras", "solicitacoes", id],
    queryFn: async (): Promise<Solicitacao | null> => {
      if (MODO_PREVIA) return null;
      const { data, error } = await supabase()
        .from("solicitacoes_compra")
        .select(SELECT)
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const [s] = await comValores([data as unknown as Solicitacao]);
      return s ?? null;
    },
  });
}

export interface OpcaoFornecedor {
  id: string;
  nome: string;
  forneceInsumo: boolean;
}

/** Fornecedores ativos; os que fornecem o insumo vêm primeiro. */
export function useOpcoesFornecedor(insumoId: string | null) {
  return useQuery({
    queryKey: ["compras", "fornecedores", insumoId],
    queryFn: async (): Promise<OpcaoFornecedor[]> => {
      if (MODO_PREVIA) return [];
      const db = supabase();
      const [todos, ligados] = await Promise.all([
        db.from("fornecedores").select("id, nome").eq("ativo", true).order("nome"),
        insumoId
          ? db.from("insumo_fornecedores").select("fornecedor_id").eq("insumo_id", insumoId)
          : Promise.resolve({ data: [] as { fornecedor_id: string }[], error: null }),
      ]);
      if (todos.error) throw todos.error;
      if (ligados.error) throw ligados.error;
      const ids = new Set((ligados.data ?? []).map((l) => l.fornecedor_id));
      return (todos.data ?? []).map((f) => ({ ...f, forneceInsumo: ids.has(f.id) }));
    },
  });
}

export function useRecarregarSolicitacoes() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["compras", "solicitacoes"] });
}
