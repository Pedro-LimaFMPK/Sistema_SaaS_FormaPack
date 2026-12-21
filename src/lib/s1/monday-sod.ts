/**
 * Porte da parte de S.O.D. de S1 src/lib/monday.functions.ts: mapeamento das
 * colunas do quadro de S.O.D. no Monday e montagem dos valores. Funções puras
 * (sem rede), testadas em monday-sod.test.ts. A chamada à API fica em
 * monday-sod.functions.ts (só servidor).
 *
 * Diferença do S1: os anexos estão num bucket privado, então o Monday recebe o
 * nome do arquivo e a S.O.D. onde ele está (o S1 mandava a URL pública, que no
 * bucket privado não abre para quem não está logado no sistema).
 */
import { CATEGORIES, MATERIALS, MODELS, finishingLabel } from "./pricing";
import type { MondaySubitemRef, PackagingRequest, RequestItem } from "./requests";

export const MONDAY_API = "https://api.monday.com/v2";

/** Quadro de S.O.D. do S1 (pode ser trocado por MONDAY_BOARD_ID). */
export const MONDAY_SOD_BOARD_PADRAO = "18414386307";

// IDs reais das colunas do quadro 18414386307 (S1).
export const SUBITEM_COLS = {
  categoria: "status",
  dimensoes: "text_mm3k68sm",
  substrato: "text_mm3kkjx3",
  acoplamento: "text_mm3kqh97",
  cores: "text_mm3kexr0",
  quantidade: "text_mm3kgsde",
  acabamentos: "long_text_mm3k58n2",
  arquivos: "long_text_mm3pmw38",
  observacoes: "long_text_mm3k1n6a",
  aproveitamento: "text_mm3k3vrp",
  designer: "text_mm3kt8ax",
} as const;

export const PARENT_COLS = {
  cliente: "text",
  cnpj: "text_1",
  endereco: "text_2",
  solicitante: "text_3",
  data: "date",
  condicaoPagamento: "text_4",
  faturamento: "text_5",
  status: "status",
} as const;

export interface MondaySodInput {
  request: PackagingRequest;
  mondayItemId?: string;
  mondaySubitemIds?: MondaySubitemRef[];
}

export interface MondaySodResult {
  itemId: string;
  subitemIds: string[];
  subitemRefs: MondaySubitemRef[];
  warnings: string[];
  updated: boolean;
}

const modelLabel = (id: string) => MODELS.find((m) => m.id === id)?.name ?? id;
const matLabel = (id: string) => MATERIALS.find((m) => m.id === id)?.label ?? id;
const catLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id;

export function nomeItemMonday(req: PackagingRequest): string {
  return `${req.id} — ${req.client.name || "Sem cliente"}`;
}

export function nomeSubitemMonday(item: RequestItem, index: number): string {
  return item.nomeProduto?.trim() || `Embalagem ${index + 1}: ${modelLabel(item.modelId)}`;
}

/** Arquivos do item: nome e onde encontrar (bucket privado, sem link público). */
export function textoArquivos(item: RequestItem, requestId: string): string {
  const atts = item.attachments ?? [];
  if (!atts.length) return "—";
  return atts.map((a) => `${a.name} (anexo da ${requestId} no Sistema Formapack)`).join("\n");
}

export function colunasSubitem(item: RequestItem, requestId: string) {
  const model = MODELS.find((m) => m.id === item.modelId);
  const acabamentosBase = item.finishings.map(finishingLabel).join(", ") || "—";
  const extras: string[] = [];
  if (item.hotstampingCor?.trim()) extras.push(`Cor Hotstamping: ${item.hotstampingCor.trim()}`);
  if (item.hotRelevoFormato?.trim()) extras.push(`Formato do Clichê: ${item.hotRelevoFormato.trim()}`);
  if (item.cordaoOutrosDetalhe?.trim()) extras.push(`Cordão (outros): ${item.cordaoOutrosDetalhe.trim()}`);
  const acabamentos = extras.length ? `${acabamentosBase}\n${extras.join("\n")}` : acabamentosBase;
  const substratoBase = matLabel(item.material);
  const substrato = item.papelEspecialDetalhe?.trim()
    ? `${substratoBase} — ${item.papelEspecialDetalhe.trim()}`
    : substratoBase;
  return {
    [SUBITEM_COLS.categoria]: { label: catLabel(model?.category ?? "") },
    [SUBITEM_COLS.dimensoes]: `${item.height} x ${item.width} x ${item.length} mm`,
    [SUBITEM_COLS.substrato]: substrato,
    [SUBITEM_COLS.acoplamento]: item.acoplamento ? `Paraná ${item.acoplamento}` : "—",
    [SUBITEM_COLS.cores]: item.cores ?? "—",
    [SUBITEM_COLS.quantidade]: String(item.quantity ?? ""),
    [SUBITEM_COLS.acabamentos]: { text: acabamentos },
    [SUBITEM_COLS.arquivos]: { text: textoArquivos(item, requestId) },
    [SUBITEM_COLS.observacoes]: { text: item.observations ?? "" },
    [SUBITEM_COLS.aproveitamento]: item.aproveitamento ?? "",
    [SUBITEM_COLS.designer]: item.designerResponsavel ?? "",
  };
}

export function colunasItem(req: PackagingRequest) {
  const data = (req.createdAt ?? new Date().toISOString()).slice(0, 10);
  return {
    [PARENT_COLS.cliente]: req.client.name ?? "",
    [PARENT_COLS.cnpj]: req.client.cnpj ?? "",
    [PARENT_COLS.endereco]: req.client.address ?? "",
    [PARENT_COLS.solicitante]: req.client.representante ?? "",
    [PARENT_COLS.data]: { date: data },
    [PARENT_COLS.condicaoPagamento]: req.client.condicaoPagamento ?? "",
    [PARENT_COLS.faturamento]: req.client.faturamento ?? "",
    [PARENT_COLS.status]: { label: req.status ?? "Aguardando Análise" },
  };
}

/** Mesma validação do S1: de 1 a 20 embalagens por envio. */
export function validarEnvioMonday(d: MondaySodInput): MondaySodInput {
  if (!d || typeof d !== "object" || !d.request) throw new Error("Payload inválido.");
  const items = d.request.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 20) {
    throw new Error("Quantidade de embalagens inválida (1 a 20).");
  }
  return d;
}

/** Mensagem mostrada quando o servidor não tem MONDAY_API_TOKEN. */
export const MONDAY_SEM_TOKEN =
  "Integração com o Monday não configurada (falta MONDAY_API_TOKEN no servidor). A S.O.D. foi salva no sistema; peça ao administrador para configurar e envie de novo pela tela da S.O.D.";
