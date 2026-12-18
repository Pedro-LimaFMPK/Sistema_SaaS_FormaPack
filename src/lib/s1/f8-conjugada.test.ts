import { describe, test } from "vitest";
import { strictEqual } from "node:assert/strict";
import { posesDistribuidas, validarConjugacao } from "./f8-conjugada";

describe("poses da F8 conjugada", () => {
  const items = [{ produto_nome: "INTENSE VIP", poses: 3 }, { produto_nome: "MAY", poses: 1 }];
  test("aceita 3 e 1 poses em uma faca de 4", () => {
    strictEqual(posesDistribuidas(items), 4);
    strictEqual(validarConjugacao(items, 4), null);
  });
  test("bloqueia soma diferente do total da faca", () => {
    strictEqual(validarConjugacao(items, 5), "A soma das poses deve ser igual ao total da faca.");
  });
  test("não confunde componentes com poses desconhecidas", () => {
    strictEqual(validarConjugacao(items, null), "Cadastre o total de poses da faca no Catálogo de Facas.");
  });
  test("não aceita poses fracionárias ou zero", () => {
    strictEqual(validarConjugacao([{ ...items[0], produto_nome: "A", poses: 1.5 }, { produto_nome: "B", poses: 2.5 }], 4), "Informe os produtos e poses inteiras positivas.");
    strictEqual(validarConjugacao([{ produto_nome: "A", poses: 0 }, { produto_nome: "B", poses: 4 }], 4), "Informe os produtos e poses inteiras positivas.");
  });
});