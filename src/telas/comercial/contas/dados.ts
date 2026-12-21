import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRepresentantes } from "@/components/cadastros/SeletorRepresentante";
import { useTabela } from "@/lib/cadastros/dados";
import { MODO_PREVIA } from "@/lib/previa";
import { SELECT_CLIENTE } from "@/lib/s1/client-mapping";
import { supabase } from "@/lib/supabase/client";
import { useOrcamentosSalvos, useSolicitacoes } from "../orcamentos-pedidos/comum";
import {
  montarContas,
  type AprovacaoMap,
  type ClienteRow,
  type PrazoInsumo,
  type RepresentanteInfo,
} from "./contas";

/** Última aprovação de arte por S.O.D./F8 (RLS: quem trabalha com S.O.D.). */
function useUltimasAprovacoes() {
  return useQuery({
    queryKey: ["contas", "aprovacoes"],
    staleTime: 30_000,
    queryFn: async (): Promise<AprovacaoMap> => {
      if (MODO_PREVIA) return {};
      const { data, error } = await supabase()
        .from("aprovacoes_arte")
        .select("request_id, status, created_at")
        .order("created_at", { ascending: false })
        .limit(3000);
      if (error) throw error;
      const m: AprovacaoMap = {};
      for (const r of data ?? []) if (!m[r.request_id as string]) m[r.request_id as string] = r;
      return m;
    },
  });
}

type ComPrazo = { nome: string; prazo_entrega_dias: number | null };

/** Prazos de entrega dos substratos e acabamentos do cadastro (lead time longo). */
function usePrazos(): PrazoInsumo[] {
  const s = useTabela<ComPrazo>("substratos", {
    ordem: ["nome"],
    select: "nome, prazo_entrega_dias",
  });
  const a = useTabela<ComPrazo>("acabamentos", {
    ordem: ["nome"],
    select: "nome, prazo_entrega_dias",
  });
  return useMemo(
    () =>
      [...(s.data ?? []), ...(a.data ?? [])]
        .filter((x) => x.nome && Number(x.prazo_entrega_dias) > 0)
        .map((x) => ({ nome: x.nome, dias: Number(x.prazo_entrega_dias) })),
    [s.data, a.data],
  );
}

/**
 * Tudo que o Gerenciamento de Contas lê, com o RLS do usuário: clientes (com o
 * representante), S.O.D./pedidos, orçamentos salvos, aprovações de arte,
 * representantes e prazos de insumos.
 */
export function useDadosContas() {
  const qCli = useTabela<ClienteRow>("clientes", {
    ordem: ["nome_fantasia"],
    somente: { arquivado: false },
    select: SELECT_CLIENTE,
  });
  const qReq = useSolicitacoes();
  const qOrc = useOrcamentosSalvos();
  const qAprov = useUltimasAprovacoes();
  const qRep = useRepresentantes();
  const prazos = usePrazos();
  const aprovacoes = useMemo(() => qAprov.data ?? {}, [qAprov.data]);
  const contas = useMemo(
    () => montarContas(qCli.data ?? [], qReq.data ?? [], aprovacoes),
    [qCli.data, qReq.data, aprovacoes],
  );
  const representantes = useMemo(
    () =>
      (qRep.data ?? []).map((r): RepresentanteInfo => ({
        id: r.id,
        nome: r.nome,
        comissao_padrao_pct: Number(r.comissao_padrao_pct ?? 0),
        meta_mensal: r.meta_mensal == null ? null : Number(r.meta_mensal),
        ativo: r.ativo,
      })),
    [qRep.data],
  );
  const erros = [
    qCli.isError && "os clientes",
    qReq.isError && "as S.O.D. e os pedidos",
    qOrc.isError && "os orçamentos salvos",
    qAprov.isError && "as aprovações de arte",
    qRep.isError && "os representantes",
  ].filter(Boolean) as string[];
  return {
    contas,
    requests: qReq.data ?? [],
    orcamentos: qOrc.data ?? [],
    aprovacoes,
    representantes,
    prazos,
    /** Clientes ainda carregando (a carteira depende deles). */
    carregando: qCli.isLoading,
    /** S.O.D./pedidos ainda carregando (KPIs, radar e funil dependem deles). */
    carregandoRegistros: qReq.isLoading,
    erros,
  };
}
