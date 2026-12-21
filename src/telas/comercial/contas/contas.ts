/**
 * Gerenciamento de Contas (D-028) — regras puras.
 *
 * Porte do MVP "Hub Comercial" do S1 (src/lib/hub-comercial.ts, 21/12/2026):
 * agrupa cadastro de clientes e registros (S.O.D., F8, pedidos) pela marca
 * (nome fantasia normalizado), com KPIs, radar de pendências, busca e filtro por
 * representante, funil, movimentações e catálogo de SKUs. Acrescenta o que a
 * especificação do Júlio pede e os dados de hoje permitem: proposta parada há X
 * dias, arte pendente há mais de 48 h, insumos de lead time longo, repique 60/90
 * dias, funil com conversão e motivo de perda, faturamento com e sem IPI,
 * entradas e saldo, curva ABC, preço do último pedido × custo do orçamento
 * salvo e carteira/comissão por representante.
 */
import { clientBrandKey, clientDisplayName, clientRowToData } from "@/lib/s1/client-mapping";
import { nomeCanonicoRepresentante } from "@/lib/cadastros/clientes";
import { liberadosF8 } from "@/lib/s1/item-approval";
import { CATEGORIES, MATERIALS, MODELS, finishingLabel } from "@/lib/s1/pricing";
import {
  getEngineeringComponents,
  type ClientData,
  type PackagingRequest,
  type RequestItem,
} from "@/lib/s1/requests";

/* ------------------------------- Tipos base ------------------------------- */

/** Linha do cadastro mestre de clientes (com o embed `representantes`). */
export type ClienteRow = Record<string, unknown> & { id: string };

export interface ClienteConta extends ClientData {
  /** Aviso para o comercial (`clientes.alerta_operacional`). */
  alerta: string;
}

/** Última aprovação de arte por registro (chave = id da S.O.D./F8). */
export type AprovacaoLite = { status?: string | null; created_at?: string | null };
export type AprovacaoMap = Record<string, AprovacaoLite | undefined>;

/** Resumo do orçamento salvo (tabela `orcamentos`). */
export interface OrcamentoResumo {
  requestId: string;
  itemId: string;
  quantidades: number[];
  precoUnitario: number | null;
  precoTotal: number | null;
  custoIndustrial: number | null;
  atualizadoEm: string;
}

export interface RepresentanteInfo {
  id: string;
  nome: string;
  comissao_padrao_pct: number;
  meta_mensal: number | null;
  ativo: boolean;
}

export const F8_APROVADO = "Aprovado (Liberado produção)";
/** Arte com link do portal sem resposta há mais que isso entra no radar. */
export const ARTE_PENDENTE_HORAS = 48;
export const PROPOSTA_PARADA_DIAS = 5;
export const REPIQUE_DIAS = [60, 90] as const;
export const SEM_REPRESENTANTE = "__sem";

const DIA = 86_400_000;

export function normText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}
const digits = (value: unknown) => String(value ?? "").replace(/\D/g, "");
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const arred = (v: number) => Math.round(v * 100) / 100;

/** Chave do representante para filtro e agrupamento (com os apelidos do D-028). */
export function chaveRepresentante(nome: unknown): string {
  return normText(nomeCanonicoRepresentante(String(nome ?? "")));
}

export function daysSince(iso: string | null | undefined, now = Date.now()): number {
  const t = iso ? new Date(iso).getTime() : NaN;
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.floor((now - t) / DIA));
}
export function horasDesde(iso: string | null | undefined, now = Date.now()): number {
  const t = iso ? new Date(iso).getTime() : NaN;
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.floor((now - t) / 3_600_000));
}

export function clienteDaLinha(row: ClienteRow): ClienteConta {
  return { ...clientRowToData(row), alerta: String(row.alerta_operacional ?? "").trim() };
}

/* --------------------------- Classificação do registro --------------------------- */

/** Mesmo critério do Dashboard F8: ficha manual ou S.O.D. finalizada com item liberado. */
export function isF8(r: PackagingRequest): boolean {
  return (
    (r.origemRegistro === "F8_MANUAL" || r.status === "Finalizado") &&
    liberadosF8(r.items).length > 0
  );
}
export function f8Status(r: PackagingRequest): string {
  return r.f8?.statusF8 || "Aguardando Fechamento";
}
export function isAprovacaoPendente(r: PackagingRequest, aprov: AprovacaoMap): boolean {
  if (!isF8(r) || f8Status(r) === F8_APROVADO) return false;
  return aprov[r.id]?.status === "pendente" || f8Status(r) === "Aguardando Aprovação";
}
/** Arte pendente: F8 aguardando fechamento ou com aprovação do cliente em aberto. */
export function isF8Pendente(r: PackagingRequest, aprov: AprovacaoMap): boolean {
  if (!isF8(r)) return false;
  return f8Status(r) === "Aguardando Fechamento" || isAprovacaoPendente(r, aprov);
}
export function isSod(r: PackagingRequest): boolean {
  return (r.origemRegistro ?? "SOD") === "SOD" && !r.semSod;
}
export function isSodEmOrcamento(r: PackagingRequest): boolean {
  return isSod(r) && r.status === "Em Orçamento";
}
export function isPedido(r: PackagingRequest): boolean {
  return Boolean(r.pedido?.numeroPedido?.trim());
}
export function pedidoAtivo(r: PackagingRequest): boolean {
  return isPedido(r) && r.pedido?.statusPedido !== "Cancelado" && r.status !== "Cancelado";
}
export function isPerdida(r: PackagingRequest): boolean {
  return (r.status === "Cancelado" || r.status === "Sem Retorno") && !pedidoAtivo(r);
}

/** Subtotal sem IPI e total com IPI do pedido: os gravados, senão a soma dos itens. */
export function totaisDoPedido(r: PackagingRequest): { sem: number; total: number } {
  let sem = 0;
  let ipi = 0;
  for (const it of r.items ?? []) {
    const s = arred(num(it.quantidadeConfirmada) * num(it.valorUnitario));
    sem += s;
    ipi += arred(s * (num(it.ipiPercent) / 100));
  }
  const p = r.pedido;
  const semGravado = typeof p?.subtotalSemIpi === "number" ? p.subtotalSemIpi : null;
  const totalGravado = typeof p?.valorTotalPedido === "number" ? p.valorTotalPedido : null;
  return { sem: semGravado ?? sem, total: totalGravado ?? sem + ipi };
}

/** Data do pedido (entrada), senão a do registro. */
export const dataDoPedido = (r: PackagingRequest) =>
  (r.pedido?.dataEntrada || r.createdAt || "").slice(0, 10);

/* ------------------------------------ Contas ------------------------------------ */

export interface Conta {
  key: string;
  name: string;
  clientes: ClienteConta[];
  requests: PackagingRequest[];
  representante: string;
  /** Representantes normalizados (cadastro + registros) para o filtro. */
  repKeys: Set<string>;
  sods: number;
  f8s: number;
  pedidos: number;
  sodsAbertas: number;
  f8Pendentes: number;
  subtotalSemIpi: number;
  totalComIpi: number;
  ultimaMov: string;
  alertas: string[];
  /** Texto normalizado para a busca (marca, razões, produtos, facas). */
  haystack: string;
  cnpjDigits: string[];
}

function knifeCodes(r: PackagingRequest): string[] {
  const out: string[] = [];
  for (const it of r.items ?? [])
    for (const c of getEngineeringComponents(it.engineering))
      if (c.codigoFaca) out.push(c.codigoFaca);
  if (r.engineering?.codigoFaca) out.push(r.engineering.codigoFaca);
  for (const f of Object.values(r.f8?.forms ?? {}))
    if (f?.codigoFaca) out.push(String(f.codigoFaca));
  return out;
}

function mostFrequent(values: string[]): string {
  const count = new Map<string, { label: string; n: number }>();
  for (const v of values) {
    const k = normText(v);
    if (!k) continue;
    const cur = count.get(k);
    if (cur) cur.n++;
    else count.set(k, { label: v.trim(), n: 1 });
  }
  return [...count.values()].sort((a, b) => b.n - a.n)[0]?.label ?? "";
}

const repDe = (v: string | undefined | null) => (v?.trim() ? nomeCanonicoRepresentante(v) : "");

/** Agrupa cadastro de clientes e registros pela marca (Nome Fantasia, com Razão Social de fallback). */
export function montarContas(
  clienteRows: ClienteRow[],
  requests: PackagingRequest[],
  aprov: AprovacaoMap = {},
): Conta[] {
  const map = new Map<string, Conta>();
  const get = (key: string, name: string) => {
    let b = map.get(key);
    if (!b) {
      b = {
        key,
        name,
        clientes: [],
        requests: [],
        representante: "",
        repKeys: new Set(),
        sods: 0,
        f8s: 0,
        pedidos: 0,
        sodsAbertas: 0,
        f8Pendentes: 0,
        subtotalSemIpi: 0,
        totalComIpi: 0,
        ultimaMov: "",
        alertas: [],
        haystack: "",
        cnpjDigits: [],
      };
      map.set(key, b);
    }
    return b;
  };
  for (const row of clienteRows) {
    if (row.arquivado === true) continue;
    const c = clienteDaLinha(row);
    const key = clientBrandKey(c);
    if (!key) continue;
    get(key, clientDisplayName(c).toUpperCase()).clientes.push(c);
  }
  for (const r of requests) {
    const key = clientBrandKey(r.client);
    if (!key) continue;
    get(key, clientDisplayName(r.client).toUpperCase()).requests.push(r);
  }
  for (const b of map.values()) {
    const hay: string[] = [b.name];
    const cnpjs = new Set<string>();
    for (const c of b.clientes) {
      hay.push(c.name, c.codigoCliente ?? "");
      if (digits(c.cnpj)) cnpjs.add(digits(c.cnpj));
      if (repDe(c.representante)) b.repKeys.add(chaveRepresentante(c.representante));
      if (c.alerta) b.alertas.push(c.alerta);
    }
    for (const r of b.requests) {
      hay.push(
        r.client?.name ?? "",
        r.id,
        r.pedido?.numeroPedido ?? "",
        r.tituloConjugacao ?? "",
        ...knifeCodes(r),
      );
      for (const it of r.items ?? []) hay.push(it.nomeProduto ?? "", it.codigoItem ?? "");
      if (digits(r.client?.cnpj)) cnpjs.add(digits(r.client.cnpj));
      if (repDe(r.client?.representante)) b.repKeys.add(chaveRepresentante(r.client.representante));
      if (isSod(r)) b.sods++;
      if (isSodEmOrcamento(r)) b.sodsAbertas++;
      if (isF8(r)) b.f8s++;
      if (isF8Pendente(r, aprov)) b.f8Pendentes++;
      if (isPedido(r)) b.pedidos++;
      if (pedidoAtivo(r)) {
        const t = totaisDoPedido(r);
        b.subtotalSemIpi += t.sem;
        b.totalComIpi += t.total;
      }
      const d = r.updatedAt ?? r.createdAt ?? "";
      if (d > b.ultimaMov) b.ultimaMov = d;
    }
    b.representante =
      mostFrequent(b.clientes.map((c) => repDe(c.representante))) ||
      mostFrequent(b.requests.map((r) => repDe(r.client?.representante)));
    if (!b.repKeys.size) b.repKeys.add(SEM_REPRESENTANTE);
    b.cnpjDigits = [...cnpjs];
    b.alertas = [...new Set(b.alertas)];
    b.haystack = normText(hay.join(" | "));
  }
  return [...map.values()].sort(
    (a, b) =>
      (b.ultimaMov || "").localeCompare(a.ultimaMov || "") || a.name.localeCompare(b.name, "pt-BR"),
  );
}

/** Representantes do filtro: os do cadastro (ativos) e os que aparecem nas contas. */
export function listarRepresentantes(
  contas: Conta[],
  cadastro: Pick<RepresentanteInfo, "nome" | "ativo">[] = [],
): { key: string; label: string }[] {
  const map = new Map<string, string>();
  for (const r of cadastro) if (r.ativo) map.set(chaveRepresentante(r.nome), r.nome);
  for (const b of contas) {
    for (const v of [
      ...b.clientes.map((c) => repDe(c.representante)),
      ...b.requests.map((r) => repDe(r.client?.representante)),
    ]) {
      const k = chaveRepresentante(v);
      if (k && !map.has(k)) map.set(k, v);
    }
  }
  return [...map.entries()]
    .map(([key, label]) => ({ key, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

export function filtrarContas(contas: Conta[], query: string, repKey: string): Conta[] {
  const q = normText(query);
  const qDigits = digits(query);
  return contas.filter((b) => {
    if (repKey && !b.repKeys.has(repKey)) return false;
    if (!q) return true;
    if (b.haystack.includes(q)) return true;
    return qDigits.length >= 4 && b.cnpjDigits.some((c) => c.includes(qDigits));
  });
}

export interface Kpis {
  marcas: number;
  sodsEmOrcamento: number;
  f8Pendentes: number;
  subtotalSemIpi: number;
  totalComIpi: number;
}
export function contaKpis(contas: Conta[]): Kpis {
  return contas.reduce<Kpis>(
    (k, b) => ({
      marcas: k.marcas + 1,
      sodsEmOrcamento: k.sodsEmOrcamento + b.sodsAbertas,
      f8Pendentes: k.f8Pendentes + b.f8Pendentes,
      subtotalSemIpi: k.subtotalSemIpi + b.subtotalSemIpi,
      totalComIpi: k.totalComIpi + b.totalComIpi,
    }),
    { marcas: 0, sodsEmOrcamento: 0, f8Pendentes: 0, subtotalSemIpi: 0, totalComIpi: 0 },
  );
}

/* --------------------------------- Lead time --------------------------------- */

/** Insumos de compra demorada citados na especificação (15 a 30 dias). */
export const INSUMOS_LEAD_TIME_LONGO: { nome: string; padrao: RegExp }[] = [
  { nome: "Cartão Paraná", padrao: /\bPARANA\b/ },
  { nome: "Fita Gorgurão", padrao: /\bGORGURAO\b/ },
  { nome: "Janela PET", padrao: /\bPET\b/ },
];

/** Insumo do cadastro (substrato ou acabamento) com prazo de entrega informado. */
export interface PrazoInsumo {
  nome: string;
  dias: number;
}
export const LEAD_TIME_LONGO_DIAS = 15;

function textosDoItem(it: RequestItem): string[] {
  const out = [
    it.material ?? "",
    MATERIALS.find((m) => m.id === it.material)?.label ?? "",
    it.papelEspecialDetalhe ?? "",
    it.cordaoOutrosDetalhe ?? "",
    ...(it.finishings ?? []).map((f) => finishingLabel(f)),
    ...(it.finishingsVerso ?? []).map((f) => finishingLabel(f)),
  ];
  for (const c of getEngineeringComponents(it.engineering))
    out.push(c.substratoNome ?? "", c.papelEspecialDetalhe ?? "");
  return out.filter(Boolean);
}

/**
 * Insumos de lead time longo do item: pela lista da especificação ou por
 * substrato/acabamento do cadastro com prazo de entrega ≥ 15 dias.
 */
export function insumosLeadTime(it: RequestItem, prazos: PrazoInsumo[] = []): string[] {
  const textos = textosDoItem(it).map(normText);
  const achados = new Set<string>();
  for (const ins of INSUMOS_LEAD_TIME_LONGO)
    if (textos.some((t) => ins.padrao.test(t))) achados.add(ins.nome);
  for (const p of prazos) {
    if (p.dias < LEAD_TIME_LONGO_DIAS) continue;
    const alvo = normText(p.nome);
    if (alvo && textos.some((t) => t.includes(alvo))) achados.add(`${p.nome} (${p.dias} dias)`);
  }
  return [...achados];
}

/* ----------------------------------- Radar ----------------------------------- */

export type TipoRadar = "arte" | "proposta" | "sod" | "leadtime";
export interface RadarItem {
  tipo: TipoRadar;
  brandKey: string;
  brandName: string;
  requestId: string;
  /** Dias parado (arte/proposta/sod). */
  dias: number;
  produto: string;
  /** Insumos de lead time longo (tipo leadtime). */
  insumos?: string[];
  /** Registro já virou pedido (lead time de pedido em aberto). */
  pedido?: string;
}

const ORDEM_RADAR: Record<TipoRadar, number> = { arte: 0, proposta: 1, sod: 2, leadtime: 3 };

/** Data do orçamento salvo mais recente de cada S.O.D. */
export function ultimoOrcamentoPorSod(orcamentos: OrcamentoResumo[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const o of orcamentos) {
    const atual = m.get(o.requestId);
    if (!atual || o.atualizadoEm > atual) m.set(o.requestId, o.atualizadoEm);
  }
  return m;
}

/**
 * Pendências do dia: artes aguardando o cliente há mais de 48 h, propostas
 * (orçamento salvo) sem retorno há mais de X dias, S.O.D. em orçamento sem
 * atualização há mais de X dias e registros em aberto com insumo de lead time longo.
 */
export function montarRadar(
  contas: Conta[],
  aprov: AprovacaoMap,
  opcoes: {
    orcamentos?: OrcamentoResumo[];
    diasProposta?: number;
    prazos?: PrazoInsumo[];
    now?: number;
  } = {},
): RadarItem[] {
  const now = opcoes.now ?? Date.now();
  const diasProposta = opcoes.diasProposta ?? PROPOSTA_PARADA_DIAS;
  const orc = ultimoOrcamentoPorSod(opcoes.orcamentos ?? []);
  const out: RadarItem[] = [];
  for (const b of contas) {
    for (const r of b.requests) {
      const produto = r.tituloConjugacao || r.items?.[0]?.nomeProduto || "";
      const base = { brandKey: b.key, brandName: b.name, requestId: r.id, produto };
      if (isAprovacaoPendente(r, aprov)) {
        const since =
          aprov[r.id]?.status === "pendente"
            ? aprov[r.id]?.created_at
            : (r.f8?.updatedAt ?? r.updatedAt);
        if (horasDesde(since, now) >= ARTE_PENDENTE_HORAS)
          out.push({ ...base, tipo: "arte", dias: daysSince(since, now) });
      } else if (!pedidoAtivo(r) && !isPerdida(r) && isSod(r)) {
        const dataOrc = orc.get(r.id);
        const proposta = r.status === "Finalizado" || (r.status === "Em Orçamento" && !!dataOrc);
        if (proposta) {
          const desde = [dataOrc, r.updatedAt].filter(Boolean).sort().at(-1);
          const dias = daysSince(desde, now);
          if (dias > diasProposta) out.push({ ...base, tipo: "proposta", dias });
        } else if (r.status === "Em Orçamento") {
          const dias = daysSince(r.updatedAt ?? r.createdAt, now);
          if (dias > diasProposta) out.push({ ...base, tipo: "sod", dias });
        }
      }
      const aberto =
        !isPerdida(r) &&
        r.status !== "Cancelado" &&
        (!isPedido(r) ||
          (pedidoAtivo(r) && (r.pedido?.statusPedido ?? "Aguardando PCP") === "Aguardando PCP"));
      if (aberto) {
        const insumos = [
          ...new Set((r.items ?? []).flatMap((it) => insumosLeadTime(it, opcoes.prazos))),
        ];
        if (insumos.length)
          out.push({
            ...base,
            tipo: "leadtime",
            dias: daysSince(r.updatedAt ?? r.createdAt, now),
            insumos,
            ...(isPedido(r) ? { pedido: r.pedido!.numeroPedido } : {}),
          });
      }
    }
  }
  return out.sort((a, b) => ORDEM_RADAR[a.tipo] - ORDEM_RADAR[b.tipo] || b.dias - a.dias);
}

/* ----------------------------------- Repique ----------------------------------- */

export interface Repique {
  brandKey: string;
  brandName: string;
  produto: string;
  requestId: string;
  numeroPedido: string;
  ultimoPedido: string;
  dias: number;
  faixa: 60 | 90;
}

/** SKUs (marca + produto) cujo último pedido ativo tem mais de 60 ou 90 dias. */
export function montarRepiques(contas: Conta[], now = Date.now()): Repique[] {
  const ultimo = new Map<string, Repique>();
  for (const b of contas) {
    for (const r of b.requests) {
      if (!pedidoAtivo(r)) continue;
      const data = dataDoPedido(r);
      for (const it of r.items ?? []) {
        const produto = it.nomeProduto?.trim();
        if (!produto) continue;
        const k = `${b.key}::${normText(produto)}`;
        const atual = ultimo.get(k);
        if (atual && atual.ultimoPedido >= data) continue;
        ultimo.set(k, {
          brandKey: b.key,
          brandName: b.name,
          produto,
          requestId: r.id,
          numeroPedido: r.pedido!.numeroPedido,
          ultimoPedido: data,
          dias: 0,
          faixa: 60,
        });
      }
    }
  }
  const out: Repique[] = [];
  for (const x of ultimo.values()) {
    const dias = daysSince(`${x.ultimoPedido}T12:00:00`, now);
    if (dias <= REPIQUE_DIAS[0]) continue;
    out.push({ ...x, dias, faixa: dias > REPIQUE_DIAS[1] ? 90 : 60 });
  }
  return out.sort((a, b) => a.dias - b.dias);
}

/* ------------------------------------ Funil ------------------------------------ */

export type Etapa = "desenvolvimento" | "orcamento" | "proposta" | "arte" | "pedido" | "perdida";

export const ETAPAS: { id: Etapa; rotulo: string }[] = [
  { id: "desenvolvimento", rotulo: "S.O.D. em desenvolvimento" },
  { id: "orcamento", rotulo: "Em orçamento" },
  { id: "proposta", rotulo: "Proposta enviada" },
  { id: "arte", rotulo: "Em aprovação de arte" },
  { id: "pedido", rotulo: "Pedido confirmado" },
];

/**
 * Etapa atual do registro (uma só, na ordem de prioridade):
 * perdida (cancelada/sem retorno) → pedido ativo → arte pendente (F8 não
 * aprovada) → proposta (S.O.D. finalizada ou com orçamento salvo) → em orçamento
 * → em desenvolvimento (aguardando análise ou em desenvolvimento).
 */
export function etapaDe(
  r: PackagingRequest,
  aprov: AprovacaoMap,
  comOrcamento: Set<string>,
): Etapa | null {
  if (pedidoAtivo(r)) return "pedido";
  if (isPerdida(r)) return isSod(r) ? "perdida" : null;
  if (isF8(r) && f8Status(r) !== F8_APROVADO) return "arte";
  if (!isSod(r)) return null;
  if (r.status === "Finalizado" || (r.status === "Em Orçamento" && comOrcamento.has(r.id)))
    return "proposta";
  if (r.status === "Em Orçamento") return "orcamento";
  if (r.status === "Aguardando Análise" || r.status === "Em Desenvolvimento")
    return "desenvolvimento";
  return null;
}

export interface Funil {
  etapas: Record<Etapa, number>;
  /** Valor sem IPI: propostas (preço do orçamento salvo) e pedidos. */
  valorPropostas: number;
  valorPedidos: number;
  perdidas: number;
  /** Pedidos ÷ (pedidos + perdidas), só registros que nasceram como S.O.D. */
  conversao: number | null;
  motivos: { motivo: string; total: number }[];
  semMotivo: PackagingRequest[];
}

export const SEM_MOTIVO = "Motivo não informado";

export function montarFunil(
  requests: PackagingRequest[],
  aprov: AprovacaoMap,
  orcamentos: OrcamentoResumo[] = [],
): Funil {
  const comOrc = new Set(orcamentos.map((o) => o.requestId));
  const precoPorSod = new Map<string, number>();
  for (const o of orcamentos)
    precoPorSod.set(o.requestId, (precoPorSod.get(o.requestId) ?? 0) + num(o.precoTotal));
  const etapas: Record<Etapa, number> = {
    desenvolvimento: 0,
    orcamento: 0,
    proposta: 0,
    arte: 0,
    pedido: 0,
    perdida: 0,
  };
  let valorPropostas = 0;
  let valorPedidos = 0;
  let ganhasSod = 0;
  const motivos = new Map<string, number>();
  const semMotivo: PackagingRequest[] = [];
  for (const r of requests) {
    const e = etapaDe(r, aprov, comOrc);
    if (!e) continue;
    etapas[e]++;
    if (e === "proposta") valorPropostas += precoPorSod.get(r.id) ?? 0;
    if (e === "pedido") {
      valorPedidos += totaisDoPedido(r).sem;
      if (isSod(r)) ganhasSod++;
    }
    if (e === "perdida") {
      const m = r.motivoPerda?.trim() || SEM_MOTIVO;
      motivos.set(m, (motivos.get(m) ?? 0) + 1);
      if (!r.motivoPerda?.trim()) semMotivo.push(r);
    }
  }
  const encerradas = ganhasSod + etapas.perdida;
  return {
    etapas,
    valorPropostas,
    valorPedidos,
    perdidas: etapas.perdida,
    conversao: encerradas ? ganhasSod / encerradas : null,
    motivos: [...motivos.entries()]
      .map(([motivo, total]) => ({ motivo, total }))
      .sort((a, b) => b.total - a.total || a.motivo.localeCompare(b.motivo, "pt-BR")),
    semMotivo,
  };
}

/** Representante do registro (cliente do cadastro, já mesclado na leitura). */
export const representanteDoRegistro = (r: PackagingRequest) =>
  repDe(r.client?.representante) || "";

/** Funil por representante (registros agrupados pelo representante do cliente). */
export function funilPorRepresentante(
  requests: PackagingRequest[],
  aprov: AprovacaoMap,
  orcamentos: OrcamentoResumo[] = [],
): { representante: string; funil: Funil }[] {
  const grupos = new Map<string, { nome: string; regs: PackagingRequest[] }>();
  for (const r of requests) {
    const nome = representanteDoRegistro(r) || "Sem representante";
    const k = chaveRepresentante(nome);
    const g = grupos.get(k) ?? { nome, regs: [] };
    g.regs.push(r);
    grupos.set(k, g);
  }
  return [...grupos.values()]
    .map((g) => ({ representante: g.nome, funil: montarFunil(g.regs, aprov, orcamentos) }))
    .sort(
      (a, b) =>
        b.funil.valorPedidos - a.funil.valorPedidos ||
        a.representante.localeCompare(b.representante, "pt-BR"),
    );
}

/* ------------------------------ Movimentações / SKUs ------------------------------ */

export interface Movimento {
  tipo: "SOD" | "F8" | "Pedido";
  requestId: string;
  codigo: string;
  titulo: string;
  status: string;
  data: string;
  valor?: number;
}
export function contaMovimentos(b: Conta): Movimento[] {
  const out: Movimento[] = [];
  for (const r of b.requests) {
    const nomes = (r.items ?? []).map((i) => i.nomeProduto).filter(Boolean);
    const titulo =
      r.tituloConjugacao ||
      (nomes.length > 1 ? `${nomes[0]} +${nomes.length - 1}` : (nomes[0] ?? "—"));
    if (isSod(r))
      out.push({
        tipo: "SOD",
        requestId: r.id,
        codigo: r.id,
        titulo,
        status: r.status,
        data: r.updatedAt ?? r.createdAt,
      });
    if (isF8(r))
      out.push({
        tipo: "F8",
        requestId: r.id,
        codigo: r.id,
        titulo,
        status: f8Status(r),
        data: r.f8?.updatedAt ?? r.updatedAt ?? r.createdAt,
      });
    if (isPedido(r))
      out.push({
        tipo: "Pedido",
        requestId: r.id,
        codigo: `Pedido ${r.pedido!.numeroPedido}`,
        titulo,
        status: r.pedido?.statusPedido ?? "Aguardando PCP",
        data: r.pedido?.dataEntrada || r.updatedAt || r.createdAt,
        valor: totaisDoPedido(r).sem,
      });
  }
  return out.sort((a, b) => String(b.data).localeCompare(String(a.data)));
}

export interface SkuRow {
  key: string;
  requestId: string;
  itemId: string;
  produto: string;
  componente: string;
  categoria: string;
  dimensoes: string;
  substrato: string;
  codigoFaca: string;
  facaExistente: boolean;
  temF8: boolean;
  revisao: string;
  f8Status: string;
  data: string;
}

function itemDims(it: RequestItem): string {
  const parts = [it.width, it.height, it.length].map((n) => Number(n) || 0);
  return parts.some((n) => n > 0) ? parts.filter((n, i) => n > 0 || i < 2).join(" × ") : "—";
}
function itemSubstrato(it: RequestItem): string {
  const label = MATERIALS.find((m) => m.id === it.material)?.label ?? it.material ?? "";
  return [label, label && /\d\s*g/i.test(label) ? "" : it.gramatura]
    .filter(Boolean)
    .join(" ")
    .trim();
}

/** Catálogo de SKUs e facas extraído das S.O.D. e fichas F8 da marca (um registro por componente). */
export function contaSkus(b: Conta): SkuRow[] {
  const rows: SkuRow[] = [];
  for (const r of b.requests) {
    if (r.origemRegistro === "PEDIDO") continue;
    const temF8 = isF8(r);
    const forms = r.f8?.forms ?? {};
    for (const it of r.items ?? []) {
      if (!it.nomeProduto?.trim()) continue;
      const model = MODELS.find((m) => m.id === it.modelId);
      const categoria = CATEGORIES.find((c) => c.id === model?.category)?.label ?? "—";
      const comps = getEngineeringComponents(it.engineering);
      const prefix = `${it.itemId}::`;
      const names = new Set<string>(comps.map((c) => c.nome));
      for (const k of Object.keys(forms))
        if (k.startsWith(prefix)) names.add(k.slice(prefix.length));
      if (!names.size) names.add("");
      for (const nome of names) {
        const comp = comps.find((c) => c.nome === nome);
        const form = forms[`${prefix}${nome}`] ?? (names.size === 1 ? forms[nome] : undefined);
        const revs = Array.isArray(form?.revisoes) ? form.revisoes : [];
        rows.push({
          key: `${r.id}:${it.itemId}:${nome}`,
          requestId: r.id,
          itemId: it.itemId,
          produto: it.nomeProduto.trim(),
          componente: names.size > 1 ? nome : "",
          categoria,
          dimensoes: itemDims(it),
          substrato: String(form?.substratoReal || comp?.substratoNome || itemSubstrato(it) || "—"),
          codigoFaca: String(form?.codigoFaca || comp?.codigoFaca || "").trim(),
          facaExistente: (form?.faca_existente ?? comp?.faca_existente) === true,
          temF8,
          revisao: temF8 ? String(revs[revs.length - 1]?.num || "REV 00") : "",
          f8Status: temF8 ? f8Status(r) : "",
          data: r.updatedAt ?? r.createdAt ?? "",
        });
      }
    }
  }
  return rows.sort((a, b) => b.data.localeCompare(a.data));
}

export function countSkus(rows: SkuRow[]): number {
  return new Set(rows.map((r) => normText(r.produto))).size;
}
export function filterSkus(rows: SkuRow[], query: string): SkuRow[] {
  const q = normText(query);
  if (!q) return rows;
  return rows.filter((r) =>
    normText(
      [r.produto, r.componente, r.codigoFaca, r.categoria, r.substrato, r.requestId].join(" "),
    ).includes(q),
  );
}

/* --------------------------- Faturamento e curva ABC --------------------------- */

export interface Faturamento {
  pedidos: number;
  subtotalSemIpi: number;
  totalComIpi: number;
  ticketMedio: number;
  /** Entradas (sinal) = % sobre o subtotal sem IPI (S1: calcEntrada). */
  entradas: number;
  pedidosComEntrada: number;
  /** Total com IPI − entrada, dos pedidos ainda não faturados/entregues. */
  saldoAFaturar: number;
}

/** Faturamento dos pedidos ativos com data de entrada a partir de `desde` (AAAA-MM-DD). */
export function faturamento(
  requests: PackagingRequest[],
  desde: string | null = null,
): Faturamento {
  const f: Faturamento = {
    pedidos: 0,
    subtotalSemIpi: 0,
    totalComIpi: 0,
    ticketMedio: 0,
    entradas: 0,
    pedidosComEntrada: 0,
    saldoAFaturar: 0,
  };
  for (const r of requests) {
    if (!pedidoAtivo(r) || (desde && dataDoPedido(r) < desde)) continue;
    const t = totaisDoPedido(r);
    const entrada = num(r.pedido?.valorEntrada);
    f.pedidos++;
    f.subtotalSemIpi += t.sem;
    f.totalComIpi += t.total;
    f.entradas += entrada;
    if (entrada > 0) f.pedidosComEntrada++;
    if (r.pedido?.statusPedido !== "Faturado / Entregue") f.saldoAFaturar += t.total - entrada;
  }
  f.ticketMedio = f.pedidos ? f.subtotalSemIpi / f.pedidos : 0;
  return f;
}

export type ClasseAbc = "A" | "B" | "C";
export interface LinhaAbc {
  conta: Conta;
  faturamento: Faturamento;
  participacao: number;
  acumulado: number;
  classe: ClasseAbc | null;
}

/** Curva ABC das contas pelo faturamento sem IPI: A até 80% acumulado, B até 95%, C o resto. */
export function curvaAbc(contas: Conta[], desde: string | null = null): LinhaAbc[] {
  const linhas = contas
    .map((conta) => ({ conta, faturamento: faturamento(conta.requests, desde) }))
    .filter((l) => l.faturamento.pedidos > 0)
    .sort(
      (a, b) =>
        b.faturamento.subtotalSemIpi - a.faturamento.subtotalSemIpi ||
        a.conta.name.localeCompare(b.conta.name, "pt-BR"),
    );
  const total = linhas.reduce((s, l) => s + l.faturamento.subtotalSemIpi, 0);
  let antes = 0;
  return linhas.map((l) => {
    const participacao = total ? l.faturamento.subtotalSemIpi / total : 0;
    const classe: ClasseAbc | null =
      total <= 0 ? null : antes < 0.8 ? "A" : antes < 0.95 ? "B" : "C";
    antes += participacao;
    return { ...l, participacao, acumulado: antes, classe };
  });
}

/* ------------------------- Preço do último pedido × custo ------------------------- */

export interface PrecoCusto {
  key: string;
  brandKey: string;
  produto: string;
  requestId: string;
  numeroPedido: string;
  dataPedido: string;
  quantidade: number;
  precoUnitario: number;
  /** Custo industrial unitário do orçamento salvo (primeira tiragem). */
  custoUnitario: number | null;
  precoOrcado: number | null;
  dataCusto: string | null;
  margem: number | null;
  /** Orçamento salvo há mais de 90 dias antes de hoje: recalcular com o custo atual. */
  custoAntigo: boolean;
}

export const CUSTO_ANTIGO_DIAS = 90;

/** Último pedido de cada SKU da conta frente ao custo do orçamento salvo do mesmo item (ou do mesmo produto). */
export function precoVsCusto(
  contas: Conta[],
  orcamentos: OrcamentoResumo[],
  now = Date.now(),
): PrecoCusto[] {
  const porItem = new Map(orcamentos.map((o) => [`${o.requestId}:${o.itemId}`, o]));
  // Orçamento mais recente por marca + produto (pedido de repetição não tem orçamento próprio).
  const porProduto = new Map<string, OrcamentoResumo>();
  for (const b of contas)
    for (const r of b.requests)
      for (const it of r.items ?? []) {
        const o = porItem.get(`${r.id}:${it.itemId}`);
        if (!o || !it.nomeProduto?.trim()) continue;
        const k = `${b.key}::${normText(it.nomeProduto)}`;
        const atual = porProduto.get(k);
        if (!atual || o.atualizadoEm > atual.atualizadoEm) porProduto.set(k, o);
      }
  const ultimo = new Map<string, PrecoCusto>();
  for (const b of contas) {
    for (const r of b.requests) {
      if (!pedidoAtivo(r)) continue;
      const data = dataDoPedido(r);
      for (const it of r.items ?? []) {
        const produto = it.nomeProduto?.trim();
        const preco = num(it.valorUnitario);
        if (!produto || preco <= 0) continue;
        const k = `${b.key}::${normText(produto)}`;
        const atual = ultimo.get(k);
        if (atual && atual.dataPedido >= data) continue;
        const o = porItem.get(`${r.id}:${it.itemId}`) ?? porProduto.get(k);
        const q0 = o?.quantidades?.[0] ?? 0;
        const custoUnitario =
          o && o.custoIndustrial != null && q0 > 0 ? o.custoIndustrial / q0 : null;
        ultimo.set(k, {
          key: k,
          brandKey: b.key,
          produto,
          requestId: r.id,
          numeroPedido: r.pedido!.numeroPedido,
          dataPedido: data,
          quantidade: num(it.quantidadeConfirmada),
          precoUnitario: preco,
          custoUnitario,
          precoOrcado: o?.precoUnitario ?? null,
          dataCusto: o?.atualizadoEm ?? null,
          margem: custoUnitario != null ? (preco - custoUnitario) / preco : null,
          custoAntigo: !!o && daysSince(o.atualizadoEm, now) > CUSTO_ANTIGO_DIAS,
        });
      }
    }
  }
  return [...ultimo.values()].sort((a, b) => b.dataPedido.localeCompare(a.dataPedido));
}

/* --------------------------- Carteira por representante --------------------------- */

export interface CarteiraRep {
  representante: string;
  cadastro: RepresentanteInfo | null;
  contas: number;
  pedidos: number;
  vendidoSemIpi: number;
  /** Vendido sem IPI no mês corrente (para a meta). */
  vendidoMes: number;
  meta: number | null;
  /** vendidoMes ÷ meta. */
  atingimento: number | null;
  /** Margem média ponderada dos itens com custo de orçamento salvo. */
  margemMedia: number | null;
  /** Σ subtotal sem IPI × % (comissão do cliente; senão a padrão do representante). */
  comissaoPrevista: number;
}

/** Carteira, metas e previsão de comissão por representante (pedidos ativos desde `desde`). */
export function carteiraPorRepresentante(
  contas: Conta[],
  cadastro: RepresentanteInfo[],
  orcamentos: OrcamentoResumo[],
  opcoes: { desde?: string | null; mes?: string } = {},
): CarteiraRep[] {
  const desde = opcoes.desde ?? null;
  const mes = opcoes.mes ?? new Date().toISOString().slice(0, 7);
  const porChave = new Map(cadastro.map((r) => [chaveRepresentante(r.nome), r]));
  const porItem = new Map(orcamentos.map((o) => [`${o.requestId}:${o.itemId}`, o]));
  const grupos = new Map<
    string,
    CarteiraRep & { contasSet: Set<string>; receitaComCusto: number; margemValor: number }
  >();
  const grupo = (nome: string) => {
    const k = chaveRepresentante(nome) || SEM_REPRESENTANTE;
    let g = grupos.get(k);
    if (!g) {
      const cad = porChave.get(k) ?? null;
      g = {
        representante: cad?.nome ?? (nome || "Sem representante"),
        cadastro: cad,
        contas: 0,
        pedidos: 0,
        vendidoSemIpi: 0,
        vendidoMes: 0,
        meta: cad?.meta_mensal ?? null,
        atingimento: null,
        margemMedia: null,
        comissaoPrevista: 0,
        contasSet: new Set(),
        receitaComCusto: 0,
        margemValor: 0,
      };
      grupos.set(k, g);
    }
    return g;
  };
  for (const b of contas) {
    if (b.representante) grupo(b.representante).contasSet.add(b.key);
    for (const r of b.requests) {
      if (!pedidoAtivo(r)) continue;
      const g = grupo(representanteDoRegistro(r) || b.representante);
      g.contasSet.add(b.key);
      const data = dataDoPedido(r);
      const t = totaisDoPedido(r);
      if (data.slice(0, 7) === mes) g.vendidoMes += t.sem;
      if (desde && data < desde) continue;
      g.pedidos++;
      g.vendidoSemIpi += t.sem;
      const pctCliente = num(String(r.client?.comissao ?? "").replace(",", "."));
      const pct = pctCliente > 0 ? pctCliente : num(g.cadastro?.comissao_padrao_pct);
      g.comissaoPrevista += t.sem * (pct / 100);
      for (const it of r.items ?? []) {
        const o = porItem.get(`${r.id}:${it.itemId}`);
        const q0 = o?.quantidades?.[0] ?? 0;
        const q = num(it.quantidadeConfirmada);
        const preco = num(it.valorUnitario);
        if (!o || o.custoIndustrial == null || q0 <= 0 || q <= 0 || preco <= 0) continue;
        const custo = o.custoIndustrial / q0;
        g.receitaComCusto += preco * q;
        g.margemValor += (preco - custo) * q;
      }
    }
  }
  for (const r of cadastro) if (r.ativo) grupo(r.nome);
  return [...grupos.values()]
    .map(({ contasSet, receitaComCusto, margemValor, ...g }) => ({
      ...g,
      contas: contasSet.size,
      atingimento: g.meta && g.meta > 0 ? g.vendidoMes / g.meta : null,
      margemMedia: receitaComCusto > 0 ? margemValor / receitaComCusto : null,
    }))
    .sort(
      (a, b) =>
        b.vendidoSemIpi - a.vendidoSemIpi ||
        a.representante.localeCompare(b.representante, "pt-BR"),
    );
}
