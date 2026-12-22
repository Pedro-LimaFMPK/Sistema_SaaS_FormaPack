// Do item da S.O.D. para a ficha do orçamento (D-035): o que a Pré-Impressão já
// definiu na ficha técnica (substrato, aproveitamento, faca) e o que o Comercial
// pediu (quantidades, cores, acabamentos) preenche o orçamento. Tudo pode ser
// alterado na tela.
import type { EngineeringComponent, RequestItem } from "@/lib/s1/requests";
import { getEngineeringComponents } from "@/lib/s1/requests";
import { hasHotstamping, hasRelevo } from "@/lib/s1/pricing";
import { parseQuantities } from "@/lib/s1/formatos";
import { novaFicha, type Ficha } from "./motor";
import type { SubstratoPapel } from "./precos";

/** "4 em 1/2 de 660x960mm" → 4 poses (folhas impressas por produto = 1/4). */
export function lerPoses(aproveitamento?: string): number {
  if (!aproveitamento) return 1;
  const comPalavra = aproveitamento.match(/(\d+)\s*(?:poses?|bocas?|em\b|p\b|un\b)/i);
  if (comPalavra) return Math.max(1, parseInt(comPalavra[1]!, 10));
  const semFracao = aproveitamento.replace(/\b1\s*\/\s*\d+\s*de\s*\d+\s*x\s*\d+\s*mm?/gi, "");
  const m = semFracao.match(/\d+/);
  return m ? Math.max(1, parseInt(m[0], 10)) : 1;
}

/**
 * Formato da folha inteira, pedaços por folha e formato da folha impressa.
 * "1/2 de 660x960mm" → folha 66×96 cm, 2 pedaços, impressa 48×66 cm.
 * Regras de divisão: 1/2 e 1/3 dividem o lado maior; 1/4 divide os dois por 2;
 * 1/8 divide o maior por 4 e o menor por 2.
 */
export function lerAproveitamento(aproveitamento?: string): {
  folhaCm: [number, number];
  pedacos: number;
  impressaCm: [number, number];
} | null {
  if (!aproveitamento) return null;
  const dim = aproveitamento.match(/(\d{2,4})\s*x\s*(\d{2,4})/i);
  if (!dim) return null;
  const W = parseInt(dim[1]!, 10);
  const H = parseInt(dim[2]!, 10);
  const fr = aproveitamento.match(/1\s*\/\s*(\d+)/);
  const N = fr ? Math.max(1, parseInt(fr[1]!, 10)) : 1;
  const maior = Math.max(W, H);
  const menor = Math.min(W, H);
  let a = maior;
  let b = menor;
  if (N === 2) a = maior / 2;
  else if (N === 3) a = maior / 3;
  else if (N === 4) [a, b] = [maior / 2, menor / 2];
  else if (N === 8) [a, b] = [maior / 4, menor / 2];
  else if (N > 1) {
    const k = Math.round(Math.log2(N));
    a = maior / Math.pow(2, Math.ceil(k / 2));
    b = menor / Math.pow(2, Math.floor(k / 2));
  }
  const cm = (mm: number) => Math.round(mm / 10);
  return {
    folhaCm: [cm(W), cm(H)],
    pedacos: N,
    impressaCm: [cm(Math.max(a, b)), cm(Math.min(a, b))],
  };
}

/** "4x0" → 4; "4x4" → 8 (frente e verso); "1 cor" → 1. */
export function lerCores(cores?: string): number {
  const nums = (cores ?? "").match(/\d+/g);
  return nums ? nums.slice(0, 2).reduce((s, x) => s + parseInt(x, 10), 0) : 0;
}

/** Quantidades da S.O.D.: "10.000 / 20.000" → [10000, 20000]. */
export const quantidadesDoItem = (item: RequestItem): number[] =>
  item.quantidadeConfirmada ? [item.quantidadeConfirmada] : parseQuantities(item.quantity ?? "");

// Sugestões de material pelos acabamentos da S.O.D. (códigos de orcamento_materiais).
const PLASTICO_POR_ACABAMENTO: Record<string, string> = {
  "lam-bopp-fosco": "02",
  "lam-bopp-brilho": "03",
  "lam-soft-touch": "06",
  "lam-pe-brilho": "12",
  "lam-pe-interna": "12",
  "lam-holografica": "10",
};
const VERNIZ_POR_ACABAMENTO: Record<string, string> = {
  "verniz-offset-brilho": "01",
  "verniz-offset-fosco": "01",
  "verniz-uv": "05",
  "verniz-uv-total": "05",
  "verniz-soft-touch": "08",
  "verniz-blister": "03",
};

/** Ficha inicial de um componente do item. */
export function fichaDoComponente(
  item: RequestItem,
  comp: EngineeringComponent | null,
  substratos: SubstratoPapel[],
): Ficha {
  const f = novaFicha();
  const ap = comp?.aproveitamento ?? item.aproveitamento;
  const lido = lerAproveitamento(ap);
  if (lido) {
    f.A11A = lido.folhaCm[0];
    f.A11B = lido.folhaCm[1];
    f.A07A = lido.pedacos;
    f.FC1 = lido.impressaCm[0];
    f.FC2 = lido.impressaCm[1];
  }
  f.A07 = lerPoses(ap);
  f.APROVEITAMENTO = ap ?? "";
  const sub = substratos.find((s) => s.id === comp?.substrateId);
  if (sub) {
    f.SUBSTRATO_ID = sub.id;
    f.PDS1 = sub.nome;
    if (sub.gramatura_g) f.A12 = sub.gramatura_g;
  } else if (comp?.substratoNome) f.PDS1 = comp.substratoNome;
  if (!f.A12) {
    const g = parseInt(String(item.gramatura ?? "").replace(/\D/g, ""), 10);
    if (g > 0) f.A12 = g;
  }
  f.A05 = lerCores(item.cores);
  const acab = item.finishings ?? [];
  const plastico = acab.map((a) => PLASTICO_POR_ACABAMENTO[a]).find(Boolean);
  const verniz = acab.map((a) => VERNIZ_POR_ACABAMENTO[a]).find(Boolean);
  f.PV = plastico && verniz ? 3 : plastico ? 1 : verniz ? 2 : 0;
  if (plastico) f.TIPO = plastico;
  if (verniz) f.TIPO1 = verniz;
  if (hasHotstamping(item)) {
    f.HS = 1;
    f.HT1 = 1;
    if (item.hotstampingCor) f.DESCH = item.hotstampingCor;
  }
  if (hasRelevo(item)) f.X38 = 1;
  if (acab.includes("gofragem")) f.GOFR = 1;
  // Cartucho: corte e vinco e colagem automática; faca já existente não é cobrada.
  if (
    comp?.codigoFaca ||
    comp?.faca_existente !== undefined ||
    item.modelId?.startsWith("cartucho")
  )
    f.X37 = 1;
  f.FACA_EXISTENTE = comp?.faca_existente ? 1 : 0;
  if (item.modelId?.startsWith("cartucho")) f.X40 = 3;
  return f;
}

export interface ComponenteOrcamento {
  id: string;
  nome: string;
  ficha: Ficha;
}

/** Componentes do orçamento a partir da ficha técnica (pelo menos um). */
export function componentesDoItem(
  item: RequestItem,
  substratos: SubstratoPapel[],
): ComponenteOrcamento[] {
  const comps = getEngineeringComponents(item.engineering);
  if (!comps.length)
    return [
      { id: "principal", nome: "Principal", ficha: fichaDoComponente(item, null, substratos) },
    ];
  return comps.map((c) => ({
    id: c.id,
    nome: c.nome || "Componente",
    ficha: fichaDoComponente(item, c, substratos),
  }));
}
