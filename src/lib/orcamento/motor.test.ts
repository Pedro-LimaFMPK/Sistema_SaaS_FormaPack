import { describe, expect, it } from "vitest";
import {
  avisos,
  cabeNaMaquina,
  calcularMarkup,
  n,
  passadasNaMaquina,
  recalcularFicha,
  recalcularOrcamento,
  simularQuantidade,
  totais,
  velocidade,
  type CodigoParametro,
  type ContextoPrecos,
  type Equipamento,
  type Faixa,
  type Ficha,
  type MaterialPreco,
} from "./motor";

/*
 * Preços FICTÍCIOS (o repositório é público). Os valores esperados dos casos abaixo
 * foram gerados pelo motor do sistema de orçamentos da gráfica (public/calc.js),
 * com estes mesmos preços: o porte tem que dar exatamente o mesmo resultado.
 * Desde a D-036 a hora e a velocidade vêm da máquina de cada etapa; as máquinas
 * fictícias abaixo têm os valores que o sistema antigo usava, então o resultado
 * continua o mesmo.
 * Em 22/12/2026 o porte também foi conferido, fora do repositório, contra 40
 * orçamentos reais e 2.000 sorteados: nenhuma diferença.
 */
const PARAMETROS: Record<CodigoParametro, number> = {
  KBA_ACERTO: 200,
  KBA_CHAPA: 100,
  BIC_ACERTO: 150,
  BIC_CHAPA: 90,
  BIC_VIDA_CHAPA: 30000,
  TINTA_RENDIMENTO: 450,
  CONTATO: 2,
  CV_ACERTO: 120,
  REL_ACERTO: 110,
  HOT_ACERTO: 130,
  HOT_MP_NACIONAL: 3,
  HOT_MP_IMPORTADA: 6,
  HOT_DIVISOR: 6000,
  GOFRAGEM: 400,
  GUILHOTINA: 0.002,
  COLAGEM_MANUAL: 0.05,
  COLAGEM_AUTOMATICA: 0.03,
  DOBRAGEM: 0.025,
  CARRETO: 250,
};
/** Máquinas fictícias; custo-hora igual ao que o sistema antigo usava nos casos abaixo. */
const maq = (
  id: string,
  setor_slug: string,
  custo_hora: number,
  extra: Partial<Equipamento> = {},
): Equipamento => ({
  id,
  nome: id,
  setor_slug,
  custo_hora,
  produtividade_hora: null,
  cores_por_passada: null,
  comp_min_mm: null,
  comp_max_mm: null,
  larg_min_mm: null,
  larg_max_mm: null,
  ativo: true,
  ...extra,
});
const EQUIPAMENTOS: Equipamento[] = [
  maq("KBA", "impressao-offset", 400, { cores_por_passada: 4, produtividade_hora: 13000 }),
  maq("BIC", "impressao-offset", 300, { cores_por_passada: 2 }),
  maq("CV", "corte-vinco", 100, { comp_max_mm: 1050, larg_max_mm: 750 }),
  maq("CV2", "corte-vinco", 63, { produtividade_hora: 3200 }),
  maq("REL", "corte-vinco", 60),
  maq("HOT", "hotstamping", 90),
  maq("COL", "colagem-automatica", 87),
];
const faixa = (
  equipamento_id: string,
  etapa: Faixa["etapa"],
  lista: [number | null, number][],
): Faixa[] =>
  lista.map(([ate_folhas, folhas_hora]) => ({ equipamento_id, etapa, ate_folhas, folhas_hora }));
const FAIXAS: Faixa[] = [
  ...faixa("KBA", "impressao", [[null, 10000]]),
  ...faixa("BIC", "impressao", [
    [5000, 6000],
    [10000, 7000],
    [30000, 7500],
    [null, 8000],
  ]),
  ...faixa("HOT", "hot", [
    [5000, 1000],
    [10000, 1200],
    [30000, 1250],
    [null, 1420],
  ]),
  ...faixa("CV", "corte_vinco", [
    [5000, 800],
    [10000, 900],
    [30000, 930],
    [null, 1080],
  ]),
  ...faixa("REL", "relevo", [
    [5000, 750],
    [10000, 850],
    [30000, 870],
    [null, 1000],
  ]),
];
const PADRAO: Record<string, string> = {
  impressao: "KBA",
  corte_vinco: "CV",
  relevo: "REL",
  hot: "HOT",
  colagem: "COL",
};
const ctx = (
  troca: Partial<Record<CodigoParametro, number>> = {},
  equipamentos = EQUIPAMENTOS,
): ContextoPrecos => ({
  parametro: (c) => troca[c] ?? PARAMETROS[c],
  material: (tipo, codigo) =>
    (<Record<string, MaterialPreco>>{
      "tinta:T01": { nome: "Amarelo", preco: 60 },
      "tinta:T02": { nome: "Azul", preco: 80 },
      "verniz:V1": { nome: "Verniz base d'água", preco: 0.15, preco_minimo: 0.02 },
      "plastico:P1": { nome: "BOPP fosco", preco: 1.2 },
      "embalagem:*11": { nome: "Caixa de papelão", preco: 0.01 },
    })[`${tipo}:${codigo}`],
  papelKg: (f) => (f.SUBSTRATO_ID === "PAP" ? 10 : 0),
  faixas: FAIXAS,
  equipamento: (id) => equipamentos.find((e) => e.id === id),
  equipamentos,
  maquinaPadrao: (etapa) => PADRAO[etapa],
});

const CARTUCHO: Ficha = {
  A04: 10000,
  A06: 5,
  A07: 4,
  A07A: 2,
  LAMI: 1,
  A05: 4,
  MB: 1,
  SUBSTRATO_ID: "PAP",
  A11A: 66,
  A11B: 96,
  A12: 300,
  A21: "T01",
  A21A: 30,
  A23: "T02",
  A23A: 20,
  PV: 3,
  TIPO: "P1",
  TIPO1: "V1",
  FC1: 48,
  FC2: 66,
  X37: 1,
  A36: 1200,
  X38: 2,
  X40: 3,
  X41: 2,
  X42: 1,
  CODP: "*11",
  HS: 2,
  GOFR: 2,
};
const BICOLOR: Ficha = {
  A04: 50000,
  A06: 3,
  A07: 6,
  A07A: 2,
  LAMI: 1,
  A05: 3,
  MB: 2,
  SUBSTRATO_ID: "PAP",
  A11A: 66,
  A11B: 96,
  A12: 250,
  A21: "T01",
  A21A: 40,
  PV: 2,
  TIPO1: "V1",
  X37: 1,
  X38: 1,
  X40: 2,
  X41: 1,
  X42: 2,
  HS: 1,
  HT1: 2,
  H1A: 6,
  H1B: 4,
  VEZ: 2,
  GOFR: 1,
  A39: 300,
  A14: 300,
};
const ESPERADO = {
  cartucho: {
    A08: 2625,
    A09: 1313,
    A13: 2495.75,
    A19: 400,
    A20: 305,
    A22: 33.28,
    A24: 29.58,
    A33: 997.92,
    A34: 124.74,
    A35: 21,
    A37A: 448.13,
    A38A: 0,
    A40A: 315,
    A41A: 0,
    A42A: 105,
    A43: 250,
    A46A: 0,
    A47: 0,
    GOFR1: 0,
    A49: 6725.4,
  },
  bicolor: {
    A08: 8583,
    A09: 4292,
    A13: 6798.53,
    A19: 270,
    A20: 1035.69,
    A22: 145.04,
    A24: 0,
    A33: 0,
    A34: 407.86,
    A35: 103,
    A37A: 1073.67,
    A38A: 715.86,
    A40A: 2575,
    A41A: 1287.5,
    A42A: 0,
    A43: 250,
    A46A: 1200,
    A47: 1417.45,
    GOFR1: 3433.2,
    A49: 21312.8,
  },
};
const copia = (f: Ficha): Ficha => JSON.parse(JSON.stringify(f));

describe("motor do orçamento: mesmo resultado do sistema da gráfica", () => {
  for (const [nome, entrada] of [
    ["cartucho", CARTUCHO],
    ["bicolor", BICOLOR],
  ] as const) {
    it(`${nome}: cada item de custo bate com o sistema antigo`, () => {
      const o = recalcularFicha(copia(entrada), ctx(), null);
      for (const [campo, valor] of Object.entries(ESPERADO[nome]))
        expect(o[campo], campo).toBeCloseTo(valor, 2);
    });
  }

  it("mudar a quantidade dá o mesmo que recalcular tudo", () => {
    for (const entrada of [CARTUCHO, BICOLOR]) {
      for (const qtd of [3000, 25000, 120000]) {
        const base = recalcularFicha(copia(entrada), ctx(), null);
        const editado = recalcularFicha({ ...base, A04: qtd }, ctx(), ["A04"]);
        const completo = recalcularFicha({ ...copia(entrada), A04: qtd }, ctx(), null);
        expect(editado.A49).toBeCloseTo(Number(completo.A49), 2);
      }
    }
  });
});
describe("máquinas de cada etapa (D-036)", () => {
  it("KBA: 4 cores por passada; bicolor: 2", () => {
    expect([1, 2, 3, 4, 5, 8, 9].map((c) => passadasNaMaquina(c, 4))).toEqual([
      1, 1, 1, 1, 2, 2, 3,
    ]);
    expect([1, 2, 3, 4, 5, 6].map((c) => passadasNaMaquina(c, 2))).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it("velocidade pela faixa da máquina; sem faixa, a produtividade do cadastro", () => {
    expect(velocidade(ctx(), "KBA", "impressao", 500)).toBe(10000);
    expect(velocidade(ctx(), "KBA", "impressao", 900000)).toBe(10000);
    expect(velocidade(ctx(), "BIC", "impressao", 5000)).toBe(6000);
    expect(velocidade(ctx(), "BIC", "impressao", 5001)).toBe(7000);
    expect(velocidade(ctx(), "BIC", "impressao", 40000)).toBe(8000);
    expect(velocidade(ctx(), "CV2", "corte_vinco", 40000)).toBe(3200);
  });

  it("o custo-hora vem da máquina do cadastro", () => {
    const f: Ficha = { MB: 1, A05: 4, LAMI: 1, A04: 20000, A07: 1, A07A: 1, A06: 0 };
    const com = (hora: number) =>
      recalcularFicha(
        copia(f),
        ctx(
          {},
          EQUIPAMENTOS.map((e) => (e.id === "KBA" ? { ...e, custo_hora: hora } : e)),
        ),
        null,
      );
    // 20.000 folhas a 10.000 fl/h = 2 horas + 1 acerto
    expect(com(301).A20).toBeCloseTo(301 * 2 + PARAMETROS.KBA_ACERTO, 2);
    expect(com(500).A20).toBeCloseTo(500 * 2 + PARAMETROS.KBA_ACERTO, 2);
  });

  it("trocar a máquina puxa velocidade e hora da nova máquina", () => {
    const o = recalcularFicha(copia(CARTUCHO), ctx(), null);
    expect(o.MAQ_CV).toBe("CV");
    recalcularFicha(Object.assign(o, { MAQ_CV: "CV2" }), ctx(), ["MAQ_CV"]);
    expect(o.VEL_CV).toBe(3200);
    expect(o.HORA_CV).toBe(63);
    expect(o.A37A).toBeCloseTo((63 * 2625) / 3200 + PARAMETROS.CV_ACERTO, 2);
  });

  it("escolher a bicolor troca o tipo da impressão (2 cores por passada, chapa da bicolor)", () => {
    const o = recalcularFicha(copia(CARTUCHO), ctx(), null);
    recalcularFicha(Object.assign(o, { MAQ_IMP: "BIC" }), ctx(), ["MAQ_IMP"]);
    expect(o.MB).toBe(2);
    expect(o.CHAPA_IMP).toBe(PARAMETROS.BIC_CHAPA);
    expect(o.ACE_IMP).toBe(PARAMETROS.BIC_ACERTO);
    // 4 cores ÷ 2 por passada = 2 passadas; 2.625 folhas a 6.000 fl/h
    expect(o.A20).toBeCloseTo(300 * (2625 / 6000) * 2 + 150 * 2, 2);
  });

  it("valor editado no orçamento fica, mesmo ao recalcular tudo e mudar a quantidade", () => {
    const o = recalcularFicha(copia(CARTUCHO), ctx(), null);
    Object.assign(o, { VEL_IMP: 5000, VEL_IMP_M: 1, HORA_IMP: 250, HORA_IMP_M: 1 });
    recalcularFicha(o, ctx(), ["VEL_IMP", "HORA_IMP"]);
    recalcularFicha(Object.assign(o, { A04: 30000 }), ctx(), ["A04"]);
    recalcularFicha(o, ctx(), null);
    expect(o.VEL_IMP).toBe(5000);
    expect(o.HORA_IMP).toBe(250);
    expect(o.A20).toBeCloseTo(250 * (n(o.A08) / 5000) + PARAMETROS.KBA_ACERTO, 2);
  });

  it("sem edição, a velocidade acompanha a faixa quando a quantidade muda", () => {
    const o = recalcularFicha(copia(CARTUCHO), ctx(), null);
    expect(o.VEL_CV).toBe(800);
    // 120.000 × 1,05 ÷ 4 = 31.500 folhas: faixa aberta
    recalcularFicha(Object.assign(o, { A04: 120000 }), ctx(), ["A04"]);
    expect(o.VEL_CV).toBe(1080);
  });

  it("avisa quando a folha impressa não cabe na máquina", () => {
    const o = recalcularFicha({ ...copia(CARTUCHO), FC1: 110, FC2: 80 }, ctx(), null);
    expect(avisos(o, ctx()).join(" ")).toMatch(/não cabe na CV/);
    expect(cabeNaMaquina({ FC1: 48, FC2: 66 }, EQUIPAMENTOS[2]!)).toBe(true);
    expect(cabeNaMaquina({ FC1: 70, FC2: 100 }, EQUIPAMENTOS[2]!)).toBe(true); // girando a folha
  });
});

describe("mark-up com lista de encargos", () => {
  it("fator = 100 ÷ (100 − encargos − despesa financeira − lucro)", () => {
    const m = calcularMarkup({
      encargos: [
        { nome: "ICMS", pct: 10 },
        { nome: "IBS", pct: 5 },
        { nome: "CBS", pct: 3 },
        { nome: "Comissão", pct: 2 },
      ],
      lucro_pct: 20,
      desp_fin_30dd_pct: 2,
      prazos_dias: [30, 60],
    });
    expect(m.desp_fin_pct).toBe(3); // média 45 dias × 2% a cada 30 dias
    expect(m.total_pct).toBe(43);
    expect(m.fator).toBe(1.75);
  });

  it("100% ou mais não divide por zero", () => {
    expect(
      calcularMarkup({ encargos: [], lucro_pct: 100, desp_fin_30dd_pct: 0, prazos_dias: [] }).fator,
    ).toBe(0);
  });
});

describe("orçamento com vários componentes e várias quantidades", () => {
  it("custo soma os componentes e o carreto entra uma vez só", () => {
    const fichas = recalcularOrcamento([copia(CARTUCHO), copia(CARTUCHO)], ctx(), 10000);
    expect(fichas[0]!.A43).toBe(250);
    expect(fichas[1]!.A43).toBe(0);
    const t = totais(fichas, 2, 10000);
    expect(t.custo).toBeCloseTo(6725.4 * 2 - 250, 2);
    expect(t.total).toBeCloseTo(t.custo * 2, 2);
    expect(t.unitario).toBeCloseTo(t.total / 10000, 4);
    expect(t.milheiro).toBeCloseTo(t.unitario * 1000, 2);
  });

  it("simular outra quantidade não mexe no orçamento aberto", () => {
    const fichas = recalcularOrcamento([copia(CARTUCHO)], ctx(), 10000);
    const antes = fichas[0]!.A49;
    const t = simularQuantidade(fichas, ctx(), 30000, 2);
    expect(fichas[0]!.A49).toBe(antes);
    expect(t.quantidade).toBe(30000);
    expect(t.unitario).toBeLessThan(totais(fichas, 2, 10000).unitario); // acerto diluído
  });
});

describe("avisos de componente incompleto", () => {
  it("avisa quando algo sai com custo zero sem querer", () => {
    const av = avisos({ A04: 1000, A07: 0, A05: 2, PV: 1, HS: 1, X42: 1 }, ctx());
    expect(av.join(" ")).toMatch(/quantidade por folha/);
    expect(av.join(" ")).toMatch(/nenhuma tinta/);
    expect(av.join(" ")).toMatch(/plástico/);
    expect(av.join(" ")).toMatch(/hot stamping/);
    expect(av.join(" ")).toMatch(/embalagem/);
  });

  it("componente completo não tem aviso", () => {
    expect(avisos(recalcularFicha(copia(CARTUCHO), ctx(), null), ctx())).toEqual([]);
  });
});
