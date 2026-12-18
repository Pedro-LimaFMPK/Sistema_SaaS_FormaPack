import { onlyDigits, resolveNomeImposto } from "./faturamento";

export type ParsedNotaJaXml = {
  numero_nf: string;
  serie: string;
  chave_acesso: string;
  protocolo: string;
  tipo_nota: "Produto" | "Serviço";
  status_nota: "Autorizada" | "Cancelada";
  justificativa_cancelamento: string;
  data_cancelamento: string;
  cfop: string;
  empresa_emissora: string;
  cnpj_emissor: string;
  cliente_nome: string;
  cliente_cnpj: string;
  data_emissao: string;
  data_vencimento: string;
  valor_produtos_servicos: number;
  valor_icms: number;
  valor_icms_st: number;
  valor_ipi: number;
  valor_pis: number;
  valor_cofins: number;
  valor_iss: number;
  valor_ibs: number;
  valor_cbs: number;
  valor_is: number;
  valor_total_nf: number;
  nome_imposto: string;
};

function extractBlock(xml: string, tag: string): string {
  const re = new RegExp(
    `<(?:[\\w-]+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[\\w-]+:)?${tag}>`,
    "i",
  );
  const m = xml.match(re);
  return m?.[1] ?? "";
}

function extractTag(xml: string, tag: string): string {
  const raw = extractBlock(xml, tag).trim();
  if (!raw) return "";
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function extractNum(xml: string, tag: string): number {
  const raw = extractTag(xml, tag);
  if (!raw) return 0;
  const n = Number(raw.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function toDateOnly(val: string): string {
  if (!val) return "";
  const m = val.match(/^(\d{4}-\d{2}-\d{2})/);
  return m?.[1] ?? "";
}

/** Derives cnpj_emissor, serie and numero_nf from a 44-digit NF-e access key. */
export function parseChaveAcesso(chave: string): {
  cnpj_emissor: string;
  serie: string;
  numero_nf: string;
} | null {
  const d = onlyDigits(chave);
  if (d.length !== 44) return null;
  const cnpj_emissor = d.slice(6, 20);
  const serie = String(Number.parseInt(d.slice(22, 25), 10));
  const numero_nf = String(Number.parseInt(d.slice(25, 34), 10));
  return { cnpj_emissor, serie, numero_nf };
}

/**
 * Extracts structured invoice and cancellation metadata from Nota Já NF-e / NFS-e / event XML.
 */
export function parseNotaJaXml(xml: string): ParsedNotaJaXml {
  const isNfse = /<(?:[\w-]+:)?(InfNfse|CompNfse|Nfse)\b/i.test(xml);
  const tipo_nota: "Produto" | "Serviço" = isNfse ? "Serviço" : "Produto";

  const tpEvento = extractTag(xml, "tpEvento");
  const descEvento = extractTag(xml, "descEvento").toLowerCase();
  const cStat = extractTag(xml, "cStat");
  const xJust =
    extractTag(xml, "xJust") ||
    extractTag(xml, "Justificativa") ||
    extractTag(xml, "MotivoCancelamento");

  const hasCancelMarker =
    tpEvento === "110111" ||
    descEvento.includes("cancelamento") ||
    cStat === "101" ||
    cStat === "151" ||
    /<(?:[\w-]+:)?(NfseCancelamento|Cancelamento)\b/i.test(xml) ||
    Boolean(xJust);

  const status_nota: "Autorizada" | "Cancelada" = hasCancelMarker ? "Cancelada" : "Autorizada";

  const infNFeIdMatch = xml.match(/Id=["']NFe(\d{44})["']/i);
  const chave_acesso = onlyDigits(extractTag(xml, "chNFe") || infNFeIdMatch?.[1] || "");
  const fromChave = parseChaveAcesso(chave_acesso);

  const emitBlock =
    extractBlock(xml, "emit") ||
    extractBlock(xml, "PrestadorServico") ||
    extractBlock(xml, "Prestador");
  const destBlock =
    extractBlock(xml, "dest") ||
    extractBlock(xml, "TomadorServico") ||
    extractBlock(xml, "Tomador");
  const totalBlock =
    extractBlock(xml, "ICMSTot") ||
    extractBlock(xml, "Valores") ||
    extractBlock(xml, "ValoresNfse") ||
    xml;
  const dupBlock = extractBlock(xml, "dup");

  const numero_nf =
    (isNfse ? extractTag(xml, "Numero") : extractTag(xml, "nNF")) || fromChave?.numero_nf || "";
  const serie = extractTag(xml, "serie") || fromChave?.serie || "";
  const protocolo = extractTag(xml, "nProt") || extractTag(xml, "CodigoVerificacao") || "";

  const empresa_emissora =
    extractTag(emitBlock, "xNome") || extractTag(emitBlock, "RazaoSocial") || "";
  const cnpj_emissor =
    onlyDigits(extractTag(emitBlock, "CNPJ") || extractTag(emitBlock, "Cnpj")) ||
    fromChave?.cnpj_emissor ||
    "";

  const cliente_nome = extractTag(destBlock, "xNome") || extractTag(destBlock, "RazaoSocial") || "";
  const cliente_cnpj = onlyDigits(
    extractTag(destBlock, "CNPJ") ||
      extractTag(destBlock, "Cnpj") ||
      extractTag(destBlock, "CPF") ||
      extractTag(destBlock, "Cpf"),
  );

  const data_emissao = toDateOnly(
    extractTag(xml, "dhEmi") || extractTag(xml, "dEmi") || extractTag(xml, "DataEmissao"),
  );
  const data_vencimento = toDateOnly(extractTag(dupBlock, "dVenc"));
  const data_cancelamento = hasCancelMarker
    ? extractTag(xml, "dhRegEvento") ||
      extractTag(xml, "dhEvento") ||
      extractTag(xml, "DataHoraCancelamento") ||
      ""
    : "";

  const cfop = extractTag(xml, "CFOP");
  const valor_produtos_servicos = isNfse
    ? extractNum(totalBlock, "ValorServicos")
    : extractNum(totalBlock, "vProd");
  const valor_icms = extractNum(totalBlock, "vICMS");
  const valor_icms_st = extractNum(totalBlock, "vST");
  const valor_ipi = extractNum(totalBlock, "vIPI");
  const valor_pis = extractNum(totalBlock, "vPIS") || extractNum(totalBlock, "ValorPis");
  const valor_cofins = extractNum(totalBlock, "vCOFINS") || extractNum(totalBlock, "ValorCofins");
  const valor_iss =
    extractNum(totalBlock, "vISS") || extractNum(totalBlock, "ValorIss") || extractNum(xml, "vISS");
  const valor_ibs = extractNum(totalBlock, "vIBS");
  const valor_cbs = extractNum(totalBlock, "vCBS");
  const valor_is = extractNum(totalBlock, "vIS");
  const valor_total_nf = isNfse
    ? extractNum(totalBlock, "ValorLiquidoNfse") || valor_produtos_servicos
    : extractNum(totalBlock, "vNF") || valor_produtos_servicos;

  const nome_imposto = resolveNomeImposto({
    nome_imposto: null,
    valor_icms,
    valor_icms_st,
    valor_ipi,
    valor_pis,
    valor_cofins,
    valor_iss,
    valor_ibs,
    valor_cbs,
    valor_is,
  });

  return {
    numero_nf,
    serie,
    chave_acesso,
    protocolo,
    tipo_nota,
    status_nota,
    justificativa_cancelamento: xJust,
    data_cancelamento,
    cfop,
    empresa_emissora,
    cnpj_emissor,
    cliente_nome,
    cliente_cnpj,
    data_emissao,
    data_vencimento,
    valor_produtos_servicos,
    valor_icms,
    valor_icms_st,
    valor_ipi,
    valor_pis,
    valor_cofins,
    valor_iss,
    valor_ibs,
    valor_cbs,
    valor_is,
    valor_total_nf,
    nome_imposto,
  };
}

/** Computes SHA-256 hex digest of an ArrayBuffer for XML integrity verification. */
export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  const bytes = new Uint8Array(hashBuffer);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
