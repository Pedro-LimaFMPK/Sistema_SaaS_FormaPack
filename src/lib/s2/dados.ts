/**
 * Consultas do S2 (gestao.ts) no sistema novo. O RLS decide o acesso pelo
 * modelo de módulos. No modo prévia não há banco: as listas vêm vazias.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MODO_PREVIA } from "@/lib/previa";
import { supabase } from "@/lib/supabase/client";
import type {
  Avaliacao,
  Cotacao,
  Motorista,
  Produto,
  RomaneioKardex,
  SolicitacaoEntrega,
  Veiculo,
} from "./logistica";

async function ler<T>(tabela: string, montar: (q: ReturnType<typeof base>) => unknown) {
  if (MODO_PREVIA) return [] as T[];
  const { data, error } = (await montar(base(tabela))) as { data: unknown; error: unknown };
  if (error) throw error;
  return (data ?? []) as T[];
}
const base = (tabela: string) => supabase().from(tabela);

export const CHAVES = {
  solicitacoes: ["s2", "solicitacoes-entrega"],
  motoristas: ["s2", "motoristas"],
  veiculos: ["s2", "veiculos"],
  produtos: ["s2", "produtos"],
  romaneios: ["s2", "romaneios"],
  cotacoes: ["s2", "cotacoes"],
  avaliacoes: ["s2", "avaliacoes"],
  fornecedores: ["s2", "fornecedores"],
  documentos: ["s2", "documentos"],
} as const;

export function useSolicitacoesEntrega() {
  return useQuery({
    queryKey: CHAVES.solicitacoes,
    queryFn: () =>
      ler<SolicitacaoEntrega>("delivery_requests", (q) =>
        q.select("*").order("created_at", { ascending: false }),
      ),
  });
}

export function useMotoristas() {
  return useQuery({
    queryKey: CHAVES.motoristas,
    queryFn: () => ler<Motorista>("drivers", (q) => q.select("*").order("name")),
  });
}

export function useVeiculos() {
  return useQuery({
    queryKey: CHAVES.veiculos,
    queryFn: () => ler<Veiculo>("vehicles", (q) => q.select("*").order("name")),
  });
}

export function useProdutos() {
  return useQuery({
    queryKey: CHAVES.produtos,
    queryFn: () => ler<Produto>("products", (q) => q.select("*").order("name")),
  });
}

/** Romaneios com itens (tabela da frente Financeiro), para o Kardex e os assinados. */
export function useRomaneios() {
  return useQuery({
    queryKey: CHAVES.romaneios,
    staleTime: 60_000,
    queryFn: () =>
      ler<RomaneioKardex>("delivery_receipts", (q) =>
        q
          .select(
            "id, number, issue_date, receiver_name, invoice_number, status, signed_file_url, delivery_receipt_items(id, receipt_id, item_name, quantity, invoiced_quantity, product_id)",
          )
          .order("created_at", { ascending: false }),
      ),
  });
}

export function useCotacoes() {
  return useQuery({
    queryKey: CHAVES.cotacoes,
    queryFn: () =>
      ler<Cotacao>("quotes", (q) => q.select("*").order("created_at", { ascending: false })),
  });
}

export function useAvaliacoes() {
  return useQuery({
    queryKey: CHAVES.avaliacoes,
    queryFn: () =>
      ler<Avaliacao>("evaluations", (q) => q.select("*").order("created_at", { ascending: false })),
  });
}

export type FornecedorCompras = {
  id: string;
  nome: string;
  telefone_comercial: string | null;
  emails_comercial: string[];
  grupo: string | null;
  ativo: boolean;
};

/** Cadastro mestre de fornecedores (Cadastros → Fornecedores). */
export function useFornecedoresCompras() {
  return useQuery({
    queryKey: CHAVES.fornecedores,
    queryFn: () =>
      ler<FornecedorCompras>("fornecedores", (q) =>
        q
          .select("id, nome, telefone_comercial, emails_comercial, grupo, ativo")
          .eq("ativo", true)
          .order("nome"),
      ),
  });
}

/**
 * Documentos (frente Financeiro) para vincular a cotação, como no S2. Se a
 * tabela ainda não existir, a lista vem vazia e a cotação fica sem documento.
 */
export function useDocumentosParaCotacao() {
  return useQuery({
    queryKey: CHAVES.documentos,
    retry: false,
    queryFn: async () => {
      try {
        return await ler<{ id: string; name: string }>("documents", (q) =>
          q.select("id, name").order("name"),
        );
      } catch {
        return [];
      }
    },
  });
}

export function useRecarregarS2() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["s2"] });
}

/* --------------------------------- Arquivos -------------------------------- */

export const BUCKET_NOTAS = "notas-fiscais";
export const BUCKET_DOCUMENTOS = "documentos";

/**
 * Abre um arquivo de nota: URL completa direto; caminho do bucket privado por
 * link assinado de 5 minutos (S2 openNotaFiscal).
 */
export async function abrirArquivo(caminho: string | null, bucket = BUCKET_NOTAS) {
  if (!caminho || MODO_PREVIA) return false;
  if (/^https?:\/\//i.test(caminho)) {
    window.open(caminho, "_blank", "noopener");
    return true;
  }
  const { data, error } = await supabase().storage.from(bucket).createSignedUrl(caminho, 300);
  if (error || !data) return false;
  window.open(data.signedUrl, "_blank", "noopener");
  return true;
}
