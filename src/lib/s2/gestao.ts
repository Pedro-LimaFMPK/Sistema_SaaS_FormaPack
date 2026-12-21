/**
 * Porte de `src/lib/gestao.ts` do S2 (controledevigencias), só com o que a
 * frente Financeiro usa: documentos e vencimentos, emissores, romaneios e
 * auxiliares de endereço/NF. Logística, fornecedores e produtos ficaram com a
 * frente E. Arquivos em buckets PRIVADOS, abertos por link assinado.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAcesso } from "@/lib/acesso";
import { db } from "./db";

export const DOC_STATUSES = [
  "Vigente",
  "Em Cotação",
  "Em Análise",
  "Aguardando Emissão",
  "Vencido",
] as const;
export type DocStatus = (typeof DOC_STATUSES)[number];

export const CATEGORIES = [
  "Bombeiros",
  "Ambiental",
  "Sanitário",
  "Municipal",
  "Segurança",
  "Outros",
];

/** Ciclos de renovação disponíveis para os documentos. */
export const RENEWAL_FREQUENCIES = [
  "Mensal",
  "Trimestral",
  "Semestral",
  "Anual",
  "Bienal",
  "Trienal",
  "Indeterminado",
  "Personalizado",
] as const;

export type RenewalFrequency = (typeof RENEWAL_FREQUENCIES)[number];

const RENEWAL_TEXT: Record<string, string> = {
  Mensal: "A cada mês",
  Trimestral: "A cada 90 dias",
  Semestral: "A cada 6 meses",
  Anual: "A cada 1 ano",
  Bienal: "A cada 2 anos",
  Trienal: "A cada 3 anos",
  Indeterminado: "Sem ciclo definido",
};

/** Texto amigável do ciclo de renovação, ex.: "A cada 2 anos". */
export function renewalLabel(frequency: string | null, customDays: number | null): string | null {
  if (!frequency) return null;
  if (frequency === "Personalizado") {
    if (!customDays) return "Ciclo personalizado";
    return `A cada ${customDays} dia${customDays === 1 ? "" : "s"}`;
  }
  return RENEWAL_TEXT[frequency] ?? frequency;
}

export type Documento = {
  id: string;
  name: string;
  category: string;
  issue_date: string | null;
  expiry_date: string | null;
  status: string;
  file_url: string | null;
  file_name: string | null;
  notes: string | null;
  purpose: string | null;
  issuer_id: string | null;
  inactivation_reason: string | null;
  renewal_frequency: string | null;
  renewal_custom_days: number | null;
};

export function daysUntil(date: string | null): number | null {
  if (!date) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${date}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export function formatDate(date: string | null) {
  if (!date) return "—";
  return new Date(`${date}T00:00:00`).toLocaleDateString("pt-BR");
}

export function formatCurrency(value: number | null) {
  if (value == null) return "—";
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function useDocumentos() {
  return useQuery({
    queryKey: ["documentos"],
    queryFn: async () => {
      const { data, error } = await db()
        .from("documents")
        .select("*")
        .order("expiry_date", { ascending: true });
      if (error) throw error;
      return data as Documento[];
    },
  });
}

export function useVersoes(documentId: string | null) {
  return useQuery({
    enabled: !!documentId,
    queryKey: ["versoes", documentId],
    queryFn: async () => {
      if (!documentId) return [];
      const { data, error } = await db()
        .from("document_versions")
        .select("*")
        .eq("document_id", documentId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as {
        id: string;
        year: number | null;
        issue_date: string | null;
        expiry_date: string | null;
        file_url: string | null;
        file_name: string | null;
        notes: string | null;
      }[];
    },
  });
}

export type VersaoDocumento = {
  id: string;
  document_id: string;
  year: number | null;
  issue_date: string | null;
  expiry_date: string | null;
  file_url: string | null;
  file_name: string | null;
  notes: string | null;
  created_at: string;
};

export type ArquivoDocumento = {
  key: string;
  nome: string;
  emissao: string | null;
  vencimento: string | null;
  url: string | null;
  notas?: string | null;
};

/**
 * A versão vigente é sempre a de maior data de vencimento (sem vencimento = indeterminada,
 * portanto a mais recente de todas). O histórico exclui a vigente e vem em ordem decrescente.
 */
export function resolverVersoes(
  documento: Documento,
  versoes: VersaoDocumento[],
): { vigente: ArquivoDocumento | null; historico: ArquivoDocumento[] } {
  const candidatos: ArquivoDocumento[] = [
    ...(documento.file_url
      ? [
          {
            key: "atual",
            nome: documento.file_name ?? documento.name,
            emissao: documento.issue_date,
            vencimento: documento.expiry_date,
            url: documento.file_url,
            notas: null,
          },
        ]
      : []),
    ...versoes.map((v) => ({
      key: v.id,
      nome: v.file_name ?? (v.year ? `Versão ${v.year}` : "Versão anterior"),
      emissao: v.issue_date,
      vencimento: v.expiry_date,
      url: v.file_url,
      notas: v.notes,
    })),
  ];

  const ordenados = [...candidatos].sort((a, b) => {
    if (a.vencimento === b.vencimento) return 0;
    if (!a.vencimento) return -1;
    if (!b.vencimento) return 1;
    return a.vencimento < b.vencimento ? 1 : -1;
  });

  const [vigente = null, ...historico] = ordenados;
  return { vigente, historico };
}

/** Todas as versões arquivadas, usadas na visão expandida da tabela. */
export function useTodasVersoes() {
  return useQuery({
    queryKey: ["versoes-todas"],
    queryFn: async () => {
      const { data, error } = await db()
        .from("document_versions")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as VersaoDocumento[];
    },
  });
}

/** Uploads a PDF to the private bucket and returns its storage path. */
export async function uploadPdf(file: File, prefix: string) {
  const path = `${prefix}/${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`;
  const { error } = await db().storage.from("documentos").upload(path, file);
  if (error) throw error;
  return path;
}

/** Returns a temporary signed URL for a stored file. */
export async function signedUrl(path: string | null, seconds = 600) {
  if (!path) return null;
  const { data, error } = await db().storage.from("documentos").createSignedUrl(path, seconds);
  if (error || !data) return null;
  return data.signedUrl;
}

export type Emissor = {
  id: string;
  name: string;
  cnpj: string | null;
  logo_url: string | null;
  logo_name: string | null;
};

export function useEmissores() {
  return useQuery({
    queryKey: ["emissores"],
    queryFn: async () => {
      const { data, error } = await db().from("issuers").select("*").order("name");
      if (error) throw error;
      return (data ?? []) as unknown as Emissor[];
    },
  });
}

export async function openPdf(path: string | null) {
  if (!path) return false;
  const { data, error } = await db().storage.from("documentos").createSignedUrl(path, 120);
  if (error || !data) return false;
  window.open(data.signedUrl, "_blank", "noopener");
  return true;
}

/* ---------------------------------- Romaneios --------------------------------- */

export const ROMANEIO_STATUSES = ["Pendente Assinatura", "Concluído"] as const;

export type RomaneioItem = {
  id: string;
  receipt_id: string;
  item_name: string;
  item_code: string | null;
  order_code: string | null;
  quantity: number;
  /** Total quantity invoiced on the NF for this specific product. */
  invoiced_quantity: number | null;
  product_id?: string | null;
  /** Quantity per shipped box/volume. One label is printed per entry. */
  volumes: number[] | null;
  notes: string | null;
};

/** Volume list of an item, falling back to a single volume with the total qty. */
export function itemVolumes(i: RomaneioItem): number[] {
  const v = (i.volumes ?? []).filter((n) => Number(n) > 0).map(Number);
  return v.length ? v : [Number(i.quantity) || 0];
}

/** A batch of identical boxes: `boxes` volumes each holding `units` pieces. */
export type VolumeLote = { boxes: number; units: number };

/** Groups a flat per-volume list into consecutive batches of equal quantity. */
export function volumeLotes(vols: number[]): VolumeLote[] {
  const out: VolumeLote[] = [];
  for (const u of vols) {
    const last = out[out.length - 1];
    if (last && last.units === u) last.boxes += 1;
    else out.push({ boxes: 1, units: u });
  }
  return out;
}

/** Expands batches back into one entry per box (one label per box). */
export function expandLotes(lotes: VolumeLote[]): number[] {
  return lotes
    .flatMap((l) =>
      Array.from({ length: Math.max(0, Math.trunc(l.boxes)) }, () => Number(l.units) || 0),
    )
    .filter((n) => n > 0);
}

/** Short description, e.g. "30 vol. x 3 un. + 35 vol. x 2 un." */
export function lotesResumo(lotes: VolumeLote[]): string {
  return lotes.map((l) => `${l.boxes} vol. x ${l.units.toLocaleString("pt-BR")} un.`).join(" + ");
}

export type Romaneio = {
  id: string;
  number: string;
  issue_date: string;
  issued_by: string | null;
  issued_by_name: string | null;
  receiver_name: string;
  receiver_cnpj: string | null;
  address: string | null;
  client_id: string | null;
  cep: string | null;
  address_number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  phone: string | null;
  invoice_number: string | null;
  invoices?: NfEntry[] | null;
  invoice_mode: string | null;
  issuer_id: string | null;
  issuer_name: string | null;
  issuer_logo_url: string | null;
  status: string;
  signed_file_url: string | null;
  signed_file_name: string | null;
  notes: string | null;
  delivery_receipt_items: RomaneioItem[];
};

/** Applies the Brazilian CNPJ mask (00.000.000/0000-00) to raw input. */
export function formatCnpj(value: string) {
  const d = value.replace(/\D/g, "").slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

export function useRomaneios() {
  return useQuery({
    queryKey: ["romaneios"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await db()
        .from("delivery_receipts")
        .select("*, delivery_receipt_items(*)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Romaneio[];
    },
  });
}

/** Nome do usuário logado (perfil do sistema novo), usado como "emitido por". */
export function useProfile() {
  const { acesso } = useAcesso();
  return { name: acesso?.nome || acesso?.email || "" };
}

/* --------------------------------- Subelementos -------------------------------- */

export type Subelemento = {
  id: string;
  document_id: string;
  name: string;
  issue_date: string | null;
  expiry_date: string | null;
  status: string;
  file_url: string | null;
  file_name: string | null;
  notes: string | null;
};

export function useSubelementos() {
  return useQuery({
    queryKey: ["subelementos"],
    queryFn: async () => {
      const { data, error } = await db()
        .from("document_subitems")
        .select("*")
        .order("expiry_date", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as Subelemento[];
    },
  });
}

/* --------------------------------- Logística --------------------------------- */

/** NFs importadas pelo robô ficam retidas no Administrativo até a liberação. */

export function maskPhone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.replace(/^(\d{0,2})/, "($1");
  if (d.length <= 6) return d.replace(/^(\d{2})(\d{0,4})/, "($1) $2");
  if (d.length <= 10) return d.replace(/^(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3");
  return d.replace(/^(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3");
}

export function maskCnpj(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

/** Applies the Brazilian CEP mask (00000-000). */
export function formatCep(value: string) {
  const d = value.replace(/\D/g, "").slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/** Only the digits of a CNPJ, for uniqueness comparison. */
export function cnpjDigits(value: string | null | undefined) {
  return (value ?? "").replace(/\D/g, "");
}

/** Cliente do cadastro mestre (`clientes`), como o romaneio usa. */
export type Cliente = {
  id: string;
  codigo: string;
  razao_social: string;
  nome_fantasia: string;
  documento: string | null;
  endereco_entrega: string | null;
  cidade: string | null;
  uf: string | null;
};

/** Clientes ativos do cadastro mestre, para escolher no romaneio. */
export function useClientes() {
  return useQuery({
    queryKey: ["s2-clientes"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await db()
        .from("clientes")
        .select("id, codigo, razao_social, nome_fantasia, documento, endereco_entrega, cidade, uf")
        .eq("arquivado", false)
        .order("razao_social");
      if (error) throw error;
      return (data ?? []) as Cliente[];
    },
  });
}

/** Finds an existing client already registered with the same CNPJ. */
export function clienteComCnpj(
  clientes: Cliente[],
  cnpj: string | null | undefined,
  excludeId?: string | null,
) {
  const d = cnpjDigits(cnpj);
  if (d.length < 14) return null;
  return clientes.find((c) => c.id !== excludeId && cnpjDigits(c.documento) === d) ?? null;
}

/** Structured delivery address used by the romaneio and client forms. */
export type EnderecoForm = {
  cep: string;
  address: string;
  address_number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
};

export const ENDERECO_VAZIO: EnderecoForm = {
  cep: "",
  address: "",
  address_number: "",
  complement: "",
  neighborhood: "",
  city: "",
  state: "",
};

/**
 * Concatenates the fractioned address into one printable line, e.g.
 * "Rua Canário, 1094 - Galpão B, Moema - São Paulo/SP - CEP: 04521-005".
 */
export function enderecoCompleto(
  e: Partial<Record<keyof EnderecoForm, string | null>> | null | undefined,
) {
  if (!e) return "";
  const rua = (e.address ?? "").trim();
  const numero = (e.address_number ?? "").trim();
  const compl = (e.complement ?? "").trim();
  const bairro = (e.neighborhood ?? "").trim();
  const cidade = (e.city ?? "").trim();
  const uf = (e.state ?? "").trim();
  const cep = (e.cep ?? "").trim();

  let linha = rua;
  if (numero) linha = linha ? `${linha}, ${numero}` : numero;
  if (compl) linha = linha ? `${linha} - ${compl}` : compl;
  const partes = [linha, bairro].filter(Boolean);
  let out = partes.join(", ");
  const local = cidade ? (uf ? `${cidade}/${uf}` : cidade) : uf;
  if (local) out = out ? `${out} - ${local}` : local;
  if (cep) out = out ? `${out} - CEP: ${formatCep(cep)}` : `CEP: ${formatCep(cep)}`;
  return out;
}

/* ---------------------------------- Produtos --------------------------------- */

export type NfEntry = { type: string; number: string };
export const NF_TIPOS = [
  "Venda",
  "Remessa / Simples Remessa",
  "Remessa por Conta e Ordem",
  "Faturamento Antecipado",
  "Outros",
];
const NF_PRINCIPAIS = ["venda", "faturamento antecipado"];
/** Short label used in lists/PDF: "Remessa / Simples Remessa" -> "Remessa". */
export function nfTipoCurto(t: string) {
  return ((t || "").split("/")[0] ?? "").trim() || "NF";
}
/** Main (sales/billing) NF — the key used for partial-delivery balance. */
export function nfPrincipal(list: NfEntry[]): string {
  const valid = list.filter((n) => n.number.trim());
  const main = valid.find((n) => NF_PRINCIPAIS.includes(n.type.trim().toLowerCase())) ?? valid[0];
  return main?.number.trim() ?? "";
}
export function nfsDoRomaneio(r: {
  invoices?: NfEntry[] | null;
  invoice_number: string | null;
}): NfEntry[] {
  const list = (Array.isArray(r.invoices) ? r.invoices : []).filter((n) => n?.number?.trim());
  if (list.length) return list;
  return r.invoice_number?.trim() ? [{ type: "Venda", number: r.invoice_number.trim() }] : [];
}
export function formatNfs(list: NfEntry[], sep = " • ") {
  return list.map((n) => `NF ${n.number} (${nfTipoCurto(n.type)})`).join(sep);
}

/** Recarrega todas as consultas (depois de gravar documentos, versões, romaneios...). */
export function useRefreshAll() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries();
  };
}

/** Situação do vencimento em palavras (a cor só reforça). */
export function situacaoVencimento(vencimento: string, hojeIso: string, prefixoMes: string) {
  if (vencimento < hojeIso) return "vencido" as const;
  if (vencimento.startsWith(prefixoMes)) return "no-mes" as const;
  return "futuro" as const;
}
