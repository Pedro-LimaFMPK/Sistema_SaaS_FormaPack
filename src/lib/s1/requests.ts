import type { Config } from "./pricing";
import type { PackagingOwner } from "./packaging-owners";
import type { ItemConjugado } from "./f8-conjugada";
import type { EquipmentAllocation } from "./equipamento-alocacao";

export const STATUSES = [
  "Aguardando Análise",
  "Em Desenvolvimento",
  "Em Orçamento",
  "Finalizado",
  "Pedido Confirmado",
  "Sem Retorno",
  "Cancelado",
] as const;

export type RequestStatus = (typeof STATUSES)[number];

/** Lista única de status da SOD usada em filtros, tabelas e menus suspensos. */
export const SOD_STATUSES: RequestStatus[] = [
  "Aguardando Análise",
  "Em Desenvolvimento",
  "Em Orçamento",
  "Finalizado",
  "Sem Retorno",
  "Cancelado",
];

// Migração de status legados → novos
const STATUS_MIGRATION: Record<string, RequestStatus> = {
  "Cotação com Goffredo": "Em Orçamento",
  Concluído: "Finalizado",
};
export function migrateStatus(s: string): RequestStatus {
  return (STATUS_MIGRATION[s] ??
    (STATUSES.includes(s as RequestStatus) ? s : "Aguardando Análise")) as RequestStatus;
}

export interface ClientData {
  name: string;
  cnpj: string;
  /** Endereço fiscal. */
  address: string;
  representante: string;
  condicaoPagamento: string;
  faturamento: string;
  estadoFaturamento: string;
  comissao: string;
  nomeFantasia?: string;
  /** Código legível do cadastro (ex.: CLI-0001). */
  codigoCliente?: string;
  /** UUID do cadastro mestre em `clientes` (nunca exibido). */
  clienteId?: string;
  inscricaoEstadual?: string;
  email?: string;
  /** Endereço de entrega (pode diferir do fiscal). */
  enderecoEntrega?: string;
}

export interface RequestItem extends Config {
  itemId: string;
  /** Dono da tarefa, independente do designer comercial. Persistido no JSONB do item. */
  responsavel?: PackagingOwner | null;
  /** Aprovação do item pelo cliente (aprovado | em_analise | reprovado). */
  statusAprovacao?: import("./item-approval").ApprovalStatus | null;
  /** false = item fica só no histórico e não gera F8. Ausente = liberado. */
  liberadoF8?: boolean | null;
  /** Guia O.P. do item (AAAA-MM-NNN), gerada pelo banco ao confirmar o pedido. */
  guiaOP?: string;
  engineering?: ItemEngineeringData;
}

export interface EngineeringComponent {
  id: string;
  nome: string;
  /** Existing tooling: informational, missing legacy values default to false. */
  faca_existente?: boolean;
  aproveitamento?: string;
  codigoFaca?: string;
  substrateId?: string;
  /** Nome do substrato (tabela substratos). */
  substratoNome?: string;
  papelEspecialDetalhe?: string;
  desenhoTecnicoUrl?: string;
  desenhoTecnicoPath?: string;
  desenhoTecnicoName?: string;
}

export interface ItemEngineeringData {
  /** @deprecated mantido p/ compat; use components[0] */
  aproveitamento?: string;
  /** @deprecated mantido p/ compat; use components[0] */
  codigoFaca?: string;
  /** @deprecated antigo; use observacoesEngenharia */
  observacoesTecnicas?: string;
  observacoesEngenharia?: string;
  /** @deprecated mantido p/ compat; use components[0] */
  desenhoTecnicoUrl?: string;
  desenhoTecnicoPath?: string;
  desenhoTecnicoName?: string;
  fotoPrototipoUrl?: string;
  fotoPrototipoPath?: string;
  fotoPrototipoName?: string;
  components?: EngineeringComponent[];
  concluida?: boolean;
  concluidaAt?: string;
}

export function getEngineeringComponents(
  eng?: ItemEngineeringData,
): EngineeringComponent[] {
  if (!eng) return [];
  if (eng.components && eng.components.length) return eng.components.map(c => ({ ...c, faca_existente: c.faca_existente === true }));
  // Compat: monta a partir dos campos antigos
  if (eng.aproveitamento || eng.codigoFaca || eng.desenhoTecnicoUrl) {
    return [
      {
        id: "legacy-1",
        nome: "Principal",
        faca_existente: false,
        aproveitamento: eng.aproveitamento,
        codigoFaca: eng.codigoFaca,
        desenhoTecnicoUrl: eng.desenhoTecnicoUrl,
        desenhoTecnicoPath: eng.desenhoTecnicoPath,
        desenhoTecnicoName: eng.desenhoTecnicoName,
      },
    ];
  }
  return [];
}

/** @deprecated Compat com solicitações antigas (ficha global). */
export interface EngineeringData {
  aproveitamento: string;
  codigoFaca: string;
  codigoUnitario?: string;
  desenhoTecnicoUrl?: string;
  desenhoTecnicoPath?: string;
  desenhoTecnicoName?: string;
  fotoPrototipoUrl?: string;
  fotoPrototipoPath?: string;
  fotoPrototipoName?: string;
  concluida?: boolean;
  concluidaAt?: string;
}
/** Dados comerciais do pedido confirmado. */
export interface PedidoData {
  numeroPedido: string;
  /** Nº do pedido de compra do cliente (PO), opcional. */
  poCliente?: string;
  guiaOP: string;
  dataEntrada: string;
  previsaoEntrega: string;
  viaFaturamento: string;
  tipoNota: string;
  /** % IPI padrão do pedido, sugerido como valor inicial para cada item. */
  ipiPercent?: number;
  observacoes?: string;
  subtotalSemIpi?: number;
  valorTotalIpi?: number;
  valorTotalPedido?: number;
  /** Entrada opcional (%, R$) e saldo restante = total com IPI − entrada. */
  percentualEntrada?: number | null;
  valorEntrada?: number | null;
  saldoRestante?: number | null;
  /** Status operacional do pedido (painel /pedidos). */
  statusPedido?: PedidoStatus;
  /** Quadro do cliente no workspace PEDIDOS 2026 do Monday. */
  mondayBoardId?: string;
  mondaySyncedAt?: string;
}

export const PEDIDO_STATUSES = ["Aguardando PCP", "Em Produção", "Faturado / Entregue", "Cancelado"] as const;
export type PedidoStatus = (typeof PEDIDO_STATUSES)[number];

/** A partir de "Em Orçamento" o pedido pode ser confirmado. */
export function canConfirmarPedido(status: RequestStatus): boolean {
  if (status === "Cancelado" || status === "Sem Retorno") return false;
  const idx = STATUSES.indexOf(status);
  return idx >= STATUSES.indexOf("Em Orçamento");
}

/** Vínculo entre um item interno e o subitem correspondente no Monday. */
export interface MondaySubitemRef {
  itemId: string;
  mondaySubitemId: string;
}

/** Vínculo entre um item interno e o item criado no board PEDIDOS 2026. */
export interface MondayPedidoItemRef {
  itemId: string;
  mondayItemId: string;
}

/** Documento persistido da Ficha F8. Os formulários são livres (JSONB). */
export interface F8Doc {
  componentes: string[];
  /** Estrutura em cascata produto → componentes (múltiplas embalagens da SOD). */
  produtos?: { itemId: string; nome: string; comps: string[] }[];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  forms: Record<string, Record<string, any>>;
  /** Status do cabeçalho da Ficha F8 (Aguardando Fechamento, Aprovado...). */
  statusF8?: string;
  updatedAt?: string;
}

/** Origem do registro: fluxo comercial (SOD) ou Ficha F8 criada manualmente. */
export type OrigemRegistro = "SOD" | "F8_MANUAL" | "PEDIDO";

/** Normaliza o ID removendo prefixos duplicados (ex.: "SOD-SOD-EE33-1803"). */
export function sanitizeSodId(id: string): string {
  const clean = String(id ?? "")
    .trim()
    .replace(/^(SOD-)+/i, "");
  return clean ? `SOD-${clean}` : "";
}

/** Remove prefixos duplicados de ID (ex.: "SOD-SOD-EE33-1803"). */
export function formatSodId(id: string): string {
  return sanitizeSodId(id);
}

export interface PackagingRequest {
  isConjugada?: boolean;
  tituloConjugacao?: string;
  itensConjugados?: ItemConjugado[];
  previewMontagemUrl?: string;
  facaConjugadaId?: string;
  id: string;
  createdAt: string;
  updatedAt: string;
  status: RequestStatus;
  client: ClientData;
  items: RequestItem[];
  engineering?: EngineeringData;
  mondayItemId?: string;
  mondaySubitemIds?: MondaySubitemRef[];
  mondayPedidoItemIds?: MondayPedidoItemRef[];
  pedido?: PedidoData;
  /** Equipamentos do orçamento, separados por item e componente. */
  equipamentosAlocados?: EquipmentAllocation[];
  /** Documento da Ficha Técnica F8 (componentes + formulários por componente). */
  f8?: F8Doc;
  /** true = item de repetição, criado direto como pedido sem passar pela engenharia. */
  semSod?: boolean;
  /** Origem do registro: fluxo comercial (SOD) ou Ficha F8 criada manualmente. */
  origemRegistro?: OrigemRegistro;
}


export function newRequestId(): string {
  const ts = Date.now().toString().slice(-4);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SOD-${rand}-${ts}`;
}

export function newOrderId(): string {
  const ts = Date.now().toString().slice(-6);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `PED-${rand}-${ts}`;
}

/** ID das Fichas F8 criadas manualmente (sem SOD comercial de origem). */
export function newF8ManualId(): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `F8-MAN-${rand}`;
}

export function newItemId(): string {
  return `item-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
}

export function emptyClient(): ClientData {
  return {
    name: "",
    cnpj: "",
    address: "",
    representante: "",
    condicaoPagamento: "",
    faturamento: "",
    estadoFaturamento: "",
    comissao: "",
  };
}

// ---------------------------------------------------------------------------
// Duplicação de solicitação (handoff Histórico → Nova Solicitação)
// ---------------------------------------------------------------------------

export const CLONE_STORAGE_KEY = "formapack:sod-clone";

export interface ClonePrefill {
  originId: string;
  client: ClientData;
  items: RequestItem[];
}

/** Guarda uma cópia profunda da SOD para pré-carregar em /nova. */
export function putClone(req: PackagingRequest): void {
  if (typeof window === "undefined") return;
  const payload: ClonePrefill = {
    originId: req.id,
    client: JSON.parse(JSON.stringify(req.client)) as ClientData,
    items: (JSON.parse(JSON.stringify(req.items)) as RequestItem[]).map((it) => ({
      ...it,
      itemId: newItemId(),
      engineering: undefined,
    })),
  };
  sessionStorage.setItem(CLONE_STORAGE_KEY, JSON.stringify(payload));
}

export function takeClone(): ClonePrefill | null {
  if (typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(CLONE_STORAGE_KEY);
  if (!raw) return null;
  sessionStorage.removeItem(CLONE_STORAGE_KEY);
  try {
    return JSON.parse(raw) as ClonePrefill;
  } catch {
    return null;
  }
}
