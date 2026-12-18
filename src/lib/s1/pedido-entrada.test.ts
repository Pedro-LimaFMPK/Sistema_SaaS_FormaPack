import { describe, test } from "vitest";
import { deepStrictEqual, strictEqual } from "node:assert/strict";
import { calcEntrada } from "./pedido-entrada";

describe("calcEntrada", () => {
  test("30% sobre subtotal 1.200 (IPI 9% → total 1.308) → entrada 360 e saldo 948", () => {
    deepStrictEqual(calcEntrada(1200, 1308, "30"), { percentualEntrada: 30, valorEntrada: 360, saldoRestante: 948 });
  });
  test("vazio ou zero → null", () => {
    strictEqual(calcEntrada(1200, 1308, "").valorEntrada, null);
    strictEqual(calcEntrada(1200, 1308, 0).saldoRestante, null);
  });
});
