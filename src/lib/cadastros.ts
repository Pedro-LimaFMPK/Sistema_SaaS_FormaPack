import type { ReactNode } from "react";
import { MODO_PREVIA } from "@/lib/previa";
import { supabase } from "@/lib/supabase/client";

/** Uma linha de cadastro, como vem do banco (ou do CSV, no modo prévia). */
export type Linha = Record<string, unknown>;

export type ColunaCadastro = {
  chave: string;
  titulo: string;
  numero?: boolean;
  codigo?: boolean;
  valor: (l: Linha) => ReactNode;
  busca?: (l: Linha) => string | null | undefined;
};

export type DefinicaoCadastro = {
  tabela: string;
  ordem: string;
  /** Relação para mostrar um nome no lugar do id (ex.: fornecedor do insumo). */
  relacao?: {
    tabela: string;
    chaveLocal: string;
    chaveRemota: string;
    campo: string;
    alias: string;
  };
  colunas: ColunaCadastro[];
};

// ---------- Formatação (pt-BR) ----------
const txt = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

export function formatarDocumento(doc: unknown): string | null {
  const d = txt(doc);
  if (!d) return null;
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  return d;
}

function moeda(v: unknown): string | null {
  const t = txt(v);
  if (t === null) return null;
  const n = Number(t);
  return Number.isFinite(n)
    ? n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 })
    : null;
}

function inteiro(v: unknown, sufixo = ""): string | null {
  const t = txt(v);
  if (t === null) return null;
  const n = Number(t);
  return Number.isFinite(n) ? `${n.toLocaleString("pt-BR")}${sufixo}` : null;
}

/** Booleano do banco (true) ou do CSV ("True"). */
const verdadeiro = (v: unknown) => v === true || v === "True" || v === "true";

function ativo(v: unknown): string {
  return verdadeiro(v) ? "Ativo" : "Inativo";
}

const ROTULOS: Record<string, string> = {
  venda: "Venda",
  servico: "Serviço",
  venda_e_servico: "Venda e serviço",
  sem_nota: "Sem nota",
  a_vista: "À vista",
  faturado: "Faturado",
  a_vista_ou_faturado: "À vista ou faturado",
  a_prazo: "A prazo",
};
const rotulo = (v: unknown) => {
  const t = txt(v);
  return t ? (ROTULOS[t] ?? t) : null;
};

function col(
  chave: string,
  titulo: string,
  opcoes: Partial<Omit<ColunaCadastro, "chave" | "titulo">> = {},
): ColunaCadastro {
  return {
    chave,
    titulo,
    valor: (l) => txt(l[chave]),
    busca: (l) => txt(l[chave]),
    ...opcoes,
  };
}

// ---------- Definições ----------
export const CADASTROS: Record<string, DefinicaoCadastro> = {
  clientes: {
    tabela: "clientes",
    ordem: "codigo",
    colunas: [
      col("codigo", "Código", { codigo: true }),
      col("nome_fantasia", "Nome fantasia"),
      col("razao_social", "Razão social"),
      col("documento", "CNPJ/CPF", {
        codigo: true,
        valor: (l) => formatarDocumento(l["documento"]),
        busca: (l) => txt(l["documento"]),
      }),
      col("cidade", "Cidade/UF", {
        valor: (l) => [txt(l["cidade"]), txt(l["uf"])].filter(Boolean).join("/") || null,
      }),
      col("empresa", "Empresa"),
      col("vendedor", "Vendedor"),
    ],
  },
  fornecedores: {
    tabela: "fornecedores",
    ordem: "nome",
    colunas: [
      col("nome", "Nome"),
      col("tipo", "Tipo", { valor: (l) => rotulo(l["tipo"]) }),
      col("documento", "CNPJ/CPF", {
        codigo: true,
        valor: (l) => formatarDocumento(l["documento"]),
      }),
      col("grupo", "Grupo"),
      col("telefone_comercial", "Telefone"),
      col("ativo", "Situação", { valor: (l) => ativo(l["ativo"]) }),
    ],
  },
  insumos: {
    tabela: "insumos",
    ordem: "nome",
    relacao: {
      tabela: "fornecedores",
      chaveLocal: "fornecedor_id",
      chaveRemota: "id",
      campo: "nome",
      alias: "fornecedor",
    },
    colunas: [
      col("nome", "Insumo"),
      col("grupo", "Grupo"),
      col("fornecedor", "Fornecedor"),
      col("prazo_entrega_dias", "Prazo", {
        numero: true,
        valor: (l) =>
          inteiro(
            l["prazo_entrega_dias"],
            verdadeiro(l["prazo_dias_uteis"]) ? " dias úteis" : " dias",
          ),
      }),
      col("condicao_pagamento", "Pagamento", { valor: (l) => rotulo(l["condicao_pagamento"]) }),
    ],
  },
  substratos: {
    tabela: "substratos",
    ordem: "nome",
    colunas: [
      col("nome", "Substrato"),
      col("categoria", "Categoria"),
      col("gramatura_g", "Gramatura", {
        numero: true,
        valor: (l) => inteiro(l["gramatura_g"], " g"),
      }),
      col("valor_unitario", "Valor", { numero: true, valor: (l) => moeda(l["valor_unitario"]) }),
      col("unidade_cobranca", "Cobrança"),
      col("prazo_entrega_dias", "Prazo", {
        numero: true,
        valor: (l) => inteiro(l["prazo_entrega_dias"], " dias"),
      }),
    ],
  },
  acabamentos: {
    tabela: "acabamentos",
    ordem: "nome",
    colunas: [
      col("codigo", "Código", { codigo: true }),
      col("nome", "Acabamento"),
      col("grupo", "Grupo"),
      col("valor_unitario", "Valor", { numero: true, valor: (l) => moeda(l["valor_unitario"]) }),
      col("unidade_cobranca", "Cobrança"),
    ],
  },
  equipamentos: {
    tabela: "equipamentos",
    ordem: "nome",
    relacao: {
      tabela: "setores_produtivos",
      chaveLocal: "setor_slug",
      chaveRemota: "slug",
      campo: "nome",
      alias: "setor",
    },
    colunas: [
      col("nome", "Equipamento"),
      col("setor", "Setor"),
      col("fabricante", "Fabricante"),
      col("produtividade_hora", "Produtividade", {
        numero: true,
        valor: (l) => inteiro(l["produtividade_hora"], " /h"),
      }),
      col("custo_hora", "Custo/hora", {
        numero: true,
        valor: (l) => (Number(l["custo_hora"]) > 0 ? moeda(l["custo_hora"]) : "Não informado"),
      }),
    ],
  },
  "setores-produtivos": {
    tabela: "setores_produtivos",
    ordem: "ordem",
    colunas: [
      col("ordem", "Ordem", { numero: true }),
      col("nome", "Setor"),
      col("slug", "Identificador", { codigo: true }),
    ],
  },
  categorias: {
    tabela: "categorias_produto",
    ordem: "ordem",
    colunas: [
      col("ordem", "Ordem", { numero: true }),
      col("nome", "Categoria"),
      col("slug", "Identificador", { codigo: true }),
    ],
  },
};

// ---------- Leitura ----------
/** CSV (RFC 4180) dos seeds, usado só no modo prévia. */
function lerCsv(texto: string): Linha[] {
  const linhas: string[][] = [];
  let campo = "";
  let linha: string[] = [];
  let aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === ",") {
      linha.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      linha.push(campo);
      linhas.push(linha);
      linha = [];
      campo = "";
    } else campo += c;
  }
  if (campo || linha.length) {
    linha.push(campo);
    linhas.push(linha);
  }
  const [cab, ...resto] = linhas.filter((l) => l.some((v) => v !== ""));
  if (!cab) return [];
  return resto.map((l) => Object.fromEntries(cab.map((k, i) => [k, l[i] ?? ""])));
}

export async function lerTabelaPrevia(tabela: string): Promise<Linha[]> {
  const r = await fetch(`/__previa/seeds/${tabela}.csv`);
  if (!r.ok) throw new Error(`CSV ${tabela} não encontrado`);
  return lerCsv(await r.text());
}

export async function carregarCadastro(def: DefinicaoCadastro): Promise<Linha[]> {
  if (MODO_PREVIA) {
    const linhas = await lerTabelaPrevia(def.tabela);
    if (def.relacao) {
      const rel = def.relacao;
      const outras = await lerTabelaPrevia(rel.tabela);
      const mapa = new Map(outras.map((o) => [String(o[rel.chaveRemota]), o[rel.campo]]));
      linhas.forEach((l) => (l[rel.alias] = mapa.get(String(l[rel.chaveLocal])) ?? null));
    }
    const ord = def.ordem;
    return linhas.sort((a, b) =>
      String(a[ord]).localeCompare(String(b[ord]), "pt-BR", { numeric: true }),
    );
  }

  const rel = def.relacao;
  const select = rel ? `*, ${rel.alias}:${rel.tabela}(${rel.campo})` : "*";
  const { data, error } = await supabase().from(def.tabela).select(select).order(def.ordem);
  if (error) throw error;
  const linhas = (data ?? []) as unknown as Linha[];
  if (rel) {
    linhas.forEach((l) => {
      const v = l[rel.alias] as Record<string, unknown> | null;
      l[rel.alias] = v ? v[rel.campo] : null;
    });
  }
  return linhas;
}
