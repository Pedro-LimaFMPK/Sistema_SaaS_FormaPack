import { describe, expect, test } from "vitest";
import type { PackagingRequest, RequestItem } from "@/lib/s1/requests";
import { restaurarEntradas, resumirResultados, validarEntradas } from "./orcamento-salvo";
import { calcular, entradasPadrao, itemAberto, itensElegiveis } from "./orcamento-tela";

const item = {
  itemId: "i1",
  modelId: "cartucho-simples",
  nomeProduto: "Cartucho",
  material: "triplex-300",
  gramatura: "300",
  cores: "4x0",
  quantity: "1000 / 3000",
  finishings: [],
  engineering: {
    concluida: true,
    components: [
      {
        id: "c1",
        nome: "Principal",
        aproveitamento: "4 poses 1/2 de 660x960mm",
        substrateId: "triplex-300",
      },
    ],
  },
} as unknown as RequestItem;
const semFicha = { ...item, itemId: "i2", engineering: undefined } as unknown as RequestItem;
const req = { id: "SOD-1", items: [semFicha, item], client: {} } as unknown as PackagingRequest;

describe("tela de orçamento", () => {
  test("só itens com ficha técnica entram no orçamento", () => {
    expect(itensElegiveis(req).map((i) => i.itemId)).toEqual(["i1"]);
    expect(itemAberto(itensElegiveis(req), "nao-existe")?.itemId).toBe("i1");
  });

  test("entradas padrão vêm da ficha e são válidas para gravar", () => {
    const e = entradasPadrao(req, item);
    expect(e.quantidades).toBe("1000 / 3000");
    expect(e.componentes[0]).toMatchObject({
      id: "c1",
      poses: 4,
      folhaLarguraMm: 480,
      folhaAlturaMm: 660,
    });
    expect(validarEntradas(e)).toBeNull();
  });

  test("o orçamento reaberto calcula exatamente o mesmo preço do salvo", () => {
    const e = {
      ...entradasPadrao(req, item),
      custoFacaNova: 2100,
      indiceManual: "",
      quantidades: "2000 / 5000",
    };
    e.taxas = { ...e.taxas, lucro: "25" };
    const antes = calcular(e, [], item.itemId);
    expect(antes.resultados).toHaveLength(2);
    const gravado = JSON.parse(JSON.stringify(e));
    const { entradas, restaurado } = restaurarEntradas(gravado, entradasPadrao(req, item));
    expect(restaurado).toBe(true);
    const depois = calcular(entradas, [], item.itemId);
    expect(resumirResultados(depois.resultados)).toEqual(resumirResultados(antes.resultados));
  });

  test("markup inválido ou componente incompleto suspende o cálculo", () => {
    const e = entradasPadrao(req, item);
    expect(calcular({ ...e, taxas: { ...e.taxas, lucro: "90" } }, [], "i1").resultados).toEqual([]);
    const incompleto = { ...e, componentes: [{ ...e.componentes[0]!, gramatura: undefined }] };
    const c = calcular(incompleto, [], "i1");
    expect(c.incompletos).toHaveLength(1);
    expect(c.resultados).toEqual([]);
  });

  test("sem quantidades no item, usa as da tela (S1: demais itens da proposta)", () => {
    const e = { ...entradasPadrao(req, item), quantidades: "" };
    expect(
      calcular(e, [], "i1", { quantidadesReserva: [700] }).resultados.map((r) => r.quantidade),
    ).toEqual([700]);
  });
});
