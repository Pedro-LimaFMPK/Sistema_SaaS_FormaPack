import { test } from "vitest";
import { deepStrictEqual, strictEqual } from "node:assert";
import { pickStorageMatch, normalizeFileName, deepReplaceStrings } from "./storage-recovery";

test("decodifica %20 duplo ao comparar nomes", () => {
  strictEqual(normalizeFileName("a/M-FORRO%2520ESTOJO.jpg"), normalizeFileName("M-FORRO ESTOJO.jpg"));
});
test("encontra arquivo em outro bucket pelo nome original", () => {
  const m = pickStorageMatch(["M-FORRO ESTOJO E TRAVA EXT.jpg"], [
    { bucket: "request-files", path: "engineering/x/outro.jpg" },
    { bucket: "plantas-tecnicas", path: "old/desenho-ab12cd-M-FORRO_ESTOJO_E_TRAVA_EXT.jpg" },
  ]);
  deepStrictEqual(m, { bucket: "plantas-tecnicas", path: "old/desenho-ab12cd-M-FORRO_ESTOJO_E_TRAVA_EXT.jpg" });
});
test("sem correspondência retorna null", () => {
  strictEqual(pickStorageMatch(["nada.jpg"], [{ bucket: "b", path: "x.png" }]), null);
});
test("substitui referência no JSON", () => {
  const r = deepReplaceStrings([{ a: "old" }], new Map([["old", "new"]]));
  deepStrictEqual(r, { value: [{ a: "new" }], changed: true });
});
