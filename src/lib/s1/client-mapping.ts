/**
 * Porte de S1 src/lib/client-mapping.ts.
 * Adaptação: o cadastro mestre agora é o v2 (codigo, documento, empresa,
 * representante_id → `representantes` (D-028), tipo_faturamento,
 * uf_faturamento, emails[]). A S.O.D. continua guardando o cliente no formato
 * ClientData do S1: `representante` é o nome do representante do cadastro.
 */
import type { ClientData } from "./requests";
import {
  diasDaCondicao,
  formatarDocumento,
  interpretarFaturamento,
  separarEmails,
} from "@/lib/cadastros/clientes";

const text = (value: unknown) => String(value ?? "").trim();

/** Colunas de `clientes` com o nome do representante (embed do PostgREST). */
export const SELECT_CLIENTE = "*, representantes(id, nome)";

/** Nome do representante da linha do cadastro (embed `representantes`). */
export function representanteDe(row: Record<string, unknown>): { id: string; nome: string } {
  const rep = row.representantes as { id?: unknown; nome?: unknown } | null | undefined;
  return {
    id: text(rep?.id ?? row.representante_id),
    nome: text(rep?.nome ?? row.representante_nome),
  };
}

function faturamentoDe(row: Record<string, unknown>): string {
  if (row.tipo_faturamento === "romaneio") return "Romaneio";
  if (row.tipo_faturamento === "nota_venda") return "Nota de venda";
  return text(row.faturamento_original);
}

export function clientRowToData(row: Record<string, unknown>): ClientData {
  const emails = Array.isArray(row.emails) ? (row.emails as string[]).join("; ") : text(row.emails);
  const rep = representanteDe(row);
  return {
    clienteId: text(row.id),
    codigoCliente: text(row.codigo),
    name: text(row.razao_social),
    nomeFantasia: text(row.nome_fantasia),
    cnpj: formatarDocumento(text(row.documento)),
    inscricaoEstadual: text(row.inscricao_estadual),
    representante: rep.nome,
    ...(rep.id ? { representanteId: rep.id } : {}),
    comissao: row.comissao_pct == null ? "" : text(row.comissao_pct),
    address: text(row.endereco_fiscal),
    enderecoEntrega: text(row.endereco_entrega),
    email: emails,
    condicaoPagamento: text(row.condicao_pagamento),
    faturamento: faturamentoDe(row),
    estadoFaturamento: text(row.uf_faturamento),
  };
}

/**
 * ClientData da S.O.D. → colunas do cadastro v2 (S1: clientPayload).
 * `representante_id` vem do id escolhido no formulário; as funções de servidor
 * resolvem pelo nome quando só houver o texto (clients.functions.ts).
 */
export function clientDataToRow(client: ClientData): Record<string, unknown> {
  const digits = text(client.cnpj).replace(/\D/g, "");
  const documento = digits.length === 11 || digits.length === 14 ? digits : null;
  const comissao = Number(text(client.comissao).replace(",", "."));
  return {
    razao_social: text(client.name),
    nome_fantasia: text(client.nomeFantasia) || text(client.name),
    tipo_documento: documento ? (documento.length === 14 ? "cnpj" : "cpf") : null,
    documento,
    inscricao_estadual: text(client.inscricaoEstadual) || null,
    representante_id: text(client.representanteId) || null,
    comissao_pct: Number.isFinite(comissao) ? comissao : 0,
    endereco_fiscal: text(client.address) || null,
    endereco_entrega: text(client.enderecoEntrega) || null,
    emails: separarEmails(text(client.email)),
    condicao_pagamento: text(client.condicaoPagamento) || null,
    condicao_pagamento_dias: diasDaCondicao(client.condicaoPagamento),
    faturamento_original: text(client.faturamento) || null,
    tipo_faturamento: interpretarFaturamento(client.faturamento),
    uf_faturamento: text(client.estadoFaturamento).toUpperCase().slice(0, 2) || null,
  };
}

export function mergeClientMaster(stored: ClientData, row: Record<string, unknown>): ClientData {
  const master = clientRowToData(row);
  // Cliente sem representante no cadastro: mantém o texto gravado na S.O.D.
  if (!master.representante) {
    master.representante = stored.representante;
    if (stored.representanteId) master.representanteId = stored.representanteId;
  }
  return { ...stored, ...master };
}

export function formatCNPJ(value: string): string {
  const digits = text(value).replace(/\D/g, "").slice(0, 14);
  if (!digits) return "";
  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}
type ClientNameLike = { name?: string | null; nomeFantasia?: string | null; cnpj?: string | null };

/** Nome principal do cliente: Nome Fantasia, com Razão Social como fallback. */
export function clientDisplayName(c: ClientNameLike | null | undefined, fallback = ""): string {
  return text(c?.nomeFantasia) || text(c?.name) || fallback;
}

/** Chave de agrupamento por marca (Nome Fantasia normalizado em caixa alta). */
export function clientBrandKey(c: ClientNameLike | null | undefined): string {
  return clientDisplayName(c)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

/** Linha fiscal: Razão Social + CNPJ (omite a razão quando igual ao nome principal). */
export function clientFiscalLine(c: ClientNameLike | null | undefined): string {
  const razao = text(c?.name);
  const showRazao = razao && razao.toUpperCase() !== clientDisplayName(c).toUpperCase();
  const cnpj = formatCNPJ(text(c?.cnpj));
  return [showRazao ? razao : "", cnpj ? `CNPJ ${cnpj}` : ""].filter(Boolean).join(" · ");
}
