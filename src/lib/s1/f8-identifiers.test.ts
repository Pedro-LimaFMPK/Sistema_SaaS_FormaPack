import { test } from "vitest";
import { strictEqual, deepStrictEqual } from "node:assert";
import { normalizeF8Id, factoryF8Path, f8IdCandidates } from "./f8-identifiers";

test("manual QR preserves F8 prefix and removes hash", () => {
  strictEqual(factoryF8Path("#F8-MAN-040KFT", 0, 0), "/f8-view/F8-MAN-040KFT?item=0&component=0");
  strictEqual(normalizeF8Id("F8-1234"), "F8-1234");
});
test("printed duplicate prefixes resolve manual and legacy stored IDs", () => {
  deepStrictEqual(f8IdCandidates("SOD-SOD-F8-MAN-040KFT"), ["F8-MAN-040KFT", "SOD-F8-MAN-040KFT"]);
});
test("commercial SOD normalization stays compatible", () => {
  strictEqual(normalizeF8Id("#SOD-SOD-IB8V-2172"), "SOD-IB8V-2172");
  strictEqual(factoryF8Path("IB8V-2172", 1, 2), "/f8-view/SOD-IB8V-2172?item=1&component=2");
});