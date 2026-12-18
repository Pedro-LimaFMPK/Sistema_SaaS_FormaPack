/**
 * Tipos das tabelas operacionais do S2 (controledevigencias), mantidas com a
 * mesma estrutura no sistema novo (docs/12-plano-funcionalidades.md, princípio 3).
 * Escritos à mão a partir de src/integrations/supabase/types.ts do S2.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type FaturamentoNota = {
  banco_id: string | null;
  cartas_correcao: Json;
  categoria_operacao: string | null;
  cfop: string | null;
  chave_acesso: string | null;
  cliente_cnpj: string | null;
  cliente_nome: string | null;
  cnpj_emissor: string;
  criado_em: string;
  dados_especiais: boolean;
  data_cancelamento: string | null;
  data_emissao: string | null;
  data_vencimento: string | null;
  empresa_emissora: string | null;
  id: string;
  justificativa_cancelamento: string | null;
  nome_imposto: string | null;
  numero_nf: string;
  observacoes_adicionais: string | null;
  pdf_name: string | null;
  pdf_path: string | null;
  pdf_url: string | null;
  protocolo: string | null;
  protocolo_autorizacao: string | null;
  regime_tributario: string | null;
  segmento_obs: string | null;
  serie: string | null;
  status_nota: string | null;
  tipo_nota: string;
  total_impostos: number;
  updated_at: string;
  valor_cbs: number;
  valor_cofins: number;
  valor_ibs: number;
  valor_icms: number;
  valor_icms_st: number;
  valor_ipi: number;
  valor_is: number;
  valor_iss: number;
  valor_liquido: number;
  valor_pis: number;
  valor_produtos_servicos: number;
  valor_total_nf: number;
  xml_cancelamento_url: string | null;
  xml_hash: string | null;
  xml_name: string | null;
  xml_path: string | null;
  xml_url: string | null;
};

type Opcionais<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

/** Linha para inserir: só número, emissor e tipo são obrigatórios. */
export type FaturamentoNotaInsert = Opcionais<
  FaturamentoNota,
  Exclude<keyof FaturamentoNota, "numero_nf" | "cnpj_emissor" | "tipo_nota">
>;
export type FaturamentoNotaUpdate = Partial<FaturamentoNota>;

export type Banco = {
  ativo: boolean;
  created_at: string;
  id: string;
  nome: string;
};
