/**
 * Conteúdo do PDF do orçamento (D-035): textos e números, sem desenho.
 * O desenho fica em pdf.ts; aqui fica só o que dá para testar.
 */
import {
  ETAPAS_MAQUINA,
  n,
  ROTULOS,
  TINTAS,
  type Equipamento,
  type Ficha,
  type Markup,
  type Totais,
} from "./motor";
import type { MaterialLinha } from "./precos";

export interface Especificacao {
  rotulo: string;
  valor: string;
}

export const numero = (v: number, casas = 2) =>
  n(v).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
export const reais = (v: number, casas = 2) => `R$ ${numero(v, casas)}`;

const texto = (v: unknown) => String(v ?? "").trim();

function nomeMaterial(materiais: MaterialLinha[], tipo: string, codigo: unknown): string {
  const c = texto(codigo);
  return materiais.find((m) => m.tipo === tipo && m.codigo.trim() === c)?.nome ?? "";
}

/** Acabamentos do componente em linguagem do cliente. */
export function acabamentos(f: Ficha, materiais: MaterialLinha[]): string[] {
  const l: string[] = [];
  const pv = n(f.PV);
  if (pv === 1 || pv === 3) {
    const nome = nomeMaterial(materiais, "plastico", f.TIPO);
    l.push(nome ? `Laminação ${nome}` : "Laminação");
  }
  if (pv === 2 || pv === 3) {
    const nome = nomeMaterial(materiais, "verniz", f.TIPO1);
    l.push(nome ? `Verniz ${nome.replace(/^verniz\s+/i, "")}` : "Verniz");
  }
  if (n(f.HS) === 1) l.push(texto(f.DESCH) ? `Hot stamping ${texto(f.DESCH)}` : "Hot stamping");
  if (n(f.X38) === 1) l.push("Relevo");
  if (n(f.GOFR) === 1) l.push("Gofragem");
  if (n(f.X37) === 1)
    l.push(n(f.FACA_EXISTENTE) ? "Corte e vinco (faca já existente)" : "Corte e vinco");
  if (n(f.X40) === 2) l.push("Colagem manual");
  if (n(f.X40) === 3) l.push("Colagem automática");
  if (n(f.X41) === 1) l.push("Dobragem");
  if (n(f.X42) === 1) l.push("Empacotamento");
  return l;
}

/** O que o componente é: papel, impressão e acabamentos. */
export function especificacoes(f: Ficha, materiais: MaterialLinha[]): Especificacao[] {
  const linhas: Especificacao[] = [];
  // Não repete a gramatura quando o nome do papel já traz (ex.: "Triplex 300g").
  const nomePapel = texto(f.PDS1);
  const temGramatura = n(f.A12) && !new RegExp(`\\b${n(f.A12)}\\s*g`, "i").test(nomePapel);
  const papel = [nomePapel, temGramatura ? `${numero(n(f.A12), 0)} g/m²` : ""]
    .filter(Boolean)
    .join(", ");
  linhas.push({ rotulo: "Papel", valor: papel || "A definir" });
  const cores = n(f.A05);
  linhas.push({
    rotulo: "Impressão",
    valor: cores ? `Offset, ${cores} ${cores === 1 ? "cor" : "cores"}` : "Sem impressão",
  });
  const tintas = TINTAS.map((t) => texto(f[t[3]])).filter(Boolean);
  if (tintas.length) linhas.push({ rotulo: "Tintas", valor: [...new Set(tintas)].join(", ") });
  const ac = acabamentos(f, materiais);
  linhas.push({ rotulo: "Acabamentos", valor: ac.length ? ac.join(", ") : "Nenhum" });
  return linhas;
}

/** Dados de produção que só a equipe vê (folha, aproveitamento, máquinas). */
export function especificacoesInternas(
  f: Ficha,
  equipamentos: Equipamento[] = [],
): Especificacao[] {
  const l: Especificacao[] = [];
  if (n(f.A11A) && n(f.A11B))
    l.push({
      rotulo: "Folha",
      valor: `${numero(n(f.A11A), 1)} × ${numero(n(f.A11B), 1)} cm, ${numero(n(f.A07A) || 1, 0)} pedaço(s) por folha`,
    });
  if (n(f.A07)) l.push({ rotulo: "Unidades por folha impressa", valor: numero(n(f.A07), 0) });
  if (n(f.A08)) l.push({ rotulo: "Folhas impressas", valor: numero(n(f.A08), 0) });
  if (n(f.A09)) l.push({ rotulo: "Folhas inteiras de papel", valor: numero(n(f.A09), 0) });
  for (const e of ETAPAS_MAQUINA) {
    if (!e.ativa(f)) continue;
    const q = equipamentos.find((x) => x.id === texto(f[`MAQ_${e.sufixo}`]));
    if (!q) continue;
    const detalhe = e.informativa
      ? ""
      : ` (${numero(n(f[`VEL_${e.sufixo}`]), 0)} por hora, ${reais(n(f[`HORA_${e.sufixo}`]))}/h, acerto ${reais(n(f[`ACE_${e.sufixo}`]))})`;
    l.push({ rotulo: e.nome, valor: `${q.nome}${detalhe}` });
  }
  return l;
}

export interface PrecoCliente {
  quantidade: number;
  unitario: number;
  total: number;
  milheiro: number;
  negociado: boolean;
}

/** Preço que vai para o cliente: o negociado, quando houver; senão o calculado. */
export function precoCliente(t: Totais, negociado: number): PrecoCliente {
  if (n(negociado) > 0) {
    const total = Math.round(negociado * t.quantidade * 100) / 100;
    return {
      quantidade: t.quantidade,
      unitario: negociado,
      total,
      milheiro: Math.round(negociado * 1000 * 100) / 100,
      negociado: true,
    };
  }
  return { ...t, negociado: false };
}

/** Impostos que estão no preço (encargos do mark-up com %, menos a comissão). */
export function impostosInclusos(m: Markup): string[] {
  return (m.encargos ?? [])
    .filter((e) => n(e.pct) > 0 && !/comiss/i.test(e.nome))
    .map((e) => e.nome.trim())
    .filter(Boolean);
}

export function juntarNomes(nomes: string[]): string {
  if (nomes.length <= 1) return nomes.join("");
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** Prazo de pagamento do mark-up, por extenso curto: "30/60/90 dias". */
export function prazoPagamento(m: Markup): string {
  const p = (m.prazos_dias ?? []).map(n).filter((d) => d > 0);
  if (!p.length) return "À vista";
  return `${p.join("/")} dias`;
}

/** Custo de cada etapa somando os componentes; só o que tem valor. */
export function composicao(fichas: Ficha[]): [string, number][] {
  const soma = (k: string) => fichas.reduce((a, f) => a + n(f[k]), 0);
  const tintas = TINTAS.reduce((a, t) => a + soma(t[2]), 0);
  return Object.entries(ROTULOS)
    .map(([k, r]) => [r, k === "TINTAS" ? tintas : soma(k)] as [string, number])
    .filter(([, v]) => Math.abs(v) >= 0.005);
}

/** Lucro (%) que sobra no preço negociado, depois do custo, encargos e despesa financeira. */
export function lucroNoNegociado(
  custo: number,
  quantidade: number,
  totalPct: number,
  lucroPct: number,
  negociado: number,
): number | null {
  if (!negociado || !quantidade) return null;
  const venda = negociado * quantidade;
  const fixos = totalPct - lucroPct;
  return ((venda * (1 - fixos / 100) - custo) / venda) * 100;
}
