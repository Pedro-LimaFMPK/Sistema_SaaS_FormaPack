/**
 * Porte de S2 src/lib/gestao.ts (parte de Logística, Produtos e Kardex) e das
 * funções puras das telas /logistica, /comercial, /motorista e /assinados.
 * Mesmo comportamento; a única mudança de regra é o status único de
 * "saiu para entrega" (defeito §5.5, ver docs/porte/expedicao-compras-config.md).
 */

/* --------------------------------- Status --------------------------------- */

/** NFs importadas pelo robô ficam retidas no Administrativo até a liberação. */
export const STATUS_PENDENTE_ADM = "Pendente Administrativo";
/** Status aplicado quando a NF está disponível para a Logística. */
export const STATUS_LIBERADO_LOGISTICA = "Liberado para Logistica";
/**
 * Entrega com motorista/veículo atribuídos e a caminho do cliente.
 * Único status de "saiu para entrega": no S2 a nova rota gravava "Em Trânsito"
 * e o bipe de NF gravava "Em Rota". O banco converte "Em Trânsito" em "Em Rota".
 */
export const STATUS_EM_ROTA = "Em Rota";
/** Valor antigo, aceito só na entrada (robôs e registros antigos). */
export const STATUS_EM_TRANSITO_LEGADO = "Em Trânsito";
/** Entrega concluída com o canhoto assinado anexado. */
export const STATUS_NF_ASSINADA = "NF Assinada";
/** Previsão cadastrada pelo Comercial antes do faturamento. */
export const STATUS_PREVISAO = "Previsão PCP";
export const STATUS_NF_EMITIDA = "NF Emitida / Pronto";
export const STATUS_ENTREGUE = "Entregue";

/** Status que podem ser escolhidos no formulário (S2 LOGISTICA_STATUSES sem "Em Trânsito"). */
export const LOGISTICA_STATUSES = [
  STATUS_PREVISAO,
  STATUS_LIBERADO_LOGISTICA,
  STATUS_NF_EMITIDA,
  STATUS_EM_ROTA,
  STATUS_NF_ASSINADA,
  STATUS_ENTREGUE,
] as const;

/** Rótulos exibidos para os status gravados (S2 logistica.index STATUS_LABELS). */
const STATUS_LABELS: Record<string, string> = {
  [STATUS_PREVISAO]: "Entrega Programada",
  [STATUS_NF_EMITIDA]: "NF Emitida / Pronto",
  [STATUS_LIBERADO_LOGISTICA]: "Liberado para Logística",
  [STATUS_EM_TRANSITO_LEGADO]: "Em Rota",
  [STATUS_EM_ROTA]: "Em Rota",
  [STATUS_NF_ASSINADA]: "NF Assinada",
  [STATUS_ENTREGUE]: "Finalizado",
  [STATUS_PENDENTE_ADM]: "Pendente Administrativo",
};

export function statusLabel(s: string): string {
  return STATUS_LABELS[s] ?? s;
}

/** Converte o valor antigo "Em Trânsito" no status único "Em Rota". */
export function normalizarStatus(s: string | null | undefined): string {
  const v = (s ?? "").trim();
  return v === STATUS_EM_TRANSITO_LEGADO ? STATUS_EM_ROTA : v;
}

export const estaEmRota = (s: string) => normalizarStatus(s) === STATUS_EM_ROTA;
export const estaFinalizada = (s: string) => s === STATUS_ENTREGUE || s === STATUS_NF_ASSINADA;

/** A Logística só exibe as NFs liberadas pelo robô, prontas para virar romaneio. */
export const STATUS_MONTAGEM: string[] = [STATUS_LIBERADO_LOGISTICA];
/** Status que o Comercial acompanha (pré-faturamento / pré-expedição). */
export const STATUS_COMERCIAL: string[] = [STATUS_PREVISAO, STATUS_NF_EMITIDA];
/** Arquivo de comprovantes. */
export const STATUS_ASSINADOS: string[] = [STATUS_NF_ASSINADA, STATUS_ENTREGUE];

/* ---------------------------------- Tipos --------------------------------- */

export type SolicitacaoEntrega = {
  id: string;
  client_name: string;
  trade_name: string | null;
  requester_name: string | null;
  order_code: string | null;
  invoice_number: string | null;
  cep: string | null;
  city: string | null;
  state: string | null;
  address: string | null;
  address_number: string | null;
  complement: string | null;
  neighborhood: string | null;
  contact: string | null;
  phone: string | null;
  transport_type: string | null;
  carrier: string | null;
  carrier_cnpj: string | null;
  volumes: number | null;
  pcp_date: string | null;
  delivery_date: string | null;
  status: string;
  notes: string | null;
  cargo_segment: string | null;
  delivery_window: string | null;
  mes: number | null;
  semana_do_ano: number | null;
  created_at: string;
  driver_name: string | null;
  vehicle_name: string | null;
  route_created_at: string | null;
  pdf_url: string | null;
  xml_url: string | null;
  origem: string | null;
  emission_date: string | null;
  signature_photo_url: string | null;
  signed_at: string | null;
};

export type Motorista = {
  id: string;
  name: string;
  phone: string | null;
  cnh: string | null;
  active: boolean;
};

export type Veiculo = {
  id: string;
  name: string;
  plate: string | null;
  capacity: string | null;
  active: boolean;
};

/** Rótulo do veículo como o S2 grava em `vehicle_name` no bipe de NF. */
export const rotuloVeiculo = (v: Pick<Veiculo, "name" | "plate">) =>
  v.plate ? `${v.name} (${v.plate})` : v.name;

export const CARGO_SEGMENTS = ["Food", "Geral"] as const;

export const DELIVERY_WINDOWS = [
  "Comercial (08h às 18h)",
  "Manhã (08h às 12h)",
  "Tarde (13h às 17h)",
  "Horário Específico",
] as const;

export const TRANSPORT_TYPES = ["Transporte Interno", "Transportadora"] as const;

export const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

export function nomeMes(mes: number | null | undefined): string {
  if (!mes || mes < 1 || mes > 12) return "—";
  return MESES[mes - 1] as string;
}

/* --------------------------------- Formatos -------------------------------- */

export function formatDate(date: string | null | undefined): string {
  if (!date) return "—";
  return new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString("pt-BR");
}

export function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "medium" });
}

export function formatCurrency(value: number | null | undefined): string {
  if (value == null) return "—";
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function maskPhone(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.replace(/^(\d{0,2})/, "($1");
  if (d.length <= 6) return d.replace(/^(\d{2})(\d{0,4})/, "($1) $2");
  if (d.length <= 10) return d.replace(/^(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3");
  return d.replace(/^(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3");
}

export function maskCnpj(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

/** Máscara do CEP (00000-000). */
export function formatCep(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/** "Rua X, 10, Bairro" (cartões do motorista e da nova rota). */
export function enderecoCurto(
  s: Pick<SolicitacaoEntrega, "address" | "address_number" | "neighborhood">,
) {
  return [s.address, s.address_number, s.neighborhood].filter(Boolean).join(", ");
}

export function cidadeUf(s: Pick<SolicitacaoEntrega, "city" | "state">, sep = " / ") {
  return s.city ? `${s.city}${s.state ? `${sep}${s.state}` : ""}` : null;
}

/* ---------------------------------- Datas ---------------------------------- */

export function hojeZero(agora = new Date()): Date {
  const d = new Date(agora);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Rótulo de urgência exibido no topo do card ("Hoje", "Amanhã"). */
export function urgencyLabel(date?: string | null, agora = new Date()): string | null {
  if (!date) return null;
  const hoje = hojeZero(agora);
  const alvo = new Date(`${date}T00:00:00`);
  const dias = Math.round((alvo.getTime() - hoje.getTime()) / 86400000);
  if (dias < 0) return "Atrasado";
  if (dias === 0) return "Hoje";
  if (dias === 1) return "Amanhã";
  if (dias <= 6) return `Em ${dias} dias`;
  return null;
}

export const WEEKDAYS = [
  { idx: 1, label: "Segunda" },
  { idx: 2, label: "Terça" },
  { idx: 3, label: "Quarta" },
  { idx: 4, label: "Quinta" },
  { idx: 5, label: "Sexta" },
  { idx: 6, label: "Sábado" },
];

export type DateSel =
  | { kind: "next7" }
  | { kind: "today" }
  | { kind: "tomorrow" }
  | { kind: "weekday"; idx: number }
  | { kind: "range"; from: string; to: string };

/** Próxima ocorrência do dia da semana (a partir de hoje). */
export function nextWeekday(idx: number, agora = new Date()): Date {
  const d = hojeZero(agora);
  const diff = (idx - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + diff);
  return d;
}

export function selRange(sel: DateSel, agora = new Date()): { from: string; to: string } {
  const hoje = hojeZero(agora);
  if (sel.kind === "today") return { from: toIso(hoje), to: toIso(hoje) };
  if (sel.kind === "tomorrow") {
    const d = new Date(hoje);
    d.setDate(d.getDate() + 1);
    return { from: toIso(d), to: toIso(d) };
  }
  if (sel.kind === "weekday") {
    const d = nextWeekday(sel.idx, agora);
    return { from: toIso(d), to: toIso(d) };
  }
  if (sel.kind === "range") return { from: sel.from, to: sel.to };
  const limite = new Date(hoje);
  limite.setDate(limite.getDate() + 6);
  return { from: toIso(hoje), to: toIso(limite) };
}

export function selLabel(sel: DateSel): string {
  switch (sel.kind) {
    case "today":
      return "Hoje";
    case "tomorrow":
      return "Amanhã";
    case "weekday":
      return WEEKDAYS.find((w) => w.idx === sel.idx)?.label ?? "Dia da semana";
    case "range":
      return sel.from === sel.to
        ? formatDate(sel.from)
        : `${formatDate(sel.from)} — ${formatDate(sel.to)}`;
    default:
      return "Próximos 7 dias";
  }
}

/** 42 dias (6 semanas) do calendário mensal, começando no domingo. */
export function diasDoCalendario(cursor: Date): Date[] {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

/* ------------------------------ Regras da tela ------------------------------ */

const contem = (valores: (string | null | undefined)[], q: string) =>
  valores.filter(Boolean).some((v) => (v as string).toLowerCase().includes(q));

/** Painel da Logística: só o que ainda não saiu, filtrado pela busca. */
export function filtrarMontagem(lista: SolicitacaoEntrega[], busca: string) {
  const q = busca.trim().toLowerCase();
  return lista.filter((s) => {
    if (!STATUS_MONTAGEM.includes(s.status)) return false;
    if (!q) return true;
    return contem([s.client_name, s.trade_name, s.order_code, s.invoice_number, s.city], q);
  });
}

/** Entregas do período escolhido, em ordem de data. */
export function noPeriodo(lista: SolicitacaoEntrega[], sel: DateSel, agora = new Date()) {
  const { from, to } = selRange(sel, agora);
  return lista
    .filter((s) => s.delivery_date && s.delivery_date >= from && s.delivery_date <= to)
    .sort((x, y) => (x.delivery_date ?? "").localeCompare(y.delivery_date ?? ""));
}

export function porDia(lista: SolicitacaoEntrega[]) {
  const map = new Map<string, SolicitacaoEntrega[]>();
  for (const s of lista) {
    if (!s.delivery_date) continue;
    const arr = map.get(s.delivery_date) ?? [];
    arr.push(s);
    map.set(s.delivery_date, arr);
  }
  return map;
}

/** Bipe de NF: acha pela NF ou pelo número do pedido (texto exato, sem espaços). */
export function acharPorNf(lista: SolicitacaoEntrega[], bip: string) {
  const nf = bip.trim();
  if (!nf) return null;
  return (
    lista.find(
      (s) => (s.invoice_number ?? "").trim() === nf || (s.order_code ?? "").trim() === nf,
    ) ?? null
  );
}

/** Busca da nova rota: até 8 resultados por cliente, fantasia, pedido ou cidade. */
export function buscarParaRota(lista: SolicitacaoEntrega[], busca: string) {
  const q = busca.trim().toLowerCase();
  if (!q) return [];
  return lista
    .filter((s) => contem([s.client_name, s.trade_name, s.order_code, s.city], q))
    .slice(0, 8);
}

export function previsoesComercial(lista: SolicitacaoEntrega[], busca: string) {
  const q = busca.trim().toLowerCase();
  return lista
    .filter((s) => STATUS_COMERCIAL.includes(s.status))
    .filter((s) => !q || contem([s.client_name, s.order_code, s.city, s.invoice_number], q))
    .sort((a, b) => (a.delivery_date ?? "").localeCompare(b.delivery_date ?? ""));
}

export function entregasEmRota(lista: SolicitacaoEntrega[]) {
  return lista
    .filter((s) => estaEmRota(s.status))
    .sort((a, b) => (a.delivery_date ?? "").localeCompare(b.delivery_date ?? ""));
}

export function notasAssinadas(lista: SolicitacaoEntrega[], busca: string) {
  const q = busca.trim().toLowerCase();
  return lista
    .filter((s) => STATUS_ASSINADOS.includes(s.status))
    .filter((s) => !q || contem([s.client_name, s.invoice_number, s.order_code, s.city], q))
    .sort((a, b) => (b.signed_at ?? b.created_at).localeCompare(a.signed_at ?? a.created_at));
}

/** Clientes já usados em solicitações, para o preenchimento automático. */
export function clientesDasSolicitacoes(lista: SolicitacaoEntrega[]) {
  const map = new Map<string, SolicitacaoEntrega>();
  for (const s of lista) if (!map.has(s.client_name)) map.set(s.client_name, s);
  return Array.from(map.values());
}

/** Padrões fixos + categorias já usadas + criadas agora. */
export function segmentosDisponiveis(
  lista: SolicitacaoEntrega[],
  extras: string[],
  atual: string,
): string[] {
  const out: string[] = [...CARGO_SEGMENTS];
  for (const s of lista) {
    const v = (s.cargo_segment ?? "").trim();
    if (v && !out.includes(v)) out.push(v);
  }
  for (const v of extras) if (v && !out.includes(v)) out.push(v);
  if (atual && !out.includes(atual)) out.push(atual);
  return out;
}

/** Caminho do canhoto no bucket notas-fiscais (S2 uploadCanhoto). */
export function caminhoCanhoto(nomeArquivo: string, nf: string, agora = Date.now()): string {
  const safe = nomeArquivo.replace(/[^\w.-]/g, "_");
  return `canhotos/${nf || "sem-nf"}/${agora}-${safe}`;
}

/* ------------------------------ Formulário ------------------------------ */

export type FormSolicitacao = {
  client_name: string;
  trade_name: string;
  requester_name: string;
  order_code: string;
  invoice_number: string;
  cep: string;
  city: string;
  state: string;
  address: string;
  address_number: string;
  complement: string;
  neighborhood: string;
  contact: string;
  phone: string;
  transport_type: string;
  carrier: string;
  carrier_cnpj: string;
  volumes: string;
  delivery_date: string;
  status: string;
  notes: string;
  cargo_segment: string;
  delivery_window: string;
};

export const FORM_VAZIO: FormSolicitacao = {
  client_name: "",
  trade_name: "",
  requester_name: "",
  order_code: "",
  invoice_number: "",
  cep: "",
  city: "",
  state: "",
  address: "",
  address_number: "",
  complement: "",
  neighborhood: "",
  contact: "",
  phone: "",
  transport_type: "Transporte Interno",
  carrier: "",
  carrier_cnpj: "",
  volumes: "",
  delivery_date: "",
  status: STATUS_PREVISAO,
  notes: "",
  cargo_segment: "Food",
  delivery_window: "",
};

/** Registro → formulário (S2 nova-solicitacao, carregamento na edição). */
export function formDaSolicitacao(s: SolicitacaoEntrega): {
  form: FormSolicitacao;
  nfEmitida: boolean;
  horaFixa: string;
} {
  const dw = s.delivery_window ?? "";
  const m = /^Horário (?:Específico|Fixo) \((.+)\)$/.exec(dw);
  return {
    nfEmitida: !!s.invoice_number,
    horaFixa: m?.[1] ?? "",
    form: {
      client_name: s.client_name,
      trade_name: s.trade_name ?? "",
      requester_name: s.requester_name ?? "",
      order_code: s.order_code ?? "",
      invoice_number: s.invoice_number ?? "",
      cep: s.cep ?? "",
      city: s.city ?? "",
      state: s.state ?? "",
      address: s.address ?? "",
      address_number: s.address_number ?? "",
      complement: s.complement ?? "",
      neighborhood: s.neighborhood ?? "",
      contact: s.contact ?? "",
      phone: s.phone ?? "",
      transport_type: s.transport_type ?? (s.carrier ? "Transportadora" : "Transporte Interno"),
      carrier: s.carrier ?? "",
      carrier_cnpj: s.carrier_cnpj ?? "",
      volumes: s.volumes != null ? String(s.volumes) : "",
      delivery_date: s.delivery_date ?? "",
      status: normalizarStatus(s.status),
      notes: s.notes ?? "",
      cargo_segment: s.cargo_segment ?? "Food",
      delivery_window: dw.startsWith("Horário Fixo")
        ? dw.replace("Horário Fixo", "Horário Específico")
        : dw,
    },
  };
}

/** Validação + payload gravado (S2 nova-solicitacao save()). */
export function payloadSolicitacao(
  form: FormSolicitacao,
): { ok: true; payload: Record<string, unknown> } | { ok: false; erro: string } {
  if (!form.client_name.trim()) return { ok: false, erro: "Informe o cliente." };
  if (!form.cargo_segment) return { ok: false, erro: "Selecione o segmento da carga." };
  const transportadora = form.transport_type === "Transportadora";
  if (transportadora && (!form.carrier.trim() || !form.carrier_cnpj.trim() || !form.volumes)) {
    return { ok: false, erro: "Preencha CNPJ, nome da transportadora e quantidade de volumes." };
  }
  return {
    ok: true,
    payload: {
      client_name: form.client_name.trim(),
      trade_name: form.trade_name || null,
      requester_name: form.requester_name || null,
      order_code: form.order_code || null,
      invoice_number: form.invoice_number || null,
      cep: form.cep || null,
      city: form.city || null,
      state: form.state || null,
      address: form.address || null,
      address_number: form.address_number || null,
      complement: form.complement || null,
      neighborhood: form.neighborhood || null,
      contact: form.contact || null,
      phone: form.phone || null,
      transport_type: form.transport_type || null,
      carrier: transportadora ? form.carrier || null : null,
      carrier_cnpj: transportadora ? form.carrier_cnpj || null : null,
      volumes: transportadora && form.volumes ? Number(form.volumes) : null,
      delivery_date: form.delivery_date || null,
      status: normalizarStatus(form.status),
      notes: form.notes || null,
      cargo_segment: form.cargo_segment || null,
      delivery_window: form.delivery_window || null,
    },
  };
}

/** Texto da auditoria ao salvar a solicitação. */
export function detalheAuditoriaSolicitacao(p: Record<string, unknown>): string {
  return [
    p.order_code && `Pedido ${p.order_code}`,
    p.invoice_number && `NF ${p.invoice_number}`,
    p.delivery_date && `Entrega ${p.delivery_date}`,
    `Status ${p.status}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/* --------------------------------- Produtos -------------------------------- */

export const UNIDADES_MEDIDA = ["un", "cx", "kg", "pct", "m", "l"] as const;

export type Produto = {
  id: string;
  sku: string | null;
  name: string;
  description: string | null;
  unit: string;
  default_box_qty: number | null;
};

export type ItemRomaneio = {
  id: string;
  receipt_id: string;
  item_name: string;
  quantity: number;
  invoiced_quantity: number | null;
  product_id?: string | null;
};

export type RomaneioKardex = {
  id: string;
  number: string;
  issue_date: string;
  receiver_name: string;
  invoice_number: string | null;
  status?: string;
  signed_file_url?: string | null;
  delivery_receipt_items: ItemRomaneio[];
};

export type MovimentoKardex = {
  key: string;
  data: string;
  tipo: "entrada" | "retirada";
  documento: string;
  cliente: string;
  quantidade: number;
  saldo: number;
  nf: string;
};

/**
 * Extrato (Kardex) do produto a partir dos romaneios: uma entrada por NF
 * faturada (primeira aparição) e uma retirada por item de romaneio. (S2, igual.)
 */
export function kardexProduto(produto: Produto, romaneios: RomaneioKardex[]) {
  const nome = produto.name.trim().toLowerCase();
  const casa = (i: ItemRomaneio) =>
    i.product_id === produto.id || i.item_name.trim().toLowerCase() === nome;
  const ordenados = [...romaneios].sort((a, b) =>
    (a.issue_date + a.number).localeCompare(b.issue_date + b.number),
  );
  const faturadoNf = new Map<string, number>();
  const saldoNf = new Map<string, number>();
  const movs: MovimentoKardex[] = [];
  for (const r of ordenados) {
    const nf = (r.invoice_number ?? "").trim();
    for (const i of r.delivery_receipt_items ?? []) {
      if (!casa(i)) continue;
      const k = nf.toLowerCase();
      const fat = Number(i.invoiced_quantity) || 0;
      if (nf && fat > 0 && !faturadoNf.has(k)) {
        faturadoNf.set(k, fat);
        saldoNf.set(k, fat);
        movs.push({
          key: `e-${k}`,
          data: r.issue_date,
          tipo: "entrada",
          documento: `NF ${nf}`,
          cliente: r.receiver_name,
          quantidade: fat,
          saldo: fat,
          nf,
        });
      }
      const q = Number(i.quantity) || 0;
      const saldo = nf ? (saldoNf.get(k) ?? 0) - q : 0;
      if (nf) saldoNf.set(k, saldo);
      movs.push({
        key: `r-${i.id}`,
        data: r.issue_date,
        tipo: "retirada",
        documento: r.number,
        cliente: r.receiver_name,
        quantidade: -q,
        saldo,
        nf,
      });
    }
  }
  const totalFaturado = [...faturadoNf.values()].reduce((a, b) => a + b, 0);
  const totalRetirado = movs
    .filter((m) => m.tipo === "retirada")
    .reduce((a, m) => a - m.quantidade, 0);
  return {
    movimentos: movs.reverse(),
    totalFaturado,
    totalRetirado,
    saldo: [...saldoNf.values()].reduce((a, b) => a + b, 0),
  };
}

/* --------------------------- Cotações e avaliações -------------------------- */

export const QUOTE_STATUSES = ["Pendente", "Aprovado", "Recusado"] as const;

export type Cotacao = {
  id: string;
  document_id: string | null;
  supplier_id: string | null;
  supplier_name: string | null;
  contact: string | null;
  amount: number | null;
  status: string;
  notes: string | null;
  created_at?: string;
};

export type Avaliacao = {
  id: string;
  supplier_id: string;
  document_id: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
};

/** Média das notas do fornecedor (null sem avaliações) e a mais recente. */
export function resumoAvaliacoes(fornecedorId: string, avaliacoes: Avaliacao[]) {
  const notas = avaliacoes.filter((a) => a.supplier_id === fornecedorId);
  const media = notas.length ? notas.reduce((s, a) => s + a.rating, 0) / notas.length : null;
  return { notas, media, ultima: notas[0] ?? null };
}
