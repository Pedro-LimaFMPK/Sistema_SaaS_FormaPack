// Porte de S1 src/lib/substratos.test.ts: aplicações agora são slugs do cadastro v2.
import { describe, test } from "vitest";
import { deepStrictEqual } from "node:assert/strict";
import {
  mapCategoryToApplication,
  substratosDaCategoria,
  SUBSTRATO_APLICACOES,
  SUBSTRATO_APLICACAO_DICA,
  filtrarPorAplicacao,
  substratoNomeOf,
} from "./substratos";

describe("aplicações dos substratos", () => {
  test("a lista de linhas permite marcar Outros junto às cinco linhas existentes", () => {
    deepStrictEqual([...SUBSTRATO_APLICACOES], [
      "Caixas Rígidas",
      "Cartuchos",
      "Sacolas",
      "Food / Alimentício",
      "Berços / Acessórios",
      "Outros",
    ]);
    deepStrictEqual(SUBSTRATO_APLICACAO_DICA["Outros"], "tags, envelopes, cartelas e flyers");
  });

  test("embalagem da categoria Outros lista só os marcados com a tag Outros e os sem linha", () => {
    const list = [
      { nome: "Triplex 225g", aplicacoes: ["caixa-rigida"] },
      { nome: "Cartão 300g", aplicacoes: ["outros"] },
      { nome: "Papel sem linha", aplicacoes: [] },
    ];
    deepStrictEqual(
      filtrarPorAplicacao(list, "outros").map((s) => s.nome),
      ["Cartão 300g", "Papel sem linha"],
    );
  });

  test("categoria desconhecida mantém a lista sem reordenar", () => {
    const list = [
      { nome: "Cartão 300g", aplicacoes: ["outros"] },
      { nome: "Triplex 225g", aplicacoes: [] },
    ];
    deepStrictEqual(
      filtrarPorAplicacao(list, undefined).map((s) => s.nome),
      ["Cartão 300g", "Triplex 225g"],
    );
  });
});

describe("substratos da SOD por categoria", () => {
  test("mapeia categorias do Passo 1", () => {
    deepStrictEqual(mapCategoryToApplication("Caixa Rígida"), "caixa-rigida");
    deepStrictEqual(mapCategoryToApplication("Sacola de Papel"), "sacola");
    deepStrictEqual(mapCategoryToApplication("Food Box"), "food-box");
    deepStrictEqual(mapCategoryToApplication("cartucho"), "cartucho");
  });
  test("lista só os marcados, sem tags vazias, em ordem alfabética", () => {
    const r = substratosDaCategoria(
      [
        { nome: "Kraft", aplicacoes: ["sacola"] },
        { nome: "Duplex", aplicacoes: [] },
        { nome: "Couché", aplicacoes: ["sacola", "cartucho"] },
        { nome: "EVA", aplicacoes: ["caixa-rigida"] },
      ],
      "sacolas",
    );
    deepStrictEqual(r.map((s) => s.nome), ["Couché", "Kraft"]);
  });

  test("histórico com id Klafold 276g preserva a gramatura, mas novas escolhas usam só Klafold", () => {
    deepStrictEqual(substratoNomeOf({ substrateId: "klafold-276" }), "Klafold 276g");
    deepStrictEqual(substratoNomeOf({ substrateId: "klafold-276", substratoNome: "Klafold" }), "Klafold");
  });
});
