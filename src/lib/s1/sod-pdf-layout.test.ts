import { test } from "vitest";
import { deepStrictEqual, strictEqual } from "node:assert";
import { containDrawing, sodComponentPages, sodGridLayout, sodKnifeCodes, sodClientObservation, existingKnife, sodComponentKnifeCodes } from "./sod-pdf-layout";

test("five components produce a four-component sheet and a second sheet with the remaining component", () => {
  deepStrictEqual(sodComponentPages([1, 2, 3, 4, 5]), [[1, 2, 3, 4], [5]]);
});
test("every sheet is limited to four components without dropping or reordering components", () => {
  const components = Array.from({ length: 13 }, (_, i) => i);
  const pages = sodComponentPages(components);
  strictEqual(pages.every(page => page.length <= 4), true);
  deepStrictEqual(pages.flat(), components);
});
test("a single sheet needs no component continuation page", () => {
  strictEqual(sodComponentPages([1, 2, 3, 4]).length, 1);
  deepStrictEqual(sodComponentPages([]), [[]]);
});
test("technical drawings retain their ratio and fit within a quarter-page height", () => {
  deepStrictEqual(containDrawing(1000, 2000, 300, 148), { width: 74, height: 148 });
  deepStrictEqual(containDrawing(2000, 1000, 300, 148), { width: 296, height: 148 });
});

test("the drawing grid adapts to the component count on the current sheet", () => {
  deepStrictEqual(sodGridLayout(0), { cols: 1, rows: 1 });
  deepStrictEqual(sodGridLayout(1), { cols: 1, rows: 1 });
  deepStrictEqual(sodGridLayout(2), { cols: 2, rows: 1 });
  deepStrictEqual(sodGridLayout(3), { cols: 2, rows: 2 });
  deepStrictEqual(sodGridLayout(4), { cols: 2, rows: 2 });
});

test("knife identifiers exclude blanks and dot-only placeholders while retaining real codes", () => {
  deepStrictEqual(sodKnifeCodes([null, undefined, "", "  ", ".", " ... ", " . . ", "-", " - ", " AI ", "AI", "F.123"]), ["AI", "F.123"]);
});

test("client OBS collapses excessive line breaks into a continuous paragraph", () => {
  strictEqual(sodClientObservation("  Entregar\n\n\nsem\r\nmontagem.  "), "Entregar sem montagem.");
});

test("legacy components default to no existing knife", () => {
  strictEqual(existingKnife({}), false);
});
test("existing knife is individual and explicit F8 false overrides SOD true", () => {
  deepStrictEqual([{ faca_existente: true }, { faca_existente: false }, {}].map(c => existingKnife(c)), [true, false, false]);
  strictEqual(existingKnife({ faca_existente: true }, { faca_existente: false }), false);
  strictEqual(existingKnife({}, { faca_existente: true }), true);
});
test("only marked knife codes gain the existing annotation", () => {
  deepStrictEqual(sodComponentKnifeCodes([
    { codigoFaca: "2596", faca_existente: true }, { codigoFaca: "2597" },
    { codigoFaca: "3466", faca_existente: false }, { codigoFaca: "-", faca_existente: true },
  ]), ["2596 (Existente)", "2597", "3466"]);
});