// =============================================================================
// Motor de cálculo do orçamento da gráfica (D-035)
//
// Porte do sistema de orçamentos da gráfica (CUSTO.EXE em FoxPro → versão web de
// dez/2026), com o mesmo resultado. Diferenças em relação ao original:
// * preços e parâmetros vêm do banco (Cadastros › Orçamentos), nada fixo no código;
// * cada etapa (impressão, corte e vinco, relevo, hot stamping) roda numa máquina do
//   cadastro `equipamentos`, com velocidade (faixas em `orcamento_faixas`), custo-hora,
//   acerto e ferramenta (chapa, faca, clichê) editáveis no próprio orçamento (D-036);
// * mark-up com uma lista de encargos (ICMS, IBS, CBS, comissão…), não 4 linhas fixas;
// * o orçamento pode ter mais de um componente: os custos somam e o mark-up é
//   aplicado uma vez no total. O carreto entra só uma vez (no 1º componente).
//
// Os campos da ficha usam os nomes do arquivo FICHAORC.DBF (A04, A13…) para manter a
// rastreabilidade com o sistema antigo. O significado de cada um está em ROTULOS e em
// docs/14-orcamento-grafica.md.
// Arredondamento como o FoxPro grava: valores em R$ com 2 casas, unitário com 4.
// =============================================================================

/** Ficha de um componente: campos de entrada e de resultado, com os nomes antigos. */
export type Ficha = Record<string, number | string | null | undefined>;

export type Maquina = "kba" | "bicolor";
export type Etapa = "impressao" | "hot" | "corte_vinco" | "relevo";
export type TipoMaterial = "tinta" | "verniz" | "plastico" | "embalagem";

export interface MaterialPreco {
  nome: string;
  unidade?: string;
  /** Tinta R$/kg; verniz e plástico R$/m²; embalagem R$/unidade. */
  preco: number;
  /** Verniz: preço mínimo por folha. */
  preco_minimo?: number;
}

export interface Faixa {
  equipamento_id: string;
  etapa: Etapa;
  /** Vale até este nº de folhas impressas; null = acima da última faixa. */
  ate_folhas: number | null;
  folhas_hora: number;
}

/** Máquina do cadastro `equipamentos`, no que o orçamento usa. */
export interface Equipamento {
  id: string;
  nome: string;
  setor_slug: string;
  produtividade_hora: number | null;
  /** Custo da hora da máquina (sem operador). */
  custo_hora: number;
  cores_por_passada: number | null;
  comp_min_mm: number | null;
  comp_max_mm: number | null;
  larg_min_mm: number | null;
  larg_max_mm: number | null;
  ativo: boolean;
}

/** Códigos de `orcamento_parametros`. */
export type CodigoParametro =
  | "KBA_ACERTO"
  | "KBA_CHAPA"
  | "BIC_ACERTO"
  | "BIC_CHAPA"
  | "BIC_VIDA_CHAPA"
  | "TINTA_RENDIMENTO"
  | "CONTATO"
  | "CV_ACERTO"
  | "REL_ACERTO"
  | "HOT_ACERTO"
  | "HOT_MP_NACIONAL"
  | "HOT_MP_IMPORTADA"
  | "HOT_DIVISOR"
  | "GOFRAGEM"
  | "GUILHOTINA"
  | "COLAGEM_MANUAL"
  | "COLAGEM_AUTOMATICA"
  | "DOBRAGEM"
  | "CARRETO";

/** De onde o motor tira os preços. Montado a partir do banco (ver precos.ts). */
export interface ContextoPrecos {
  parametro(codigo: CodigoParametro): number;
  material(tipo: TipoMaterial, codigo: string): MaterialPreco | undefined;
  /** Preço do kg do papel da ficha (substrato do SaaS). */
  papelKg(ficha: Ficha): number;
  faixas: Faixa[];
  equipamento(id: string): Equipamento | undefined;
  equipamentos: Equipamento[];
  /** Máquina sugerida para a etapa (Cadastros › Orçamentos › Máquinas). */
  maquinaPadrao(etapa: EtapaMaquina): string | undefined;
}

// ---------- utilidades ----------
/** Arredondamento "meio para longe do zero", igual ao REPLACE do FoxPro. */
export function rnd(v: number, d: number): number {
  if (!Number.isFinite(v)) return 0;
  const f = Math.pow(10, d);
  const s = v < 0 ? -1 : 1;
  return (s * Math.round(Math.abs(v) * f + 1e-9)) / f;
}
export const n = (v: unknown): number => {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const x = parseFloat(String(v ?? ""));
  return Number.isFinite(x) ? x : 0;
};
const s = (v: unknown) => (v == null ? "" : String(v)).trim();
const div = (a: number, b: number) => (b ? a / b : 0);
/** INT() do FoxPro, tolerando o erro de ponto flutuante (3449,9999999 → 3450). */
const int = (v: number) => Math.floor(v + 1e-9);

/** Tintas: [código, %, valor, descrição]. Até 8 tintas por componente. */
export const TINTAS = [
  ["A21", "A21A", "A22", "TDS1"],
  ["A23", "A23A", "A24", "TDS2"],
  ["A25", "A25A", "A26", "TDS3"],
  ["A27", "A27A", "A28", "TDS4"],
  ["A29", "A29A", "A30", "TDS5"],
  ["A31", "A31A", "A32", "TDS6"],
  ["A31B", "A31C", "A32A", "TDS7"],
  ["A31D", "A31E", "A32B", "TDS8"],
] as const;

/** Itens que compõem o custo do componente (A49). */
export const ITENS_CUSTO = [
  "A13",
  "A14",
  "A15",
  "A16",
  "A17",
  "A18",
  "A19",
  "A20",
  "A22",
  "A24",
  "A26",
  "A28",
  "A30",
  "A32",
  "A32A",
  "A32B",
  "A33",
  "A34",
  "A35",
  "A36",
  "A37A",
  "A38A",
  "A39",
  "A40A",
  "A41A",
  "A42A",
  "A43",
  "A44",
  "A46A",
  "A47",
  "GOFR1",
] as const;

/** Rótulos dos itens de custo, para a composição do custo e a impressão. */
export const ROTULOS: Record<string, string> = {
  A13: "Papel",
  A14: "Acerto de máquina",
  A15: "Composição",
  A16: "Fotolito",
  A17: "Contato",
  A18: "Montagem",
  A19: "Copiagem (chapas)",
  A20: "Impressão",
  TINTAS: "Tintas",
  A33: "Plástico",
  A34: "Verniz",
  A35: "Corte guilhotina",
  A36: "Chapa de corte e vinco (faca)",
  A37A: "Corte e vinco",
  A38A: "Relevo",
  A39: "Clichê",
  A40A: "Colagem",
  A41A: "Dobragem",
  A42A: "Empacotamento",
  A43: "Carreto",
  A44: "Clichê do hot stamping",
  A46A: "Hot stamping (fita)",
  A47: "Hot stamping (mão de obra)",
  GOFR1: "Gofragem",
};

export const maquinaDe = (f: Ficha): Maquina => (n(f.MB) === 2 ? "bicolor" : "kba");

/**
 * Folhas por hora de uma máquina numa etapa: pela faixa de folhas impressas, ou a
 * produtividade do cadastro quando a máquina não tem faixas.
 */
export function velocidade(
  ctx: ContextoPrecos,
  equipamentoId: string,
  etapa: Etapa,
  folhas: number,
): number {
  const lista = ctx.faixas
    .filter((f) => f.equipamento_id === equipamentoId && f.etapa === etapa)
    .sort((a, b) => (a.ate_folhas ?? Infinity) - (b.ate_folhas ?? Infinity));
  if (!lista.length) return n(ctx.equipamento(equipamentoId)?.produtividade_hora);
  const f = lista.find((x) => x.ate_folhas == null || folhas <= x.ate_folhas);
  return f ? f.folhas_hora : n(lista[lista.length - 1]!.folhas_hora);
}

export type EtapaMaquina = Etapa | "colagem";

export interface EtapaDeMaquina {
  etapa: EtapaMaquina;
  /** Sufixo dos campos da ficha: MAQ_IMP, VEL_IMP, HORA_IMP, ACE_IMP. */
  sufixo: string;
  nome: string;
  /** Setores de `equipamentos` que fazem a etapa. */
  setores: string[];
  /** A etapa está no componente? */
  ativa(f: Ficha): boolean;
  /** Ferramenta da etapa: campo da ficha (R$) e rótulo. */
  ferramenta?: { campo: string; rotulo: string };
  /** Só informa a máquina; o preço continua por unidade (colagem). */
  informativa?: boolean;
}

/** Etapas que rodam numa máquina escolhida no orçamento. */
export const ETAPAS_MAQUINA: EtapaDeMaquina[] = [
  {
    etapa: "impressao",
    sufixo: "IMP",
    nome: "Impressão",
    setores: ["impressao-offset"],
    ativa: (f) => n(f.A05) > 0,
    ferramenta: { campo: "CHAPA_IMP", rotulo: "Chapa (R$ cada)" },
  },
  {
    etapa: "corte_vinco",
    sufixo: "CV",
    nome: "Corte e vinco",
    setores: ["corte-vinco"],
    ativa: (f) => n(f.X37) === 1,
    ferramenta: { campo: "A36", rotulo: "Faca (R$)" },
  },
  {
    etapa: "relevo",
    sufixo: "REL",
    nome: "Relevo",
    setores: ["corte-vinco", "hotstamping"],
    ativa: (f) => n(f.X38) === 1,
    ferramenta: { campo: "A39", rotulo: "Clichê (R$)" },
  },
  {
    etapa: "hot",
    sufixo: "HOT",
    nome: "Hot stamping",
    setores: ["hotstamping"],
    ativa: (f) => n(f.HS) === 1,
    ferramenta: { campo: "A44", rotulo: "Clichê (R$)" },
  },
  {
    etapa: "colagem",
    sufixo: "COL",
    nome: "Colagem",
    setores: ["colagem-automatica"],
    ativa: (f) => n(f.X40) === 3,
    informativa: true,
  },
];

/** Máquinas que fazem a etapa (ativas, ou a já escolhida). */
export function maquinasDaEtapa(
  ctx: ContextoPrecos,
  e: EtapaDeMaquina,
  atual?: unknown,
): Equipamento[] {
  return ctx.equipamentos.filter(
    (q) => e.setores.includes(q.setor_slug) && (q.ativo || q.id === s(atual)),
  );
}

/**
 * A folha impressa (FC1 × FC2, em cm) cabe na máquina? Confere nos dois sentidos
 * com as medidas mínima e máxima do cadastro (mm). Sem medida, cabe.
 */
export function cabeNaMaquina(f: Ficha, q: Equipamento): boolean {
  const a = n(f.FC1) * 10;
  const b = n(f.FC2) * 10;
  if (!a || !b) return true;
  const ok = (c: number, l: number) =>
    (q.comp_max_mm == null || c <= q.comp_max_mm) &&
    (q.comp_min_mm == null || c >= q.comp_min_mm) &&
    (q.larg_max_mm == null || l <= q.larg_max_mm) &&
    (q.larg_min_mm == null || l >= q.larg_min_mm);
  return ok(a, b) || ok(b, a);
}

/** Campo editado à mão no orçamento: o cadastro não sobrescreve. */
export const manual = (o: Ficha, campo: string) => n(o[`${campo}_M`]) === 1;

/** Nº de passadas: cores ÷ cores por passada, arredondado para cima. */
export function passadasNaMaquina(cores: number, porPassada: number): number {
  if (!porPassada) return 0;
  const x = n(cores) / porPassada;
  return x - int(x) > 1e-9 ? int(x) + 1 : int(x);
}

// Quantidade com quebra, sem lâmina (colagem, dobragem, guilhotina, empacotamento).
const r4SemLamina = (o: Ficha) => n(o.A04) * (n(o.A06) / 100 + 1);

// Corte vinco, relevo e empacotamento seguem o indicador S/N gravado (A37, A38, A42);
// ao mudar a opção 1/2 na tela ele é atualizado.
function flag(o: Ficha, campoSN: string, campoOpcao: string, sujo: Set<string>) {
  if (sujo.has(campoOpcao) || !s(o[campoSN])) o[campoSN] = n(o[campoOpcao]) === 1 ? "S" : "N";
  return o[campoSN] === "S";
}

interface Bloco {
  id: string;
  deps: string[];
  out: string[];
  run(o: Ficha, ctx: ContextoPrecos, sujo: Set<string>): void;
}

const P = (ctx: ContextoPrecos, c: CodigoParametro) => n(ctx.parametro(c));
const mat = (ctx: ContextoPrecos, tipo: TipoMaterial, cod: unknown) => {
  const c = s(cod);
  return c ? ctx.material(tipo, c) : undefined;
};

/*
 * Blocos de cálculo. Cada um diz de que campos depende e quais produz: ao editar
 * um campo, só os blocos afetados recalculam (como na tela original). Sem lista
 * de alterados, recalcula tudo com os preços atuais (botão "Ajuste").
 */
export const BLOCOS: Bloco[] = [
  {
    id: "quantidades",
    deps: ["A04", "LAMI", "A06", "A07", "A07A"],
    out: ["A08", "A09"],
    run(o) {
      const R4 = n(o.A04) * n(o.LAMI) * (n(o.A06) / 100 + 1);
      const D8 = n(o.A07) * n(o.A07A);
      o.A08 = n(o.A07) ? rnd(R4 / n(o.A07), 0) : 0; // folhas impressas
      o.A09 = D8 ? int(R4 / D8) + 1 : 0; // folhas inteiras
    },
  },
  {
    id: "maquinas",
    deps: [
      "A05",
      "LAMI",
      "MB",
      "X37",
      "X38",
      "HS",
      "X40",
      "A08",
      ...ETAPAS_MAQUINA.map((e) => `MAQ_${e.sufixo}`),
    ],
    out: [
      "MB",
      "CHAPA_IMP",
      ...ETAPAS_MAQUINA.flatMap((e) => [`VEL_${e.sufixo}`, `HORA_${e.sufixo}`, `ACE_${e.sufixo}`]),
    ],
    run(o, ctx, sujo) {
      const todos = sujo.has("*");
      for (const e of ETAPAS_MAQUINA) {
        const cMaq = `MAQ_${e.sufixo}`;
        let trocou = todos || sujo.has(cMaq) || (e.etapa === "impressao" && sujo.has("MB"));
        if (!ctx.equipamento(s(o[cMaq])) || (e.etapa === "impressao" && sujo.has("MB"))) {
          // Sem máquina (componente novo ou máquina apagada): a sugerida da etapa.
          // Na impressão, respeita a escolha antiga KBA/bicolor (MB).
          const lista = maquinasDaEtapa(ctx, e);
          const bic = n(o.MB) === 2;
          const porTipo =
            e.etapa === "impressao"
              ? lista.find(
                  (q) => (n(q.cores_por_passada) > 0 && n(q.cores_por_passada) <= 2) === bic,
                )
              : undefined;
          const padrao = ctx.maquinaPadrao(e.etapa);
          const escolhida =
            e.etapa === "impressao" && porTipo && (bic || !padrao) ? porTipo.id : padrao;
          o[cMaq] = escolhida && ctx.equipamento(escolhida) ? escolhida : (lista[0]?.id ?? "");
          trocou = true;
        }
        const q = ctx.equipamento(s(o[cMaq]));
        if (e.etapa === "impressao" && q && n(q.cores_por_passada))
          o.MB = n(q.cores_por_passada) <= 2 ? 2 : 1;
        if (e.informativa || !q) continue;
        const por = (campo: string, valor: number, gatilho = false) => {
          if (manual(o, campo)) return;
          if (trocou || gatilho || o[campo] == null || o[campo] === "") o[campo] = valor;
        };
        por(`VEL_${e.sufixo}`, velocidade(ctx, q.id, e.etapa as Etapa, n(o.A08)), sujo.has("A08"));
        por(`HORA_${e.sufixo}`, n(q.custo_hora));
        const bic = n(o.MB) === 2;
        const acerto: Record<Etapa, CodigoParametro> = {
          impressao: bic ? "BIC_ACERTO" : "KBA_ACERTO",
          corte_vinco: "CV_ACERTO",
          relevo: "REL_ACERTO",
          hot: "HOT_ACERTO",
        };
        por(`ACE_${e.sufixo}`, P(ctx, acerto[e.etapa as Etapa]));
        if (e.etapa === "impressao") por("CHAPA_IMP", P(ctx, bic ? "BIC_CHAPA" : "KBA_CHAPA"));
      }
    },
  },
  {
    id: "papel",
    deps: ["A10", "SUBSTRATO_ID", "A11A", "A11B", "A12", "A09"],
    out: ["A13"],
    run(o, ctx) {
      const kg = (n(o.A11A) / 100) * (n(o.A11B) / 100) * (n(o.A12) / 1000) * n(o.A09);
      o.A13 = rnd(n(ctx.papelKg(o)) * kg, 2);
    },
  },
  {
    id: "contato",
    deps: ["A17A", "A17B", "A17C", "A04", "A06"],
    out: ["A17", "A35"],
    run(o, ctx) {
      o.A17 = rnd(n(o.A17B) * n(o.A17C) * n(o.A17A) * P(ctx, "CONTATO"), 2);
      o.A35 = rnd(r4SemLamina(o) * P(ctx, "GUILHOTINA"), 2); // corte guilhotina
    },
  },
  {
    id: "impressao",
    deps: ["MB", "A05", "LAMI", "A08", "MAQ_IMP", "VEL_IMP", "HORA_IMP", "ACE_IMP", "CHAPA_IMP"],
    out: ["A19", "A20"],
    run(o, ctx) {
      const q = ctx.equipamento(s(o.MAQ_IMP));
      const bic = maquinaDe(o) === "bicolor";
      const cores = n(o.A05) * n(o.LAMI);
      // Chapas: uma por cor; na bicolor, um jogo novo a cada "vida da chapa" folhas.
      const vida = bic ? P(ctx, "BIC_VIDA_CHAPA") : 0;
      const jogos = vida ? passadasNaMaquina(n(o.A08), vida) : 1;
      o.A19 = rnd(cores * n(o.CHAPA_IMP) * jogos, 2);
      const passadas = passadasNaMaquina(cores, n(q?.cores_por_passada) || (bic ? 2 : 4));
      o.A20 = rnd(
        n(o.HORA_IMP) * div(n(o.A08), n(o.VEL_IMP)) * passadas + n(o.ACE_IMP) * passadas,
        2,
      );
    },
  },
  {
    id: "tintas",
    deps: ["A11A", "A11B", "A09", ...TINTAS.flatMap((t) => [t[0], t[1]])],
    out: TINTAS.map((t) => t[2]),
    run(o, ctx) {
      const area = ((n(o.A11A) * n(o.A11B)) / 10000) * n(o.A09);
      const R = div(area, P(ctx, "TINTA_RENDIMENTO"));
      for (const [cod, pct, val] of TINTAS) {
        const t = mat(ctx, "tinta", o[cod]);
        o[val] = s(o[cod]) ? rnd(R * (n(o[pct]) / 100) * (t ? n(t.preco) : 0), 2) : 0;
      }
    },
  },
  {
    id: "plastico",
    deps: ["PV", "TIPO", "FC1", "FC2", "A08"],
    out: ["A33", "APV"],
    run(o, ctx) {
      const pv = n(o.PV);
      o.APV = pv === 1 ? "P" : pv === 2 ? "V" : pv === 3 ? "*" : " ";
      if (pv === 1 || pv === 3) {
        const p = mat(ctx, "plastico", o.TIPO);
        const m2 = (n(o.FC1) * n(o.FC2)) / 10000;
        o.A33 = rnd(m2 * n(o.A08) * (p ? n(p.preco) : 0), 2);
      } else o.A33 = 0;
    },
  },
  {
    id: "verniz",
    deps: ["PV", "TIPO1", "A11A", "A11B", "A07A", "A08"],
    out: ["A34"],
    run(o, ctx) {
      const pv = n(o.PV);
      if (pv === 2 || pv === 3) {
        const v = mat(ctx, "verniz", o.TIPO1);
        const pm2 = v ? n(v.preco) : 0;
        const pmin = v ? n(v.preco_minimo) : 0;
        // por folha impressa: área da folha impressa × R$/m², com mínimo por folha
        let porFolha = div((n(o.A11A) * n(o.A11B)) / 10000, n(o.A07A)) * pm2;
        if (!(porFolha > pmin)) porFolha = pmin;
        o.A34 = rnd(porFolha * n(o.A08), 2);
      } else o.A34 = 0;
    },
  },
  {
    id: "colagem",
    deps: ["X40", "A04", "A06"],
    out: ["A40A"],
    run(o, ctx) {
      const x = n(o.X40);
      if (x === 2) o.A40A = rnd(r4SemLamina(o) * P(ctx, "COLAGEM_MANUAL"), 2);
      else if (x === 3) o.A40A = rnd(r4SemLamina(o) * P(ctx, "COLAGEM_AUTOMATICA"), 2);
      else o.A40A = 0;
    },
  },
  {
    id: "corteVinco",
    deps: ["X37", "A08", "MAQ_CV", "VEL_CV", "HORA_CV", "ACE_CV"],
    out: ["A37A", "A37"],
    run(o, _ctx, sujo) {
      if (flag(o, "A37", "X37", sujo)) {
        o.A37A = rnd(n(o.HORA_CV) * div(n(o.A08), n(o.VEL_CV)) + n(o.ACE_CV), 2);
      } else o.A37A = 0;
    },
  },
  {
    id: "relevo",
    deps: ["X38", "A08", "MAQ_REL", "VEL_REL", "HORA_REL", "ACE_REL"],
    out: ["A38A", "A38"],
    run(o, _ctx, sujo) {
      if (flag(o, "A38", "X38", sujo)) {
        o.A38A = rnd(n(o.HORA_REL) * div(n(o.A08), n(o.VEL_REL)) + n(o.ACE_REL), 2);
      } else o.A38A = 0;
    },
  },
  {
    id: "cliche",
    deps: ["A39"],
    out: ["X39"],
    run(o) {
      o.X39 = n(o.A39) !== 0 ? 1 : 2;
    },
  },
  {
    id: "carreto",
    deps: ["A36", "SEM_CARRETO"],
    out: ["A43"],
    run(o, ctx) {
      o.A43 = n(o.SEM_CARRETO) === 1 ? 0 : rnd(P(ctx, "CARRETO"), 2);
    },
  },
  {
    id: "dobragem",
    deps: ["X41", "A04", "A06"],
    out: ["A41A", "A41"],
    run(o, ctx) {
      if (n(o.X41) === 1) {
        o.A41A = rnd(r4SemLamina(o) * P(ctx, "DOBRAGEM"), 2);
        o.A41 = "S";
      } else {
        o.A41A = 0;
        o.A41 = "N";
      }
    },
  },
  {
    id: "gofragem",
    deps: ["GOFR", "A08"],
    out: ["GOFR1"],
    run(o, ctx) {
      o.GOFR1 = n(o.GOFR) === 1 ? rnd((n(o.A08) * P(ctx, "GOFRAGEM")) / 1000, 2) : 0;
    },
  },
  {
    id: "empacotar",
    deps: ["X42", "CODP", "A04", "A06"],
    out: ["A42A", "A42", "PDS2"],
    run(o, ctx, sujo) {
      if (flag(o, "A42", "X42", sujo)) {
        const m = mat(ctx, "embalagem", o.CODP);
        if (m) o.PDS2 = m.nome;
        o.A42A = m ? rnd(r4SemLamina(o) * n(m.preco), 2) : 0;
      } else {
        o.A42A = 0;
        if (sujo.has("X42")) {
          o.CODP = "";
          o.PDS2 = "";
        }
      }
    },
  },
  {
    id: "hotStamping",
    deps: [
      "HS",
      "HT1",
      "H1A",
      "H1B",
      "H2A",
      "H2B",
      "H3A",
      "H3B",
      "H4A",
      "H4B",
      "VEZ",
      "A04",
      "A08",
      "MAQ_HOT",
      "VEL_HOT",
      "HORA_HOT",
      "ACE_HOT",
    ],
    out: ["A46", "A46A", "A47", "A44"],
    run(o, ctx) {
      if (n(o.HS) !== 1) {
        o.A46A = 0;
        o.A47 = 0;
        o.A44 = 0;
        o.A46 = "";
        o.HT1 = 0;
        return;
      }
      o.A46 = n(o.HT1) === 1 ? "NACIONAL" : "IMPORTADO";
      if (!n(o.H1A)) {
        o.A46A = 0;
        o.A47 = 0;
        return;
      }
      const area =
        n(o.H1A) * n(o.H1B) + n(o.H2A) * n(o.H2B) + n(o.H3A) * n(o.H3B) + n(o.H4A) * n(o.H4B);
      const fita = div(n(o.A04), div(P(ctx, "HOT_DIVISOR"), area));
      o.A46A = rnd(fita * P(ctx, n(o.HT1) === 1 ? "HOT_MP_NACIONAL" : "HOT_MP_IMPORTADA"), 2);
      const horas = div(n(o.A08), n(o.VEL_HOT)) * (n(o.VEZ) || 1);
      o.A47 = rnd(horas * n(o.HORA_HOT) + n(o.ACE_HOT), 2);
    },
  },
];

/** Custo do componente (A49): soma dos itens. */
export function custoDaFicha(o: Ficha): number {
  return rnd(
    ITENS_CUSTO.reduce((acc, k) => acc + n(o[k]), 0),
    2,
  );
}

/**
 * Recalcula um componente.
 * @param alterados campos editados; null = recalcula tudo (Ajuste).
 */
export function recalcularFicha(o: Ficha, ctx: ContextoPrecos, alterados: string[] | null): Ficha {
  const sujo = new Set(alterados ?? ["*"]);
  for (const b of BLOCOS) {
    if (alterados === null || b.deps.some((d) => sujo.has(d))) {
      b.run(o, ctx, sujo);
      b.out.forEach((f) => sujo.add(f));
    }
  }
  o.A49 = custoDaFicha(o);
  return o;
}

// ---------- mark-up ("fator sobre o preço de venda") ----------
export interface Encargo {
  nome: string;
  pct: number;
}
export interface Markup {
  encargos: Encargo[];
  lucro_pct: number;
  /** Despesa financeira a cada 30 dias de prazo (%). */
  desp_fin_30dd_pct: number;
  /** Prazos de pagamento em dias (ex.: [30, 60, 90]). */
  prazos_dias: number[];
}
export interface MarkupCalculado {
  desp_fin_pct: number;
  total_pct: number;
  fator: number;
}

/** Fator = 100 ÷ (100 − encargos − despesa financeira − lucro). */
export function calcularMarkup(m: Markup): MarkupCalculado {
  const prazos = (m.prazos_dias ?? []).map(n).filter((d) => d !== 0);
  const desp = prazos.length
    ? (prazos.reduce((a, b) => a + b, 0) / prazos.length) * (n(m.desp_fin_30dd_pct) / 30)
    : 0;
  const desp_fin_pct = rnd(desp, 2);
  const total_pct = rnd(
    (m.encargos ?? []).reduce((a, e) => a + n(e.pct), 0) + desp_fin_pct + n(m.lucro_pct),
    2,
  );
  const resto = 100 - total_pct;
  return { desp_fin_pct, total_pct, fator: resto > 0 ? rnd(100 / resto, 2) : 0 };
}

// ---------- orçamento (um ou mais componentes) ----------
export interface Totais {
  quantidade: number;
  custo: number;
  fator: number;
  total: number;
  unitario: number;
  milheiro: number;
}

/** Custo = soma dos componentes; venda = custo × fator; unitário = venda ÷ quantidade. */
export function totais(fichas: Ficha[], fator: number, quantidade: number): Totais {
  const custo = rnd(
    fichas.reduce((a, f) => a + n(f.A49), 0),
    2,
  );
  const total = rnd(custo * n(fator), 2);
  const unitario = rnd(div(total, quantidade), 4);
  return {
    quantidade,
    custo,
    fator: rnd(n(fator), 2),
    total,
    unitario,
    milheiro: rnd(unitario * 1000, 2),
  };
}

/** Aplica a quantidade do orçamento a todos os componentes; carreto só no primeiro. */
export function recalcularOrcamento(
  fichas: Ficha[],
  ctx: ContextoPrecos,
  quantidade: number,
  alterados: (string[] | null)[] | null = null,
): Ficha[] {
  return fichas.map((f, i) => {
    const mudouQtd = n(f.A04) !== quantidade;
    f.A04 = quantidade;
    f.SEM_CARRETO = i === 0 ? 0 : 1;
    const alt = alterados ? (alterados[i] ?? []) : null;
    return recalcularFicha(
      f,
      ctx,
      alt === null ? null : mudouQtd ? [...alt, "A04", "SEM_CARRETO"] : [...alt, "SEM_CARRETO"],
    );
  });
}

/** Mesmo produto em outra quantidade (tabela "várias quantidades"). */
export function simularQuantidade(
  fichas: Ficha[],
  ctx: ContextoPrecos,
  quantidade: number,
  fator: number,
): Totais {
  const copia = fichas.map((f) => ({ ...f }));
  recalcularOrcamento(copia, ctx, quantidade, null);
  return totais(copia, fator, quantidade);
}

/** Valores iniciais de um componente novo (como o botão "Novo" do original). */
export function novaFicha(): Ficha {
  return {
    LAMI: 1,
    MB: 1,
    PV: 2,
    HS: 2,
    X40: 1,
    X38: 2,
    X42: 2,
    X37: 2,
    X39: 2,
    X41: 2,
    GOFR: 2,
    A06: 0,
    A07A: 1,
  };
}

/** Avisos de componente incompleto: itens que saem com custo zero sem querer. */
export function avisos(o: Ficha, ctx: ContextoPrecos, nome = ""): string[] {
  const av: string[] = [];
  const pre = nome ? `${nome}: ` : "";
  const tem = (v: unknown) => s(v) !== "";
  if (!n(o.A04)) av.push(`${pre}informe a quantidade.`);
  if (n(o.A04) && !n(o.A07))
    av.push(
      `${pre}informe a quantidade por folha: sem ela não há folhas impressas e quase tudo fica zerado.`,
    );
  if (n(o.A07) && !n(o.A07A))
    av.push(`${pre}informe os pedaços por folha inteira: sem eles o papel fica zerado.`);
  if (n(o.A08) && !tem(o.SUBSTRATO_ID) && !tem(o.A10)) av.push(`${pre}escolha o papel.`);
  if ((tem(o.SUBSTRATO_ID) || tem(o.A10)) && !n(ctx.papelKg(o)))
    av.push(`${pre}o papel está sem preço por kg no cadastro de substratos.`);
  if ((tem(o.SUBSTRATO_ID) || tem(o.A10)) && !(n(o.A11A) && n(o.A11B) && n(o.A12)))
    av.push(`${pre}informe o formato da folha e a gramatura do papel.`);
  if (n(o.A05) && !TINTAS.some((t) => tem(o[t[0]])))
    av.push(`${pre}há cores, mas nenhuma tinta informada.`);
  for (const t of TINTAS) {
    if (!tem(o[t[0]])) continue;
    if (!mat(ctx, "tinta", o[t[0]]))
      av.push(`${pre}a tinta ${o[t[0]]} não está no cadastro: custo zero.`);
    else if (!n(o[t[1]])) av.push(`${pre}a tinta ${o[t[0]]} está sem percentual: custo zero.`);
  }
  const pv = n(o.PV);
  if ((pv === 1 || pv === 3) && !tem(o.TIPO)) av.push(`${pre}escolha o plástico.`);
  if ((pv === 1 || pv === 3) && !(n(o.FC1) && n(o.FC2)))
    av.push(`${pre}plástico sem formato do corte: o plástico ficou com custo zero.`);
  if ((pv === 2 || pv === 3) && !tem(o.TIPO1)) av.push(`${pre}escolha o verniz.`);
  if (n(o.X42) === 1 && !tem(o.CODP))
    av.push(`${pre}empacotar está como Sim, mas falta a embalagem.`);
  if (n(o.HS) === 1 && !(n(o.H1A) && n(o.H1B)))
    av.push(`${pre}hot stamping sem o formato 1: ficou com custo zero.`);
  if (n(o.X37) === 1 && !n(o.A36))
    av.push(`${pre}corte e vinco sem valor da faca. Se o cliente já tem a faca, ignore.`);
  for (const e of ETAPAS_MAQUINA) {
    if (!e.ativa(o)) continue;
    const q = ctx.equipamento(s(o[`MAQ_${e.sufixo}`]));
    const etapa = e.nome.toLowerCase();
    if (!q) {
      av.push(`${pre}escolha a máquina de ${etapa}.`);
      continue;
    }
    if (e.informativa) continue;
    if (!cabeNaMaquina(o, q)) av.push(`${pre}a folha impressa não cabe na ${q.nome} (${etapa}).`);
    if (!n(o[`VEL_${e.sufixo}`])) av.push(`${pre}${etapa} sem velocidade da máquina: custo zero.`);
    if (!n(o[`HORA_${e.sufixo}`])) av.push(`${pre}custo-hora da ${q.nome} está zerado (${etapa}).`);
  }
  return av;
}
