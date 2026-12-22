import { describe, expect, it } from "vitest";
import {
  acabamentos,
  composicao,
  especificacoes,
  impostosInclusos,
  juntarNomes,
  lucroNoNegociado,
  prazoPagamento,
  precoCliente,
} from "./documento";
import type { MaterialLinha } from "./precos";

const mat = (tipo: MaterialLinha["tipo"], codigo: string, nome: string) =>
  ({
    id: codigo,
    tipo,
    codigo,
    nome,
    unidade: "",
    preco: 0,
    preco_minimo: 0,
    ativo: true,
  }) as MaterialLinha;
const materiais = [mat("plastico", "02", "BOPP fosco"), mat("verniz", "08", "Soft touch")];

describe("PDF do orçamento: conteúdo", () => {
  it("descreve papel, impressão e acabamentos em palavras do cliente", () => {
    const f = {
      PDS1: "Triplex",
      A12: 300,
      A05: 4,
      PV: 3,
      TIPO: "02",
      TIPO1: "08",
      X37: 1,
      X40: 3,
      HS: 1,
      DESCH: "dourado",
    };
    expect(especificacoes(f, materiais)).toEqual([
      { rotulo: "Papel", valor: "Triplex, 300 g/m²" },
      { rotulo: "Impressão", valor: "Offset, 4 cores" },
      {
        rotulo: "Acabamentos",
        valor:
          "Laminação BOPP fosco, Verniz Soft touch, Hot stamping dourado, Corte e vinco, Colagem automática",
      },
    ]);
  });

  it("não repete a gramatura que já está no nome do papel", () => {
    expect(especificacoes({ PDS1: "Triplex 300g", A12: 300 }, materiais)[0]!.valor).toBe(
      "Triplex 300g",
    );
  });

  it("componente sem nada marcado diz que não tem acabamento", () => {
    expect(acabamentos({ X40: 1, HS: 2, X37: 2 }, materiais)).toEqual([]);
    expect(especificacoes({ A05: 0 }, materiais).map((l) => l.valor)).toEqual([
      "A definir",
      "Sem impressão",
      "Nenhum",
    ]);
  });

  it("usa o preço negociado quando houver", () => {
    const t = {
      quantidade: 10000,
      custo: 1000,
      fator: 2,
      total: 2000,
      unitario: 0.2,
      milheiro: 200,
    };
    expect(precoCliente(t, 0)).toMatchObject({ unitario: 0.2, total: 2000, negociado: false });
    expect(precoCliente(t, 0.18)).toMatchObject({
      unitario: 0.18,
      total: 1800,
      milheiro: 180,
      negociado: true,
    });
  });

  it("lista os impostos do mark-up sem a comissão", () => {
    const m = {
      encargos: [
        { nome: "ICMS", pct: 18 },
        { nome: "IBS", pct: 0.1 },
        { nome: "CBS", pct: 10.4 },
        { nome: "Comissão", pct: 5 },
        { nome: "PIS", pct: 0 },
      ],
      lucro_pct: 35,
      desp_fin_30dd_pct: 2,
      prazos_dias: [30, 60],
    };
    expect(juntarNomes(impostosInclusos(m))).toBe("ICMS, IBS e CBS");
    expect(prazoPagamento(m)).toBe("30/60 dias");
    expect(prazoPagamento({ ...m, prazos_dias: [] })).toBe("À vista");
  });

  it("soma a composição dos componentes e esconde o que é zero", () => {
    const c = composicao([
      { A13: 100, A22: 10, A24: 5 },
      { A13: 50, A43: 0 },
    ]);
    expect(c).toEqual([
      ["Papel", 150],
      ["Tintas", 15],
    ]);
  });

  it("calcula o lucro que sobra no preço negociado", () => {
    // venda 2000, encargos 15% = 300, custo 1000: sobra 700 = 35%
    expect(lucroNoNegociado(1000, 10000, 50, 35, 0.2)).toBeCloseTo(35, 6);
    expect(lucroNoNegociado(1000, 0, 50, 35, 0.2)).toBeNull();
  });
});
