import { describe, test } from "vitest";
import { deepStrictEqual, throws } from "node:assert/strict";
import { PACKAGING_OWNERS, ownerPatch, ownerValue } from "./packaging-owners";

describe("responsável por embalagem", () => {
  test("oferece exatamente os cinco responsáveis solicitados, na ordem definida", () => {
    deepStrictEqual([...PACKAGING_OWNERS], ["Sem Dono", "Joselito", "Ariane", "Daniela", "Júlio"]);
  });
  test("sem dono remove a atribuição e valores nulos não têm responsável", () => {
    deepStrictEqual(ownerPatch("Sem Dono"), { responsavel: null });
    deepStrictEqual(ownerValue(null), "Sem Dono");
    deepStrictEqual(ownerValue(undefined), "Sem Dono");
  });
  test("salvamento granular envia somente o responsável sem outras especificações", () => {
    for (const owner of ["Joselito", "Ariane", "Daniela", "Júlio"]) {
      deepStrictEqual(ownerPatch(owner), { responsavel: owner });
    }
    throws(() => ownerPatch("Outro"), /Responsável inválido/);
  });
});