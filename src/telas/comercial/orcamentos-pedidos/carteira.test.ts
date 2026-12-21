import { describe, expect, test } from "vitest";
import { STATUSES, type PackagingRequest } from "@/lib/s1/requests";
import { calcularMetricas, linhasOrcamentos, valorDoPedido } from "./carteira";

const item = (itemId: string, extra: Record<string, unknown> = {}) =>
  ({
    itemId,
    nomeProduto: `Caixa ${itemId}`,
    engineering: { concluida: true },
    ...extra,
  }) as unknown as PackagingRequest["items"][number];

const req = (id: string, extra: Partial<PackagingRequest> = {}): PackagingRequest =>
  ({
    id,
    createdAt: "2026-11-10T12:00:00Z",
    updatedAt: "2026-11-11T12:00:00Z",
    status: "Em Orçamento",
    client: { name: "X", cnpj: "", codigoCliente: "" },
    items: [item("a")],
    ...extra,
  }) as PackagingRequest;

const pedido = (numero: string, valor: number, extra: Record<string, unknown> = {}) =>
  ({
    numeroPedido: numero,
    guiaOP: "",
    dataEntrada: "2026-11-20",
    previsaoEntrega: "",
    viaFaturamento: "",
    tipoNota: "",
    valorTotalPedido: valor,
    ...extra,
  }) as PackagingRequest["pedido"];

describe("valor e métricas", () => {
  test("valor do pedido sem total gravado soma itens com IPI", () => {
    const r = req("r", {
      items: [item("a", { quantidadeConfirmada: 100, valorUnitario: 2, ipiPercent: 10 })],
      pedido: pedido("1", undefined as never),
    });
    expect(valorDoPedido(r)).toBeCloseTo(220);
  });

  test("conversão, ticket médio, meses e orçamentos salvos", () => {
    const requests = [
      req("r1", { pedido: pedido("1", 1000), status: "Pedido Confirmado" }),
      req("r2", {
        pedido: pedido("2", 3000, { dataEntrada: "2026-12-02" }),
        status: "Pedido Confirmado",
      }),
      req("r3", { status: "Sem Retorno" }),
      req("r4", { status: "Cancelado" }),
      req("r5", { status: "Em Orçamento", items: [item("a"), item("b", { engineering: {} })] }),
      req("antiga", { createdAt: "2025-01-01T00:00:00Z", status: "Sem Retorno" }),
    ];
    const salvos = [
      {
        requestId: "r5",
        itemId: "a",
        quantidades: [1000],
        precoUnitario: 1,
        precoTotal: 1000,
        custoIndustrial: 600,
        criadoEm: "",
        atualizadoEm: "",
      },
    ];
    const m = calcularMetricas(requests, salvos, "2026-01-01", STATUSES);
    expect(m.sods).toBe(5);
    expect(m.pedidos).toBe(2);
    expect(m.valorPedidos).toBe(4000);
    expect(m.ticketMedio).toBe(2000);
    expect(m.conversao).toBeCloseTo(0.5);
    expect(m.porMes).toEqual([
      { mes: "2026-11", pedidos: 1, valor: 1000 },
      { mes: "2026-12", pedidos: 1, valor: 3000 },
    ]);
    expect(m.orcamentosSalvos).toBe(1);
    expect(m.itensSemOrcamento).toBe(4);
    expect(m.porStatus.find((s) => s.status === "Sem Retorno")?.total).toBe(1);
  });

  test("lista de orçamentos só traz itens com ficha técnica", () => {
    const linhas = linhasOrcamentos(
      [req("r", { items: [item("a"), item("b", { engineering: {} })] })],
      [],
    );
    expect(linhas.map((l) => l.item.itemId)).toEqual(["a"]);
    expect(linhas[0]!.produto).toBe("Caixa a");
  });
});
