/**
 * Porte de S1 src/lib/client-mapping.ts.
 * Adaptação: o cadastro mestre agora é o v2 (codigo, documento, empresa /
 * representante / vendedor, tipo_faturamento, uf_faturamento, emails[]).
 * A S.O.D. continua guardando o cliente no formato ClientData do S1.
 */
import type { ClientData } from "./requests";
import {
  diasDaCondicao,
  formatarDocumento,
  interpretarFaturamento,
  separarEmails,
  separarNegociante,
} from "@/lib/cadastros/clientes";

const text = (value: unknown) => String(value ?? "").trim();

/** "Formapack / Embalaê (Giba)" a partir dos campos separados do cadastro v2. */
export function negocianteDe(row: Record<string, unknown>): string {
  const base = [text(row.empresa), text(row.representante)].filter(Boolean).join(" / ");
  const vendedor = text(row.vendedor);
  const composto = vendedor ? (base ? `${base} (${vendedor})` : vendedor) : base;
  return composto || text(row.negociante_original);
}

function faturamentoDe(row: Record<string, unknown>): string {
  if (row.tipo_faturamento === "romaneio") return "Romaneio";
  if (row.tipo_faturamento === "nota_venda") return "Nota de venda";
  return text(row.faturamento_original);
}

export function clientRowToData(row: Record<string, unknown>): ClientData {
  const emails = Array.isArray(row.emails) ? (row.emails as string[]).join("; ") : text(row.emails);
  return {
    clienteId: text(row.id),
    codigoCliente: text(row.codigo),
    name: text(row.razao_social),
    nomeFantasia: text(row.nome_fantasia),
    cnpj: formatarDocumento(text(row.documento)),
    inscricaoEstadual: text(row.inscricao_estadual),
    representante: negocianteDe(row),
    comissao: row.comissao_pct == null ? "" : text(row.comissao_pct),
    address: text(row.endereco_fiscal),
    enderecoEntrega: text(row.endereco_entrega),
    email: emails,
    condicaoPagamento: text(row.condicao_pagamento),
    faturamento: faturamentoDe(row),
    estadoFaturamento: text(row.uf_faturamento),
  };
}

/** ClientData da S.O.D. → colunas do cadastro v2 (S1: clientPayload). */
export function clientDataToRow(client: ClientData): Record<string, unknown> {
  const digits = text(client.cnpj).replace(/\D/g, "");
  const documento = digits.length === 11 || digits.length === 14 ? digits : null;
  const comissao = Number(text(client.comissao).replace(",", "."));
  const negociante = separarNegociante(client.representante);
  return {
    razao_social: text(client.name),
    nome_fantasia: text(client.nomeFantasia) || text(client.name),
    tipo_documento: documento ? (documento.length === 14 ? "cnpj" : "cpf") : null,
    documento,
    inscricao_estadual: text(client.inscricaoEstadual) || null,
    negociante_original: text(client.representante) || null,
    empresa: negociante.empresa,
    representante: negociante.representante,
    vendedor: negociante.vendedor,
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
  return { ...stored, ...clientRowToData(row) };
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
