import { describe, expect, it } from "vitest";
import {
  FORM_VAZIO,
  LOGISTICA_STATUSES,
  STATUS_EM_ROTA,
  STATUS_LIBERADO_LOGISTICA,
  STATUS_NF_ASSINADA,
  STATUS_PREVISAO,
  acharPorNf,
  caminhoCanhoto,
  entregasEmRota,
  filtrarMontagem,
  formDaSolicitacao,
  kardexProduto,
  normalizarStatus,
  payloadSolicitacao,
  resumoAvaliacoes,
  segmentosDisponiveis,
  selLabel,
  selRange,
  statusLabel,
  urgencyLabel,
  type Produto,
  type RomaneioKardex,
  type SolicitacaoEntrega,
} from "./logistica";

const agora = new Date(2026, 11, 16, 10); // quarta-feira, 16/12/2026

function sol(p: Partial<SolicitacaoEntrega>): SolicitacaoEntrega {
  return {
    id: p.id ?? "1",
    client_name: "Cliente",
    status: STATUS_PREVISAO,
    created_at: "2026-12-01T00:00:00Z",
    ...p,
  } as SolicitacaoEntrega;
}

describe("status unificado", () => {
  it('converte "Em Trânsito" em "Em Rota"', () => {
    expect(normalizarStatus("Em Trânsito")).toBe(STATUS_EM_ROTA);
    expect(normalizarStatus(" Em Rota ")).toBe(STATUS_EM_ROTA);
    expect(normalizarStatus(null)).toBe("");
  });
  it("não oferece mais Em Trânsito no formulário", () => {
    expect(LOGISTICA_STATUSES).not.toContain("Em Trânsito");
    expect(LOGISTICA_STATUSES).toContain(STATUS_EM_ROTA);
  });
  it("rótulos do S2", () => {
    expect(statusLabel(STATUS_PREVISAO)).toBe("Entrega Programada");
    expect(statusLabel("Em Trânsito")).toBe("Em Rota");
    expect(statusLabel("Entregue")).toBe("Finalizado");
    expect(statusLabel("Outro")).toBe("Outro");
  });
  it("entregas em rota incluem registros antigos Em Trânsito", () => {
    const l = [
      sol({ id: "a", status: "Em Trânsito", delivery_date: "2026-12-20" }),
      sol({ id: "b", status: STATUS_EM_ROTA, delivery_date: "2026-12-18" }),
      sol({ id: "c", status: STATUS_NF_ASSINADA }),
    ];
    expect(entregasEmRota(l).map((s) => s.id)).toEqual(["b", "a"]);
  });
});

describe("datas", () => {
  it("urgência", () => {
    expect(urgencyLabel("2026-12-15", agora)).toBe("Atrasado");
    expect(urgencyLabel("2026-12-16", agora)).toBe("Hoje");
    expect(urgencyLabel("2026-12-17", agora)).toBe("Amanhã");
    expect(urgencyLabel("2026-12-20", agora)).toBe("Em 4 dias");
    expect(urgencyLabel("2026-12-30", agora)).toBeNull();
    expect(urgencyLabel(null, agora)).toBeNull();
  });
  it("atalhos de período", () => {
    expect(selRange({ kind: "today" }, agora)).toEqual({ from: "2026-12-16", to: "2026-12-16" });
    expect(selRange({ kind: "tomorrow" }, agora)).toEqual({ from: "2026-12-17", to: "2026-12-17" });
    expect(selRange({ kind: "next7" }, agora)).toEqual({ from: "2026-12-16", to: "2026-12-22" });
    expect(selRange({ kind: "weekday", idx: 1 }, agora)).toEqual({
      from: "2026-12-21",
      to: "2026-12-21",
    });
    expect(selLabel({ kind: "weekday", idx: 5 })).toBe("Sexta");
  });
});

describe("listas", () => {
  it("montagem mostra só liberadas para logística, com busca", () => {
    const l = [
      sol({ id: "a", status: STATUS_LIBERADO_LOGISTICA, client_name: "Acme" }),
      sol({ id: "b", status: STATUS_LIBERADO_LOGISTICA, client_name: "Beta", city: "Campinas" }),
      sol({ id: "c", status: STATUS_PREVISAO, client_name: "Acme" }),
    ];
    expect(filtrarMontagem(l, "").map((s) => s.id)).toEqual(["a", "b"]);
    expect(filtrarMontagem(l, "campinas").map((s) => s.id)).toEqual(["b"]);
  });
  it("bipe acha por NF ou pedido", () => {
    const l = [sol({ id: "a", invoice_number: "123" }), sol({ id: "b", order_code: "P-9" })];
    expect(acharPorNf(l, " 123 ")?.id).toBe("a");
    expect(acharPorNf(l, "P-9")?.id).toBe("b");
    expect(acharPorNf(l, "")).toBeNull();
    expect(acharPorNf(l, "999")).toBeNull();
  });
  it("segmentos sem repetição", () => {
    const l = [sol({ cargo_segment: "Farma" }), sol({ cargo_segment: "Food" })];
    expect(segmentosDisponiveis(l, ["Cosméticos"], "Outro")).toEqual([
      "Food",
      "Geral",
      "Farma",
      "Cosméticos",
      "Outro",
    ]);
  });
  it("caminho do canhoto sem caracteres perigosos", () => {
    expect(caminhoCanhoto("foto 1/../x.jpg", "55", 1)).toBe("canhotos/55/1-foto_1_.._x.jpg");
    expect(caminhoCanhoto("a.png", "", 2)).toBe("canhotos/sem-nf/2-a.png");
  });
});

describe("formulário da solicitação", () => {
  it("exige cliente e dados da transportadora", () => {
    expect(payloadSolicitacao(FORM_VAZIO)).toEqual({ ok: false, erro: "Informe o cliente." });
    const t = { ...FORM_VAZIO, client_name: "X", transport_type: "Transportadora" };
    expect(payloadSolicitacao(t).ok).toBe(false);
    const ok = payloadSolicitacao({ ...t, carrier: "Tr", carrier_cnpj: "1", volumes: "3" });
    expect(ok.ok && ok.payload.volumes).toBe(3);
  });
  it("transporte interno limpa transportadora e normaliza status", () => {
    const r = payloadSolicitacao({
      ...FORM_VAZIO,
      client_name: " X ",
      carrier: "Tr",
      status: "Em Trânsito",
    });
    expect(r.ok && r.payload).toMatchObject({
      client_name: "X",
      carrier: null,
      status: STATUS_EM_ROTA,
    });
  });
  it("carrega horário fixo antigo como específico", () => {
    const r = formDaSolicitacao(
      sol({ delivery_window: "Horário Fixo (14:00)", invoice_number: "1", status: "Em Trânsito" }),
    );
    expect(r.horaFixa).toBe("14:00");
    expect(r.nfEmitida).toBe(true);
    expect(r.form.delivery_window).toBe("Horário Específico (14:00)");
    expect(r.form.status).toBe(STATUS_EM_ROTA);
  });
});

describe("Kardex", () => {
  const produto: Produto = {
    id: "p1",
    sku: "S",
    name: "Caixa A",
    description: null,
    unit: "un",
    default_box_qty: null,
  };
  const rom = (
    id: string,
    data: string,
    nf: string,
    itens: [number, number, string?][],
  ): RomaneioKardex => ({
    id,
    number: `R${id}`,
    issue_date: data,
    receiver_name: "Cli",
    invoice_number: nf,
    delivery_receipt_items: itens.map(([q, f, pid], i) => ({
      id: `${id}-${i}`,
      receipt_id: id,
      item_name: pid ? "outro nome" : "caixa a",
      quantity: q,
      invoiced_quantity: f,
      product_id: pid ?? null,
    })),
  });
  it("entrada na primeira aparição da NF e retiradas com saldo", () => {
    const k = kardexProduto(produto, [
      rom("2", "2026-12-02", "100", [[30, 100]]),
      rom("1", "2026-12-01", "100", [[50, 100, "p1"]]),
      rom("3", "2026-12-03", "200", [[10, 40]]),
    ]);
    expect(k.totalFaturado).toBe(140);
    expect(k.totalRetirado).toBe(90);
    expect(k.saldo).toBe(50);
    expect(k.movimentos[0]).toMatchObject({ tipo: "retirada", documento: "R3", saldo: 30 });
    expect(k.movimentos.at(-1)).toMatchObject({
      tipo: "entrada",
      documento: "NF 100",
      quantidade: 100,
    });
  });
});

describe("avaliações", () => {
  it("média por fornecedor", () => {
    const a = [
      { id: "1", supplier_id: "f", document_id: null, rating: 5, comment: null, created_at: "" },
      { id: "2", supplier_id: "f", document_id: null, rating: 3, comment: null, created_at: "" },
      { id: "3", supplier_id: "g", document_id: null, rating: 1, comment: null, created_at: "" },
    ];
    expect(resumoAvaliacoes("f", a).media).toBe(4);
    expect(resumoAvaliacoes("x", a).media).toBeNull();
  });
});
