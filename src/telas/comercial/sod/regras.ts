/**
 * Regras das telas de S.O.D. portadas do S1 (nova.tsx, solicitacoes.tsx,
 * solicitacao.$id.tsx, ItemForm.tsx), separadas da interface para teste.
 */
import { clientBrandKey } from "@/lib/s1/client-mapping";
import { isPapelEspecial } from "@/lib/s1/substratos";
import { MODELS, type Config } from "@/lib/s1/pricing";
import {
  SOD_STATUSES,
  newItemId,
  type PackagingRequest,
  type PedidoData,
  type RequestItem,
  type RequestStatus,
} from "@/lib/s1/requests";

// ---------------------------------------------------------------- cores ----
export type LadoImpressao = "frente" | "frente-verso" | "sem";
export const SEM_IMPRESSAO = "Sem impressão";

export function parseCores(value: string): { side: LadoImpressao; n1: number; n2: number } {
  if (!value || /sem\s*impress/i.test(value)) return { side: "sem", n1: 0, n2: 0 };
  const m = value.match(/(\d)\s*[xX]\s*(\d)/);
  const n1 = m ? Number(m[1]) : 4;
  const n2 = m ? Number(m[2]) : 0;
  return { side: n2 > 0 ? "frente-verso" : "frente", n1, n2 };
}

export function formatCores(side: LadoImpressao, n1: number, n2: number): string {
  if (side === "sem") return SEM_IMPRESSAO;
  if (side === "frente") return `${n1}x0`;
  return `${n1}x${n2}`;
}

// ---------------------------------------------------------------- itens ----
/** Embalagem em branco da Nova S.O.D. (S1 blankConfig). */
export function itemEmBranco(): RequestItem {
  return {
    itemId: newItemId(),
    modelId: "cartucho-simples",
    nomeProduto: "",
    length: 0,
    width: 0,
    height: 0,
    material: "",
    gramatura: "",
    cores: "4x0",
    quantity: "500",
    finishings: ["print-4x0"],
    observations: "",
    attachments: [],
  };
}

const HOT_IDS = ["hot-dourado", "hot-prata", "hot-outros"];

/**
 * Validação ao salvar a embalagem (S1 nova.tsx saveItem). Mesmas mensagens.
 * Correção: o S1 só pedia o detalhe do papel especial na Nova S.O.D.; aqui a
 * edição da S.O.D. aberta usa a mesma validação.
 */
export function validarItem(item: Config): string | null {
  if (!item.nomeProduto?.trim()) return "Informe o Nome do Produto.";
  if (isPapelEspecial(item.material) && !item.papelEspecialDetalhe?.trim()) {
    return "Especifique o tipo de papel especial (ex: Color Plus, Markato).";
  }
  const temHot = item.finishings.some(
    (id) => HOT_IDS.includes(id) || id.startsWith("novo:hotstamping:"),
  );
  if (temHot && !item.hotstampingCor?.trim()) return "Informe a cor do Hotstamping.";
  if (item.finishings.includes("cordao-outros") && !item.cordaoOutrosDetalhe?.trim()) {
    return "Descreva o tipo de cordão.";
  }
  return null;
}

/** Cópia da embalagem logo abaixo da original, com "(Cópia)" no nome. */
export function duplicarItem(original: RequestItem): RequestItem {
  const copia = JSON.parse(JSON.stringify(original)) as RequestItem;
  copia.itemId = newItemId();
  copia.nomeProduto = `${(original.nomeProduto || "").trim() || "Embalagem"} (Cópia)`;
  return copia;
}

export function duplicarNaLista(items: RequestItem[], itemId: string): RequestItem[] {
  const idx = items.findIndex((x) => x.itemId === itemId);
  if (idx < 0) return items;
  const copy = [...items];
  copy.splice(idx + 1, 0, duplicarItem(items[idx]!));
  return copy;
}

export function moverItem(items: RequestItem[], deId: string, paraId: string): RequestItem[] {
  if (deId === paraId) return items;
  const de = items.findIndex((x) => x.itemId === deId);
  const para = items.findIndex((x) => x.itemId === paraId);
  if (de < 0 || para < 0) return items;
  const copy = [...items];
  const [movido] = copy.splice(de, 1);
  copy.splice(para, 0, movido!);
  return copy;
}

/** Patch com só os campos alterados da embalagem (merge atômico no banco). */
export function patchDoItem(
  anterior: RequestItem | undefined,
  proximo: RequestItem,
): Record<string, unknown> {
  const n = proximo as unknown as Record<string, unknown>;
  if (!anterior) return n;
  const p = anterior as unknown as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(n)
      .filter((k) => k !== "responsavel" && JSON.stringify(n[k]) !== JSON.stringify(p[k]))
      .map((k) => [k, n[k] ?? null]),
  );
}

// ---------------------------------------------------------------- lista ----
export const STATUS_TRAVADOS: RequestStatus[] = ["Pedido Confirmado"];
export const TAMANHO_PAGINA = 10;

export function norm(v: string): string {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function nomesProdutos(r: PackagingRequest): string[] {
  return r.items.map(
    (it) => it.nomeProduto?.trim() || MODELS.find((m) => m.id === it.modelId)?.name || "Embalagem",
  );
}

/** Painel comercial: só S.O.D. (registros antigos sem origem contam como S.O.D.). */
export function somenteSod(lista: PackagingRequest[]): PackagingRequest[] {
  return lista.filter((r) => (r.origemRegistro ?? "SOD") === "SOD");
}

/** Busca por produto, cliente, CNPJ (4+ dígitos) ou código da S.O.D., e filtro de status. */
export function filtrarSolicitacoes(
  lista: PackagingRequest[],
  busca: string,
  status: string[],
): PackagingRequest[] {
  const q = busca.trim().toLowerCase();
  let out = status.length ? lista.filter((r) => status.includes(r.status)) : lista;
  if (!q) return out;
  const digitos = q.replace(/\D/g, "");
  out = out.filter((r) => {
    const c = r.client as unknown as Record<string, unknown>;
    const texto = [
      r.id,
      r.client.name,
      r.client.representante,
      c["razaoSocial"],
      c["nomeFantasia"],
      r.client.cnpj,
      ...nomesProdutos(r),
    ]
      .map((v) => norm(String(v ?? "")))
      .join(" | ");
    if (texto.includes(norm(q))) return true;
    return digitos.length >= 4 && (r.client.cnpj ?? "").replace(/\D/g, "").includes(digitos);
  });
  return out;
}

export type GrupoCliente = {
  key: string;
  name: string;
  cnpj: string;
  representante: string;
  items: PackagingRequest[];
  latest: string;
  orcamento: number;
  confirmadas: number;
};

/** "Agrupado por cliente": marca → CNPJ → id do cadastro; mais recentes primeiro. */
export function agruparPorCliente(lista: PackagingRequest[]): GrupoCliente[] {
  const map = new Map<string, GrupoCliente>();
  for (const r of lista) {
    const cnpj = (r.client.cnpj ?? "").replace(/\D/g, "");
    const marca = clientBrandKey(r.client);
    const key = marca
      ? `marca:${marca}`
      : cnpj
        ? `cnpj:${cnpj}`
        : r.client.clienteId
          ? `id:${r.client.clienteId}`
          : "sem-cliente";
    let g = map.get(key);
    if (!g) {
      g = {
        key,
        name: marca || "SEM CLIENTE",
        cnpj: r.client.cnpj ?? "",
        representante: r.client.representante ?? "",
        items: [],
        latest: r.createdAt,
        orcamento: 0,
        confirmadas: 0,
      };
      map.set(key, g);
    }
    g.items.push(r);
    if (r.createdAt > g.latest) {
      g.latest = r.createdAt;
      if (r.client.representante) g.representante = r.client.representante;
    }
    if (/or[çc]amento/i.test(r.status)) g.orcamento++;
    if (/confirmad/i.test(r.status)) g.confirmadas++;
  }
  const arr = [...map.values()];
  for (const g of arr) g.items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return arr.sort((a, b) => b.latest.localeCompare(a.latest));
}

export function chaveMes(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function rotuloMes(key: string): string {
  const [y, m] = key.split("-");
  const nome = new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("pt-BR", { month: "long" });
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}/${y}`;
}

/** Indicadores do painel (S1 MiniDashboard). */
export function indicadores(lista: PackagingRequest[], mes: string, status: string) {
  const escopo = lista.filter(
    (r) =>
      r.origemRegistro !== "F8_MANUAL" &&
      (mes === "all" || chaveMes(r.createdAt) === mes) &&
      (status === "all" || r.status === status),
  );
  const finalizados = escopo.filter(
    (r) => r.status === "Finalizado" || r.status === "Pedido Confirmado",
  ).length;
  const cancelados = escopo.filter((r) => r.status === "Cancelado").length;
  const semRetorno = escopo.filter((r) => r.status === "Sem Retorno").length;
  const total = escopo.length;
  const porDesigner = new Map<string, number>();
  for (const r of escopo) {
    const nomes = new Set(
      (r.items ?? []).map((i) => (i.designerResponsavel ?? "").trim()).filter((n) => n.length > 0),
    );
    if (nomes.size === 0)
      porDesigner.set("Não atribuído", (porDesigner.get("Não atribuído") ?? 0) + 1);
    else for (const n of nomes) porDesigner.set(n, (porDesigner.get(n) ?? 0) + 1);
  }
  const designers = [...porDesigner.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  return {
    finalizados,
    cancelados,
    semRetorno,
    total,
    designers,
    maxDesigner: designers[0]?.[1] ?? 0,
    taxa: total ? Math.round((finalizados / total) * 100) : 0,
  };
}

export const STATUS_FILTRO = SOD_STATUSES;

/** "Ver" ou "Editar" conforme o status (só "Aguardando Análise" é editável). */
export const editavel = (status: RequestStatus) => status === "Aguardando Análise";

// ------------------------------------------------------------ repetição ----
export const VIAS_FATURAMENTO = ["Direta", "Representante", "Transportadora", "Retirada"];
export const TIPOS_NOTA = ["Venda", "Remessa", "Amostra", "Bonificação"];

export function pedidoEmBranco(): PedidoData {
  return {
    numeroPedido: "",
    guiaOP: "",
    dataEntrada: "",
    previsaoEntrega: "",
    viaFaturamento: "",
    tipoNota: "",
    observacoes: "",
  };
}

/** Item mínimo de repetição: sem dados de engenharia. */
export function itemRepeticaoEmBranco(): RequestItem {
  return {
    ...itemEmBranco(),
    material: "",
    cores: "",
    quantity: "",
    finishings: [],
    codigoItem: "",
    quantidadeConfirmada: undefined,
    valorUnitario: undefined,
    ipiPercent: undefined,
  };
}

export function itensSemQuantidade(items: RequestItem[]): string[] {
  return items.flatMap((item, index) =>
    typeof item.quantidadeConfirmada !== "number" || item.quantidadeConfirmada <= 0
      ? [
          `Item #${index + 1} (${item.nomeProduto?.trim() || item.codigoItem?.trim() || "sem nome"})`,
        ]
      : [],
  );
}

/**
 * Validação do pedido de repetição (S1 repeticao.nova.tsx), na mesma ordem.
 * Correção: o S1 exigia o "Número do Pedido", mas o campo é bloqueado (gerado
 * pelo banco ao salvar) — a tela nunca salvava. A exigência saiu.
 */
export function validarRepeticao(clienteNome: string, items: RequestItem[]): string | null {
  if (!clienteNome.trim()) return "Informe o cliente.";
  if (!items.length) return "Adicione ao menos um item.";
  const faltando = itensSemQuantidade(items);
  if (faltando.length) return `Informe uma Quantidade maior que zero para: ${faltando.join(", ")}.`;
  for (const it of items) {
    if (!it.codigoItem?.trim())
      return "Código do Item é obrigatório em todos os itens de repetição.";
    if (!it.nomeProduto.trim()) return "Informe o Nome do Produto de cada item.";
  }
  return null;
}

/** IPI padrão do pedido: preenche só os itens ainda sem %IPI. */
export function aplicarIpiPadrao(items: RequestItem[], valor: number | undefined): RequestItem[] {
  if (valor === undefined || Number.isNaN(valor)) return items;
  return items.map((it) =>
    it.ipiPercent === undefined || it.ipiPercent === null ? { ...it, ipiPercent: valor } : it,
  );
}
