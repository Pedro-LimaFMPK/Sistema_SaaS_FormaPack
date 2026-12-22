/**
 * Solicitações de compra (D-031): um produto por solicitação.
 * As regras valem no banco (gatilho e RLS); aqui ficam os rótulos, a ordem dos
 * status e as mesmas regras para a tela mostrar só os botões que funcionam.
 */

export type TipoSolicitacao = "producao" | "facilities";
export type Prioridade = "baixa" | "media" | "alta" | "urgente";
export type StatusSolicitacao =
  | "aguardando_aprovacao"
  | "em_andamento"
  | "aguardando_pagamento"
  | "aguardando_chegada"
  | "finalizado"
  | "cancelado";

export interface Solicitacao {
  id: string;
  numero: number;
  tipo: TipoSolicitacao;
  insumo_id: string | null;
  descricao: string | null;
  quantidade: number;
  unidade: string;
  medida: string | null;
  tem_os: boolean;
  numero_os: string | null;
  prioridade: Prioridade;
  data_ideal: string | null;
  observacao: string | null;
  status: StatusSolicitacao;
  fornecedor_id: string | null;
  /** Onde comprou, quando não é fornecedor cadastrado (ex.: Mercado Livre). */
  fornecedor_outro: string | null;
  /** Valor total da compra, informado por Compras com o fornecedor. */
  valor_total: number | null;
  /** Ordem de pagamento: 0 paga primeiro; vários itens podem ter o mesmo número. */
  ordem_pagamento: number | null;
  motivo_cancelamento: string | null;
  solicitante_id: string;
  solicitante_nome: string | null;
  created_at: string;
  aprovado_em: string | null;
  finalizado_em: string | null;
  cancelado_em: string | null;
  insumo?: { nome: string | null; grupo_id: string | null } | null;
  fornecedor?: { nome: string } | null;
}

export interface PermissoesCompras {
  gerir: boolean;
  ver_todas: boolean;
  /** Vê o valor das compras: PCP, Compras ou Financeiro com cargo de coordenação+ (D-032). */
  ver_valores: boolean;
  /** Acessa a tela Pagamentos: PCP, Compras e Financeiro (D-033). */
  ver_pagamentos: boolean;
  /** Define a ordem de pagamento: PCP e Compras (D-033). */
  priorizar_pagamentos: boolean;
  usuario: string | null;
}

/** Campos que quem abre preenche (e edita enquanto aguarda aprovação). */
export interface Rascunho {
  insumo_id: string;
  descricao: string;
  quantidade: string;
  unidade: string;
  medida: string;
  tem_os: boolean;
  numero_os: string;
  prioridade: Prioridade | "";
  data_ideal: string;
  observacao: string;
}

export const RASCUNHO_VAZIO: Rascunho = {
  insumo_id: "",
  descricao: "",
  quantidade: "",
  unidade: "",
  medida: "",
  tem_os: false,
  numero_os: "",
  prioridade: "",
  data_ideal: "",
  observacao: "",
};

export const ORDEM_STATUS: StatusSolicitacao[] = [
  "aguardando_aprovacao",
  "em_andamento",
  "aguardando_pagamento",
  "aguardando_chegada",
  "finalizado",
];

export const ROTULO_STATUS: Record<StatusSolicitacao, string> = {
  aguardando_aprovacao: "Aguardando aprovação",
  em_andamento: "Em andamento",
  aguardando_pagamento: "Aguardando pagamento",
  aguardando_chegada: "Aguardando chegada",
  finalizado: "Finalizado",
  cancelado: "Cancelado",
};

export const ROTULO_TIPO: Record<TipoSolicitacao, string> = {
  producao: "Produção",
  facilities: "Facilities",
};

export const PRIORIDADES: { valor: Prioridade; rotulo: string }[] = [
  { valor: "baixa", rotulo: "Baixa" },
  { valor: "media", rotulo: "Média" },
  { valor: "alta", rotulo: "Alta" },
  { valor: "urgente", rotulo: "Urgente" },
];
export const rotuloPrioridade = (p: Prioridade) =>
  PRIORIDADES.find((x) => x.valor === p)?.rotulo ?? p;

export const UNIDADES = [
  "un",
  "kg",
  "g",
  "rolo",
  "m",
  "m²",
  "folha",
  "caixa",
  "pacote",
  "litro",
  "galão",
  "serviço",
];

export const encerrada = (s: StatusSolicitacao) => s === "finalizado" || s === "cancelado";

export function proximoStatus(s: StatusSolicitacao): StatusSolicitacao | null {
  const i = ORDEM_STATUS.indexOf(s);
  return i >= 0 && i < ORDEM_STATUS.length - 1 ? ORDEM_STATUS[i + 1]! : null;
}

/**
 * O fornecedor é informado só ao passar para "aguardando pagamento"; depois disso
 * ninguém o altera (nem Financeiro, nem Almoxarifado). O banco garante.
 */
export const pedeFornecedor = (proximo: StatusSolicitacao | null) =>
  proximo === "aguardando_pagamento";

export const eDono = (s: Pick<Solicitacao, "solicitante_id">, p: PermissoesCompras | undefined) =>
  !!p?.usuario && s.solicitante_id === p.usuario;

export const podeEditar = (s: Solicitacao, p: PermissoesCompras | undefined) =>
  s.status === "aguardando_aprovacao" && eDono(s, p);

export const podeCancelar = (s: Solicitacao, p: PermissoesCompras | undefined) =>
  !encerrada(s.status) && (!!p?.gerir || (s.status === "aguardando_aprovacao" && eDono(s, p)));

export const podeAvancar = (s: Solicitacao, p: PermissoesCompras | undefined) =>
  !!p?.gerir && proximoStatus(s.status) !== null && !encerrada(s.status);

/** "1,5" ou "1.5" → 1.5; inválido → null. */
export function lerQuantidade(t: string): number | null {
  const s = t.trim();
  // Com vírgula, o ponto é separador de milhar ("1.200,5"); sem vírgula, é decimal ("2.5").
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
  return s && Number.isFinite(n) && n > 0 ? n : null;
}

export type ErrosRascunho = Partial<Record<keyof Rascunho, string>>;

/** Erros que dizem como corrigir; vazio quando pode seguir. */
export function validar(r: Rascunho, tipo: TipoSolicitacao): ErrosRascunho {
  const e: ErrosRascunho = {};
  if (tipo === "producao" && !r.insumo_id) e.insumo_id = "Escolha o insumo.";
  if (tipo === "facilities" && !r.descricao.trim()) e.descricao = "Descreva o que precisa comprar.";
  if (lerQuantidade(r.quantidade) === null) e.quantidade = "Informe uma quantidade maior que zero.";
  if (!r.unidade) e.unidade = "Escolha a unidade.";
  if (r.tem_os && !r.numero_os.trim()) e.numero_os = "Informe o número da O.S.";
  if (!r.prioridade) e.prioridade = "Escolha a prioridade.";
  return e;
}

/** Linha para gravar no banco (o gatilho completa solicitante, status e datas). */
export function paraBanco(r: Rascunho, tipo: TipoSolicitacao) {
  const vazio = (v: string) => v.trim() || null;
  return {
    tipo,
    insumo_id: tipo === "producao" ? r.insumo_id || null : null,
    descricao: tipo === "facilities" ? vazio(r.descricao) : null,
    quantidade: lerQuantidade(r.quantidade)!,
    unidade: r.unidade,
    medida: vazio(r.medida),
    tem_os: r.tem_os,
    numero_os: r.tem_os ? vazio(r.numero_os) : null,
    prioridade: r.prioridade as Prioridade,
    data_ideal: r.data_ideal || null,
    observacao: vazio(r.observacao),
  };
}

export function paraRascunho(s: Solicitacao): Rascunho {
  return {
    insumo_id: s.insumo_id ?? "",
    descricao: s.descricao ?? "",
    quantidade: String(s.quantidade).replace(".", ","),
    unidade: s.unidade,
    medida: s.medida ?? "",
    tem_os: s.tem_os,
    numero_os: s.numero_os ?? "",
    prioridade: s.prioridade,
    data_ideal: s.data_ideal ?? "",
    observacao: s.observacao ?? "",
  };
}

/** Fornecedor cadastrado ou o nome digitado em "Outros". */
export const nomeFornecedor = (s: Solicitacao) => s.fornecedor?.nome ?? s.fornecedor_outro ?? null;

/** Valor da opção "Outros" na lista de fornecedores. */
export const FORNECEDOR_OUTRO = "__outro";

export const nomeProduto = (s: Solicitacao) =>
  (s.tipo === "producao" ? s.insumo?.nome : s.descricao) ?? "Sem produto";

export function textoQuantidade(q: number, unidade: string, medida?: string | null) {
  const n = q.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  return `${n} ${unidade}${medida ? ` · ${medida}` : ""}`;
}

/** Ordem de pagamento: menor número primeiro, sem ordem por último; empate pela data ideal e abertura. */
export function ordenarPagamentos(lista: Solicitacao[]): Solicitacao[] {
  const ordem = (s: Solicitacao) => s.ordem_pagamento ?? Number.POSITIVE_INFINITY;
  const ideal = (s: Solicitacao) => s.data_ideal ?? "9999-12-31";
  return [...lista].sort(
    (a, b) =>
      ordem(a) - ordem(b) ||
      ideal(a).localeCompare(ideal(b)) ||
      a.created_at.localeCompare(b.created_at),
  );
}

/** Campo de ordem: vazio → sem ordem; inteiro ≥ 0; outro → inválido (undefined). */
export function lerOrdem(t: string): number | null | undefined {
  const s = t.trim();
  if (!s) return null;
  return /^\d+$/.test(s) ? Number(s) : undefined;
}

/** R$ 1.234,56; nulo → null. */
export const moeda = (v: number | null) =>
  v === null || v === undefined
    ? null
    : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const FUSO = "America/Sao_Paulo";
export const dataHora = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        timeZone: FUSO,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
/** Data sem hora ("2026-12-30") → "30/12/2026", sem mudar o dia por fuso. */
export const dataSimples = (d: string | null) => (d ? d.split("-").reverse().join("/") : null);
