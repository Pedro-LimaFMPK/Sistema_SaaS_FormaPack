import { describe, expect, test } from "vitest";
import { DEFAULT_BUDGET_PARAMETERS, detectBudgetProcesses } from "@/lib/s1/budget-parameters";
import { DEFAULT_MARKUP_RATES } from "@/lib/s1/markup-divisor";
import { calcOrcamentoMulti, findSubstrateForMaterial } from "@/lib/s1/orcamento-calc";
import {
  VERSAO_ORCAMENTO,
  colunasResumo,
  resumirResultados,
  restaurarEntradas,
  taxasPadrao,
  validarEntradas,
  validarResultados,
  type EntradasOrcamento,
} from "./orcamento-salvo";

function entradas(patch: Partial<EntradasOrcamento> = {}): EntradasOrcamento {
  return {
    versao: VERSAO_ORCAMENTO,
    quantidades: "1000 / 3000",
    componentes: [
      {
        id: "comp-0",
        nome: "Principal",
        substrateId: "triplex",
        poses: 2,
        cores: "4x0",
        hasFaca: true,
        hasAcabamentoSuperficie: false,
        facaExistente: false,
        processes: detectBudgetProcesses([], "cartucho", true),
        tintaTipo: "cmyk",
        boppTipo: "generico",
        clicheMaterial: "zinco",
        fitaHotTipo: "ouro",
        gramatura: 300,
        folhaLarguraMm: 660,
        folhaAlturaMm: 960,
      },
    ],
    novoProduto: true,
    custoFacaNova: 1750,
    taxas: taxasPadrao(),
    indiceManual: "",
    parametros: { ...DEFAULT_BUDGET_PARAMETERS },
    caixasEmbarque: true,
    montagemManual: false,
    acessorios: { "ima-10-2": { ativo: true, consumo: 2 } },
    ...patch,
  };
}

describe("salvar o cálculo do orçamento (defeito do S1)", () => {
  test("entradas completas são aceitas", () => {
    expect(validarEntradas(entradas())).toBeNull();
  });

  test("taxas padrão usam vírgula como no campo da tela", () => {
    expect(taxasPadrao().pis).toBe("1,65");
    expect(Object.keys(taxasPadrao())).toEqual(Object.keys(DEFAULT_MARKUP_RATES));
  });

  test("recusa orçamento sem componentes, versão desconhecida ou acessório inexistente", () => {
    expect(validarEntradas(entradas({ componentes: [] }))).toMatch(/componente/);
    expect(validarEntradas({ ...entradas(), versao: 99 })).toMatch(/Versão/);
    expect(
      validarEntradas(
        entradas({ acessorios: { inventado: { ativo: true, consumo: 1 } } as never }),
      ),
    ).toMatch(/desconhecido/);
  });

  test("recusa parâmetros negativos e poses zeradas", () => {
    expect(
      validarEntradas(entradas({ parametros: { ...DEFAULT_BUDGET_PARAMETERS, chapa: -1 } })),
    ).toMatch(/chapa/);
    const [c] = entradas().componentes;
    expect(validarEntradas(entradas({ componentes: [{ ...c!, poses: 0 }] }))).toMatch(/poses/);
  });

  test("restaura o salvo e completa parâmetros criados depois com o padrão", () => {
    const salvo = entradas({ quantidades: "5000", custoFacaNova: 2000 }) as unknown as Record<
      string,
      unknown
    >;
    const parametrosAntigos: Partial<typeof DEFAULT_BUDGET_PARAMETERS> = {
      ...DEFAULT_BUDGET_PARAMETERS,
    };
    delete parametrosAntigos.chapa;
    salvo.parametros = { ...parametrosAntigos, acertoImpressao: 999 };
    const { entradas: e, restaurado } = restaurarEntradas(salvo, entradas());
    expect(restaurado).toBe(true);
    expect(e.quantidades).toBe("5000");
    expect(e.custoFacaNova).toBe(2000);
    expect(e.parametros.acertoImpressao).toBe(999);
    expect(e.parametros.chapa).toBe(DEFAULT_BUDGET_PARAMETERS.chapa);
  });

  test("salvo inválido ou ausente abre com os padrões da ficha", () => {
    const padrao = entradas({ quantidades: "padrão" });
    expect(restaurarEntradas(null, padrao)).toEqual({ entradas: padrao, restaurado: false });
    expect(restaurarEntradas({ versao: 1, componentes: "x" }, padrao).restaurado).toBe(false);
  });

  test("resume cada tiragem e preenche as colunas da primeira", () => {
    const substrate = findSubstrateForMaterial("triplex");
    const results = [1000, 3000].map((quantidade) =>
      calcOrcamentoMulti({
        quantidade,
        novoProduto: true,
        custoFacaNova: 1750,
        rates: DEFAULT_MARKUP_RATES,
        components: [
          {
            id: "a",
            nome: "Principal",
            substrate: { ...substrate, gramatura: 300, folhaLarguraMm: 660, folhaAlturaMm: 960 },
            poses: 2,
            numCores: 4,
            hasFaca: true,
            hasAcabamentoSuperficie: false,
          },
        ],
      }),
    );
    const resumo = resumirResultados(results);
    expect(validarResultados(resumo)).toBeNull();
    expect(resumo.map((r) => r.quantidade)).toEqual([1000, 3000]);
    expect(resumo[0]!.precoVendaTotal).toBeCloseTo(results[0]!.precoVendaTotal, 2);
    expect(resumo[1]!.precoUnitario).toBeCloseTo(results[1]!.precoUnitario, 4);
    const colunas = colunasResumo(resumo);
    expect(colunas.quantidades).toEqual([1000, 3000]);
    expect(colunas.preco_total).toBe(resumo[0]!.precoVendaTotal);
  });

  test("sem tiragem calculada, as colunas de resumo ficam vazias", () => {
    expect(colunasResumo([])).toEqual({
      quantidades: [],
      preco_unitario: null,
      preco_total: null,
      custo_industrial: null,
    });
  });

  test("recusa resultado com número inválido", () => {
    expect(validarResultados([{ quantidade: 1000, custoIndustrial: Number.NaN }])).toMatch(
      /custoIndustrial/,
    );
  });
});
