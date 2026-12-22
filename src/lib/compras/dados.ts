import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MODO_PREVIA } from "@/lib/previa";
import { supabase } from "@/lib/supabase/client";
import type { PermissoesCompras, Solicitacao } from "./solicitacoes";

const SELECT = "*, insumo:insumos(nome, grupo_id), fornecedor:fornecedores(nome)";

/** Quem pode gerir (Compras) e quem vê todas (gestor, admin, Compras): decide o banco. */
export function usePermissoesCompras() {
  return useQuery({
    queryKey: ["compras", "permissoes"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<PermissoesCompras> => {
      if (MODO_PREVIA) return { gerir: true, ver_todas: true, usuario: null };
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
      return (data ?? []) as unknown as Solicitacao[];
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
      return data as unknown as Solicitacao | null;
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
