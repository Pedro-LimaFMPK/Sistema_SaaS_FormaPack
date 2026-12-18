import { test } from "vitest";
import { deepStrictEqual, strictEqual } from "node:assert";
import { approvalPatch, liberadosF8, releasePatch, isLiberadoF8 } from "./item-approval";

test("Não Aprovado tira o item da F8", () => {
  deepStrictEqual(approvalPatch("reprovado"), { statusAprovacao: "reprovado", liberadoF8: false });
  strictEqual(approvalPatch("aprovado").liberadoF8, true);
});

test("itens sem campo continuam liberados", () => {
  strictEqual(isLiberadoF8({}), true);
});

test("F8 recebe só itens liberados", () => {
  const out = liberadosF8([{ id: 1, liberadoF8: true }, { id: 2, liberadoF8: false }, { id: 3 }]);
  deepStrictEqual(out.map((i) => i.id), [1, 3]);
});

test("desmarcado no modal vira histórico", () => {
  deepStrictEqual(releasePatch(false), { liberadoF8: false, statusAprovacao: "reprovado" });
  deepStrictEqual(releasePatch(true), { liberadoF8: true });
});
