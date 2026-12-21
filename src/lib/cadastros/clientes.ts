/**
 * Clientes — regras do cadastro (porte da tela de S1 + modelo de dados v2, D-011).
 * O S1 guardava "negociante" e "faturamento" em texto livre; o banco novo separa
 * empresa, representante (cadastro `representantes`, D-028) e tipo de
 * faturamento, guardando o valor original em *_original.
 */
import { digitos } from "@/lib/gravacao";

export interface Cliente {
  id: string;
  codigo: string;
  razao_social: string;
  nome_fantasia: string;
  tipo_documento: "cnpj" | "cpf" | null;
  documento: string | null;
  inscricao_estadual: string | null;
  emails: string[];
  empresa: "Formapack" | "Cubo In Box" | null;
  representante_id: string | null;
  /** Aviso para o comercial (ex.: "cliente paga o papel direto ao fornecedor"). */
  alerta_operacional: string | null;
  negociante_original: string | null;
  comissao_pct: number;
  condicao_pagamento: string | null;
  condicao_pagamento_dias: number[] | null;
  tipo_faturamento: "nota_venda" | "romaneio" | null;
  faturamento_original: string | null;
  uf_faturamento: string | null;
  endereco_fiscal: string | null;
  endereco_entrega: string | null;
  cidade: string | null;
  uf: string | null;
  arquivado: boolean;
}

export const EMPRESAS = ["Formapack", "Cubo In Box"] as const;
export const TIPOS_FATURAMENTO = [
  { valor: "nota_venda", rotulo: "Nota de venda" },
  { valor: "romaneio", rotulo: "Romaneio" },
] as const;

/** Lista de e-mails a partir de texto com `;`, `,`, espaços ou quebras de linha. */
export function separarEmails(texto: string): string[] {
  const vistos = new Set<string>();
  return texto
    .split(/[;,\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes("@") && !vistos.has(e) && vistos.add(e));
}

/** "28/35/45" → [28,35,45]; "à vista" → [0]; texto que não é simples → null. */
export function diasDaCondicao(texto: string | null | undefined): number[] | null {
  const t = String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  if (!t) return null;
  if (/^a vista$|^avista$/.test(t)) return [0];
  const partes = t.replace(/\s*dias?$/, "").split(/\s*[/,;]\s*|\s+/);
  if (!partes.length || !partes.every((p) => /^\d{1,3}$/.test(p))) return null;
  return partes.map(Number);
}

/** Documento: só dígitos; CNPJ (14) ou CPF (11). */
export function lerDocumento(
  valor: string,
):
  | { ok: true; documento: string | null; tipo: "cnpj" | "cpf" | null }
  | { ok: false; erro: string } {
  const d = digitos(valor);
  if (!d) return { ok: true, documento: null, tipo: null };
  if (d.length === 14) return { ok: true, documento: d, tipo: "cnpj" };
  if (d.length === 11) return { ok: true, documento: d, tipo: "cpf" };
  return { ok: false, erro: "Informe um CNPJ com 14 dígitos ou um CPF com 11 dígitos." };
}

/** Exibe CNPJ/CPF com pontuação. */
export function formatarDocumento(doc: string | null | undefined): string {
  const d = digitos(doc);
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  return d;
}

/** "nota de venda" → nota_venda; contém "romaneio" → romaneio; senão null. */
export function interpretarFaturamento(
  texto: string | null | undefined,
): Cliente["tipo_faturamento"] {
  const t = String(texto ?? "").toLowerCase();
  if (/romaneio/.test(t)) return "romaneio";
  if (/nota|venda|\bnf/.test(t)) return "nota_venda";
  return null;
}

/**
 * Separa o "negociante" livre do S1: "FORMA PACK (GIBA)" → empresa Formapack +
 * representante Giba; "CUBO IN BOX" → empresa Cubo In Box; "EMBALAÊ" → representante
 * Embalaê; nome solto → representante. O nome passa por `nomeCanonicoRepresentante`
 * (Sara → Formapack, Plaza → Rodrigo Plaza, D-028).
 */
export function separarNegociante(texto: string | null | undefined): {
  empresa: Cliente["empresa"];
  representante: string | null;
} {
  const original = String(texto ?? "").trim();
  if (!original) return { empresa: null, representante: null };
  const t = original
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const titulo = (s: string) =>
    s
      .toLowerCase()
      .replace(/(^|\s)\S/g, (c) => c.toUpperCase())
      .trim();
  const entreParenteses = original.match(/\(([^)]+)\)/)?.[1];
  let empresa: Cliente["empresa"] = null;
  if (/forma\s*pack/.test(t)) empresa = "Formapack";
  else if (/cubo/.test(t)) empresa = "Cubo In Box";
  let representante: string | null = entreParenteses ? titulo(entreParenteses) : null;
  if (!representante && /embalae/.test(t)) representante = "Embalaê";
  if (!empresa && !representante) representante = titulo(original);
  return { empresa, representante: representante && nomeCanonicoRepresentante(representante) };
}

const ALIAS_REPRESENTANTE: Record<string, string> = {
  sara: "Formapack",
  plaza: "Rodrigo Plaza",
  "rodrigo plaza": "Rodrigo Plaza",
};

/** Nome do representante como está no cadastro (D-028: Sara → Formapack, Plaza → Rodrigo Plaza). */
export function nomeCanonicoRepresentante(nome: string): string {
  const n = nome.trim().replace(/\s+/g, " ");
  return ALIAS_REPRESENTANTE[n.toLowerCase()] ?? n;
}

export const nomeExibicao = (c: Pick<Cliente, "nome_fantasia" | "razao_social">) =>
  c.nome_fantasia?.trim() || c.razao_social;
