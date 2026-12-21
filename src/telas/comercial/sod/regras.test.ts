import { describe, expect, test } from "vitest";
import type { PackagingRequest, RequestItem } from "@/lib/s1/requests";
import {
  agruparPorCliente,
  aplicarIpiPadrao,
  chaveMes,
  duplicarNaLista,
  editavel,
  filtrarSolicitacoes,
  formatCores,
  indicadores,
  itemEmBranco,
  itemRepeticaoEmBranco,
  itensSemQuantidade,
  moverItem,
  parseCores,
  patchDoItem,
  somenteSod,
  validarItem,
  validarRepeticao,
} from "./regras";

const item = (patch: Partial<RequestItem> = {}): RequestItem => ({
  ...itemEmBranco(),
  nomeProduto: "Caixa",
  ...patch,
});

const sod = (patch: Partial<PackagingRequest> = {}): PackagingRequest => ({
  id: "SOD-AAAA-0001",
  createdAt: "2026-11-10T12:00:00.000Z",
  updatedAt: "2026-11-10T12:00:00.000Z",
  status: "Aguardando Análise",
  client: {
    name: "Cliente A",
    cnpj: "12.345.678/0001-90",
    address: "",
    representante: "Rep",
    condicaoPagamento: "",
    faturamento: "",
    estadoFaturamento: "",
    comissao: "",
  },
  items: [item()],
  ...patch,
});

describe("cores", () => {
  test("lê e escreve frente, frente e verso e sem impressão", () => {
    expect(parseCores("4x0")).toEqual({ side: "frente", n1: 4, n2: 0 });
    expect(parseCores("4x1")).toEqual({ side: "frente-verso", n1: 4, n2: 1 });
    expect(parseCores("Sem impressão")).toEqual({ side: "sem", n1: 0, n2: 0 });
    expect(formatCores("frente-verso", 4, 2)).toBe("4x2");
    expect(formatCores("frente", 2, 3)).toBe("2x0");
    expect(formatCores("sem", 4, 4)).toBe("Sem impressão");
  });
});

describe("validarItem (mesmas mensagens do S1)", () => {
  test("exige nome do produto", () => {
    expect(validarItem(item({ nomeProduto: " " }))).toBe("Informe o Nome do Produto.");
  });
  test("papel especial do cadastro (por nome) exige o detalhe — defeito corrigido", () => {
    expect(validarItem(item({ material: "Papel Especial 250g" }))).toMatch(/papel especial/);
    expect(
      validarItem(item({ material: "Papel Especial 250g", papelEspecialDetalhe: "Color Plus" })),
    ).toBeNull();
    expect(validarItem(item({ material: "Triplex 300g" }))).toBeNull();
  });
  test("hotstamping (fixo ou do cadastro) exige a cor", () => {
    expect(validarItem(item({ finishings: ["hot-dourado"] }))).toBe(
      "Informe a cor do Hotstamping.",
    );
    expect(validarItem(item({ finishings: ["novo:hotstamping:abc"] }))).toBe(
      "Informe a cor do Hotstamping.",
    );
    expect(validarItem(item({ finishings: ["hot-dourado"], hotstampingCor: "Ouro" }))).toBeNull();
  });
  test("cordão outros exige descrição", () => {
    expect(validarItem(item({ finishings: ["cordao-outros"] }))).toBe("Descreva o tipo de cordão.");
  });
});

describe("lista de embalagens", () => {
  test("duplicar insere a cópia logo abaixo, com novo id e '(Cópia)'", () => {
    const a = item({ nomeProduto: "A" });
    const b = item({ nomeProduto: "B" });
    const out = duplicarNaLista([a, b], a.itemId);
    expect(out.map((x) => x.nomeProduto)).toEqual(["A", "A (Cópia)", "B"]);
    expect(out[1]!.itemId).not.toBe(a.itemId);
  });
  test("mover reordena e devolve a mesma lista quando não muda", () => {
    const [a, b, c] = [
      item({ nomeProduto: "A" }),
      item({ nomeProduto: "B" }),
      item({ nomeProduto: "C" }),
    ];
    expect(moverItem([a, b, c], c.itemId, a.itemId).map((x) => x.nomeProduto)).toEqual([
      "C",
      "A",
      "B",
    ]);
    const l = [a, b];
    expect(moverItem(l, a.itemId, a.itemId)).toBe(l);
  });
  test("patch só com campos alterados, sem o responsável", () => {
    const a = item({ quantity: "500", responsavel: "Ariane" });
    const p = patchDoItem(a, { ...a, quantity: "1000", responsavel: "Júlio" });
    expect(p).toEqual({ quantity: "1000" });
  });
});

describe("histórico", () => {
  test("somenteSod tira F8 manual e pedidos, mantém registros antigos", () => {
    const l = [
      sod(),
      sod({ id: "F8-MAN-1", origemRegistro: "F8_MANUAL" }),
      sod({ id: "x", origemRegistro: "SOD" }),
    ];
    expect(somenteSod(l).map((r) => r.id)).toEqual(["SOD-AAAA-0001", "x"]);
  });
  test("busca por produto sem acento, CNPJ com 4+ dígitos e filtro de status", () => {
    const l = [
      sod({ items: [item({ nomeProduto: "Cartucho Pão" })] }),
      sod({
        id: "SOD-B",
        status: "Cancelado",
        client: { ...sod().client, cnpj: "99.999.999/0001-00" },
      }),
    ];
    expect(filtrarSolicitacoes(l, "pao", []).map((r) => r.id)).toEqual(["SOD-AAAA-0001"]);
    expect(filtrarSolicitacoes(l, "9999", []).map((r) => r.id)).toEqual(["SOD-B"]);
    expect(filtrarSolicitacoes(l, "", ["Cancelado"]).map((r) => r.id)).toEqual(["SOD-B"]);
  });
  test("agrupa por cliente com contadores e mais recente primeiro", () => {
    const g = agruparPorCliente([
      sod({ id: "1", status: "Em Orçamento", createdAt: "2026-10-01T00:00:00Z" }),
      sod({ id: "2", status: "Pedido Confirmado", createdAt: "2026-12-01T00:00:00Z" }),
    ]);
    expect(g).toHaveLength(1);
    expect(g[0]!.items.map((r) => r.id)).toEqual(["2", "1"]);
    expect(g[0]!.orcamento).toBe(1);
    expect(g[0]!.confirmadas).toBe(1);
  });
  test("indicadores contam finalizados, cancelados e designers", () => {
    const l = [
      sod({ status: "Finalizado", items: [item({ designerResponsavel: "Ana" })] }),
      sod({ status: "Cancelado" }),
      sod({ status: "Sem Retorno", createdAt: "2026-09-01T12:00:00Z" }),
    ];
    const st = indicadores(l, "all", "all");
    expect(st.finalizados).toBe(1);
    expect(st.cancelados).toBe(1);
    expect(st.semRetorno).toBe(1);
    expect(st.total).toBe(3);
    expect(indicadores(l, chaveMes("2026-09-01T12:00:00Z"), "all").total).toBe(1);
  });
  test("só Aguardando Análise é editável", () => {
    expect(editavel("Aguardando Análise")).toBe(true);
    expect(editavel("Em Orçamento")).toBe(false);
  });
});

describe("item de repetição", () => {
  const rep = (p: Partial<RequestItem>) => ({ ...itemRepeticaoEmBranco(), ...p });
  test("não exige o número do pedido (campo bloqueado) — defeito corrigido", () => {
    expect(
      validarRepeticao("Cliente", [
        rep({ nomeProduto: "X", codigoItem: "C1", quantidadeConfirmada: 10 }),
      ]),
    ).toBeNull();
  });
  test("mesma ordem de validação do S1", () => {
    expect(validarRepeticao(" ", [])).toBe("Informe o cliente.");
    expect(validarRepeticao("C", [])).toBe("Adicione ao menos um item.");
    expect(validarRepeticao("C", [rep({ nomeProduto: "X", codigoItem: "C1" })])).toMatch(
      /Quantidade maior que zero para: Item #1 \(X\)/,
    );
    expect(validarRepeticao("C", [rep({ nomeProduto: "X", quantidadeConfirmada: 1 })])).toMatch(
      /Código do Item/,
    );
    expect(validarRepeticao("C", [rep({ codigoItem: "C1", quantidadeConfirmada: 1 })])).toBe(
      "Informe o Nome do Produto de cada item.",
    );
  });
  test("itens sem quantidade e IPI padrão só nos itens sem IPI", () => {
    expect(itensSemQuantidade([rep({ codigoItem: "C9" })])).toEqual(["Item #1 (C9)"]);
    const out = aplicarIpiPadrao([rep({ ipiPercent: 5 }), rep({})], 10);
    expect(out.map((i) => i.ipiPercent)).toEqual([5, 10]);
    expect(aplicarIpiPadrao(out, undefined)).toBe(out);
  });
});
