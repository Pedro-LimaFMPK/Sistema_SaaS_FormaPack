import { describe, expect, test } from "vitest";
import type { RequestItem } from "@/lib/s1/requests";
import { itensSemQuantidade } from "./pedido-regras";

const item = {
  itemId: "i1",
  modelId: "cartucho-simples",
  nomeProduto: "Cartucho 250ml",
  codigoItem: "EMPY4016",
  quantidadeConfirmada: 5000,
} as unknown as RequestItem;

describe("pedido", () => {
  test("itens sem quantidade confirmada bloqueiam o pedido", () => {
    expect(itensSemQuantidade([{ ...item, quantidadeConfirmada: undefined }])).toEqual([
      "Item #1 (Cartucho 250ml)",
    ]);
    expect(itensSemQuantidade([item])).toEqual([]);
  });
});
