import { describe, expect, test } from "vitest";
import { emptyClient, type PackagingRequest, type RequestItem } from "@/lib/s1/requests";
import {
  PEDIDO_COLS,
  buildPedidoColumnValues,
  itensSemQuantidade,
  mapearColunas,
  pedidoBoardName,
  remapearColunas,
  toMondayNumber,
} from "./monday-pedidos";

const item = {
  itemId: "i1",
  modelId: "cartucho-simples",
  nomeProduto: "Cartucho 250ml",
  codigoItem: "EMPY4016",
  quantidadeConfirmada: 5000,
  valorUnitario: 1.2345,
  ipiPercent: 10,
  guiaOP: "2026-12-001",
} as unknown as RequestItem;

const req = {
  id: "PED-1",
  client: {
    ...emptyClient(),
    name: "Doce Ltda",
    nomeFantasia: "Doce",
    cnpj: "12345678000199",
    email: "x@doce.com; y@doce.com",
  },
  items: [item],
  pedido: {
    numeroPedido: "00012",
    guiaOP: "",
    dataEntrada: "2026-12-18",
    previsaoEntrega: "",
    viaFaturamento: "",
    tipoNota: "",
  },
} as unknown as PackagingRequest;

describe("Monday — pedidos (S1)", () => {
  test("nome do quadro é RAZÃO - MARCA em maiúsculas", () => {
    expect(pedidoBoardName(req.client)).toBe("DOCE LTDA - DOCE");
    expect(pedidoBoardName({ ...req.client, nomeFantasia: "" })).toBe("DOCE LTDA - DOCE LTDA");
  });

  test("valores do item: totais com IPI e sem campos vazios", () => {
    const cv = buildPedidoColumnValues(req, item);
    expect(cv[PEDIDO_COLS.totalProduto]).toBe("6172.5");
    expect(cv[PEDIDO_COLS.totalComIpi]).toBe("6789.75");
    expect(cv[PEDIDO_COLS.guiaOP]).toBe("2026-12-001");
    expect(cv).not.toHaveProperty(PEDIDO_COLS.entregaPrevista);
  });

  test("casa colunas pelo título e formata por tipo", () => {
    const ids = mapearColunas([
      { id: "c1", title: "Número do Pedido", type: "text" },
      { id: "c2", title: "Total c/ IPI", type: "numbers" },
      { id: "c3", title: "Total", type: "numbers" },
      { id: "c4", title: "E-mail", type: "email" },
      { id: "c5", title: "Saldo total", type: "numbers" },
    ]);
    const out = remapearColunas(buildPedidoColumnValues(req, item), ids);
    expect(out).toMatchObject({ c1: "00012", c2: "6789.75", c3: "6172.5" });
    expect(out.c4).toEqual({ email: "x@doce.com", text: "x@doce.com" });
    expect(out).not.toHaveProperty("c5");
  });

  test("número no formato brasileiro", () => {
    expect(toMondayNumber("5.000,50")).toBe("5000.5");
    expect(toMondayNumber("1,64")).toBe("1.64");
    expect(toMondayNumber("")).toBeUndefined();
  });

  test("itens sem quantidade confirmada bloqueiam o envio", () => {
    expect(itensSemQuantidade([{ ...item, quantidadeConfirmada: undefined }])).toEqual([
      "Item #1 (Cartucho 250ml)",
    ]);
    expect(itensSemQuantidade([item])).toEqual([]);
  });
});
