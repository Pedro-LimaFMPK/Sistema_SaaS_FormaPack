import { describe, expect, test } from "vitest";
import type { PackagingRequest } from "@/lib/s1/requests";
import {
  SEM_MOTIVO,
  SEM_REPRESENTANTE,
  carteiraPorRepresentante,
  contaKpis,
  contaSkus,
  curvaAbc,
  faturamento,
  filtrarContas,
  funilPorRepresentante,
  insumosLeadTime,
  isF8Pendente,
  listarRepresentantes,
  montarContas,
  montarFunil,
  montarRadar,
  montarRepiques,
  precoVsCusto,
  type ClienteRow,
  type OrcamentoResumo,
} from "./contas";

/* Porte dos testes do MVP Hub Comercial (S1 src/lib/hub-comercial.test.ts), mais as regras novas. */

const NOW = new Date("2026-12-21T12:00:00Z").getTime();
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const item = (nome: string, extra: Record<string, unknown> = {}) => ({
  itemId: `i-${nome}`,
  modelId: "cartucho-reto",
  nomeProduto: nome,
  width: 50,
  height: 120,
  length: 30,
  material: "",
  gramatura: "",
  finishings: [],
  ...extra,
});
function req(id: string, patch: Record<string, unknown>): PackagingRequest {
  return {
    id,
    status: "Em Orçamento",
    createdAt: daysAgo(30),
    updatedAt: daysAgo(1),
    origemRegistro: "SOD",
    client: {
      name: "LIPSON LTDA",
      nomeFantasia: "Boca Rosa",
      cnpj: "11.111.111/0001-11",
      representante: "Sara",
    },
    items: [item("Batom")],
    ...patch,
  } as unknown as PackagingRequest;
}
const rep = (nome: string) => ({ id: nome.toLowerCase(), nome });
const clientes: ClienteRow[] = [
  {
    id: "1",
    razao_social: "LIPSON LTDA",
    nome_fantasia: "Boca Rosa",
    documento: "11111111000111",
    representantes: rep("Formapack"),
    comissao_pct: 3,
    alerta_operacional: "Cliente paga o papel direto ao fornecedor",
  },
  {
    id: "2",
    razao_social: "INTERCOS SA",
    nome_fantasia: "BOCA ROSA ",
    documento: "22222222000122",
    representantes: rep("Formapack"),
  },
  {
    id: "3",
    razao_social: "OUTRA EMPRESA",
    nome_fantasia: "",
    documento: "33333333000133",
    representantes: rep("Goffredo"),
  },
];

describe("contas por marca (MVP Hub Comercial)", () => {
  test("razões sociais com o mesmo Nome Fantasia ficam em uma única marca", () => {
    const contas = montarContas(clientes, [req("SOD-A", {})]);
    expect(contas).toHaveLength(2);
    const boca = contas.find((b) => b.key === "BOCA ROSA")!;
    expect(boca.clientes).toHaveLength(2);
    expect(boca.cnpjDigits).toHaveLength(2);
    expect(boca.sods).toBe(1);
    expect(boca.representante).toBe("Formapack");
    expect(boca.alertas).toEqual(["Cliente paga o papel direto ao fornecedor"]);
    expect(contas.find((b) => b.key === "OUTRA EMPRESA")!.clientes).toHaveLength(1);
  });

  test("cliente arquivado não entra na conta", () => {
    const contas = montarContas([{ ...clientes[2]!, arquivado: true }], []);
    expect(contas).toHaveLength(0);
  });

  test("busca encontra a marca por produto, faca, CNPJ e filtra por representante", () => {
    const r = req("SOD-A", {
      items: [
        item("Batom Matte", {
          engineering: { components: [{ id: "c", nome: "Principal", codigoFaca: "FC-1234" }] },
        }),
      ],
    });
    const contas = montarContas(clientes, [r]);
    expect(filtrarContas(contas, "batom matte", "").map((b) => b.key)).toEqual(["BOCA ROSA"]);
    expect(filtrarContas(contas, "fc-1234", "").map((b) => b.key)).toEqual(["BOCA ROSA"]);
    expect(filtrarContas(contas, "22.222.222", "").map((b) => b.key)).toEqual(["BOCA ROSA"]);
    expect(filtrarContas(contas, "", "GOFFREDO").map((b) => b.key)).toEqual(["OUTRA EMPRESA"]);
    // "Sara" no texto da S.O.D. conta como Formapack (D-028).
    expect(filtrarContas(contas, "", "FORMAPACK").map((b) => b.key)).toEqual(["BOCA ROSA"]);
  });

  test("conta sem representante aparece no filtro 'sem representante'", () => {
    const contas = montarContas([{ id: "9", razao_social: "X", nome_fantasia: "X" }], []);
    expect(filtrarContas(contas, "", SEM_REPRESENTANTE)).toHaveLength(1);
  });

  test("lista de representantes junta cadastro ativo e nomes das contas, sem repetir apelidos", () => {
    const contas = montarContas(clientes, [req("SOD-A", {})]);
    const lista = listarRepresentantes(contas, [
      { nome: "Domenico", ativo: true },
      { nome: "Inativo", ativo: false },
    ]);
    expect(lista.map((r) => r.label)).toEqual(["Domenico", "Formapack", "Goffredo"]);
  });

  test("KPIs somam SODs em orçamento, artes pendentes e volume de pedidos não cancelados", () => {
    const contas = montarContas(clientes, [
      req("SOD-A", {}),
      req("SOD-B", { status: "Finalizado" }),
      req("SOD-C", {
        status: "Finalizado",
        f8: { componentes: [], forms: {}, statusF8: "Aprovado (Liberado produção)" },
      }),
      req("PED-1", {
        status: "Pedido Confirmado",
        origemRegistro: "PEDIDO",
        pedido: { numeroPedido: "100", subtotalSemIpi: 1200, valorTotalPedido: 1308 },
      }),
      req("PED-2", {
        status: "Pedido Confirmado",
        origemRegistro: "PEDIDO",
        pedido: {
          numeroPedido: "101",
          subtotalSemIpi: 500,
          valorTotalPedido: 545,
          statusPedido: "Cancelado",
        },
      }),
    ]);
    const k = contaKpis(contas);
    expect(k.marcas).toBe(2);
    expect(k.sodsEmOrcamento).toBe(1);
    expect(k.f8Pendentes).toBe(1);
    expect(k.subtotalSemIpi).toBe(1200);
    expect(k.totalComIpi).toBe(1308);
  });

  test("F8 aprovada não conta como arte pendente, mesmo com link de aprovação antigo em aberto", () => {
    const r = req("SOD-C", {
      status: "Finalizado",
      f8: { componentes: [], forms: {}, statusF8: "Aprovado (Liberado produção)" },
    });
    expect(isF8Pendente(r, { "SOD-C": { status: "pendente" } })).toBe(false);
  });

  test("Catálogo de SKUs usa a faca e o substrato da F8 antes da SOD", () => {
    const r = req("SOD-A", {
      status: "Finalizado",
      items: [
        item("Batom", {
          engineering: {
            components: [
              { id: "c", nome: "Principal", codigoFaca: "FC-1", substratoNome: "Triplex 300g" },
            ],
          },
        }),
      ],
      f8: {
        componentes: [],
        statusF8: "Aguardando Fechamento",
        forms: {
          "i-Batom::Principal": {
            codigoFaca: "FC-9",
            faca_existente: true,
            substratoReal: "Supremo 350g",
            revisoes: [{ num: "REV 02" }],
          },
        },
      },
    });
    const [row] = contaSkus(montarContas(clientes, [r])[0]!);
    expect(row!.codigoFaca).toBe("FC-9");
    expect(row!.facaExistente).toBe(true);
    expect(row!.substrato).toBe("Supremo 350g");
    expect(row!.revisao).toBe("REV 02");
    expect(row!.dimensoes).toBe("50 × 120 × 30");
  });
});

describe("radar de pendências", () => {
  test("arte só entra depois de 48 h; proposta e S.O.D. paradas acima de X dias", () => {
    const contas = montarContas(clientes, [
      req("F8-NOVA", { status: "Finalizado", origemRegistro: "F8_MANUAL" }),
      req("F8-VELHA", { status: "Finalizado", origemRegistro: "F8_MANUAL" }),
      req("SOD-PROP", { updatedAt: daysAgo(9) }),
      req("SOD-PARADA", { updatedAt: daysAgo(7) }),
      req("SOD-RECENTE", { updatedAt: daysAgo(2) }),
    ]);
    const aprov = {
      "F8-NOVA": { status: "pendente", created_at: daysAgo(1) },
      "F8-VELHA": { status: "pendente", created_at: daysAgo(3) },
    };
    const orcamentos = [
      { requestId: "SOD-PROP", itemId: "i-Batom", atualizadoEm: daysAgo(8) },
    ] as OrcamentoResumo[];
    const radar = montarRadar(contas, aprov, { orcamentos, diasProposta: 5, now: NOW });
    expect(radar.map((x) => [x.tipo, x.requestId, x.dias])).toEqual([
      ["arte", "F8-VELHA", 3],
      ["proposta", "SOD-PROP", 8],
      ["sod", "SOD-PARADA", 7],
    ]);
  });

  test("lead time longo pelo substrato/acabamento do item ou pelo prazo do cadastro", () => {
    expect(insumosLeadTime(item("Caixa", { material: "parana-1-9mm-rigida" }) as never)).toEqual([
      "Cartão Paraná",
    ]);
    expect(
      insumosLeadTime(
        item("Sacola", { finishings: ["novo:estruturais:Cordão Gorgurão"] }) as never,
      ),
    ).toEqual(["Fita Gorgurão"]);
    expect(
      insumosLeadTime(item("Caixa", { papelEspecialDetalhe: "Color Plus Marfim" }) as never, [
        { nome: "Color Plus", dias: 20 },
        { nome: "Triplex", dias: 3 },
      ]),
    ).toEqual(["Color Plus (20 dias)"]);
    expect(insumosLeadTime(item("Caixa", { material: "triplex-220" }) as never)).toEqual([]);
  });

  test("radar de lead time ignora pedido em produção e S.O.D. perdida", () => {
    const comParana = [item("Caixa", { material: "parana-1-9mm-rigida" })];
    const contas = montarContas(clientes, [
      req("SOD-1", { items: comParana }),
      req("SOD-2", { items: comParana, status: "Cancelado" }),
      req("PED-1", {
        items: comParana,
        pedido: { numeroPedido: "7", statusPedido: "Em Produção" },
      }),
      req("PED-2", { items: comParana, pedido: { numeroPedido: "8" } }),
    ]);
    const lead = montarRadar(contas, {}, { now: NOW }).filter((x) => x.tipo === "leadtime");
    expect(lead.map((x) => x.requestId).sort()).toEqual(["PED-2", "SOD-1"]);
    expect(lead.find((x) => x.requestId === "PED-2")!.pedido).toBe("8");
  });
});

describe("repique", () => {
  test("SKU sem novo pedido há mais de 60/90 dias, pelo pedido mais recente", () => {
    const ped = (id: string, dias: number, produto: string) =>
      req(id, {
        items: [item(produto)],
        pedido: { numeroPedido: id, dataEntrada: daysAgo(dias).slice(0, 10) },
      });
    const contas = montarContas(clientes, [
      ped("P1", 200, "Batom"),
      ped("P2", 70, "Batom"),
      ped("P3", 120, "Gloss"),
      ped("P4", 10, "Base"),
    ]);
    const rep = montarRepiques(contas, NOW);
    expect(rep.map((r) => [r.produto, r.numeroPedido, r.faixa])).toEqual([
      ["Batom", "P2", 60],
      ["Gloss", "P3", 90],
    ]);
  });
});

describe("funil", () => {
  const regs = () => [
    req("D1", { status: "Aguardando Análise" }),
    req("O1", { status: "Em Orçamento" }),
    req("O2", { status: "Em Orçamento" }),
    req("F1", {
      status: "Finalizado",
      f8: { componentes: [], forms: {}, statusF8: "Em Pré-Impressão" },
    }),
    req("P1", {
      status: "Pedido Confirmado",
      pedido: { numeroPedido: "1", subtotalSemIpi: 1000, valorTotalPedido: 1100 },
    }),
    req("L1", { status: "Cancelado", motivoPerda: "Preço" }),
    req("L2", { status: "Sem Retorno" }),
    req("R1", {
      origemRegistro: "PEDIDO",
      semSod: true,
      pedido: { numeroPedido: "2", subtotalSemIpi: 500 },
    }),
  ];
  test("uma etapa por registro, conversão só das S.O.D. e motivos de perda", () => {
    const orcamentos = [
      { requestId: "O2", itemId: "i-Batom", precoTotal: 800, atualizadoEm: daysAgo(1) },
    ] as OrcamentoResumo[];
    const f = montarFunil(regs(), {}, orcamentos);
    expect(f.etapas).toEqual({
      desenvolvimento: 1,
      orcamento: 1,
      proposta: 1,
      arte: 1,
      pedido: 2,
      perdida: 2,
    });
    expect(f.valorPropostas).toBe(800);
    expect(f.valorPedidos).toBe(1500);
    expect(f.conversao).toBeCloseTo(1 / 3);
    expect(f.motivos).toEqual([
      { motivo: SEM_MOTIVO, total: 1 },
      { motivo: "Preço", total: 1 },
    ]);
    expect(f.semMotivo.map((r) => r.id)).toEqual(["L2"]);
  });

  test("funil por representante usa o representante do cliente", () => {
    const lista = funilPorRepresentante(
      [
        req("A", { client: { name: "A", representante: "Plaza" } }),
        req("B", { client: { name: "B", representante: "Rodrigo Plaza" } }),
        req("C", { client: { name: "C", representante: "" } }),
      ],
      {},
    );
    expect(lista.map((l) => [l.representante, l.funil.etapas.orcamento])).toEqual([
      ["Rodrigo Plaza", 2],
      ["Sem representante", 1],
    ]);
  });
});

describe("faturamento, curva ABC, preço × custo e carteira", () => {
  const pedido = (id: string, sem: number, extra: Record<string, unknown> = {}, cli?: object) =>
    req(id, {
      ...(cli ? { client: cli } : {}),
      items: [item("Batom", { quantidadeConfirmada: 1000, valorUnitario: sem / 1000 })],
      pedido: {
        numeroPedido: id,
        dataEntrada: "2026-12-10",
        subtotalSemIpi: sem,
        valorTotalPedido: sem * 1.1,
        ...extra,
      },
    });

  test("faturamento com e sem IPI, ticket, entradas e saldo a faturar", () => {
    const f = faturamento(
      [
        pedido("1", 1000, { valorEntrada: 300 }),
        pedido("2", 2000, { statusPedido: "Faturado / Entregue" }),
        pedido("3", 900, { statusPedido: "Cancelado" }),
        pedido("4", 500, { dataEntrada: "2025-01-01" }),
      ],
      "2026-01-01",
    );
    expect(f.pedidos).toBe(2);
    expect(f.subtotalSemIpi).toBe(3000);
    expect(f.totalComIpi).toBeCloseTo(3300);
    expect(f.ticketMedio).toBe(1500);
    expect(f.entradas).toBe(300);
    expect(f.pedidosComEntrada).toBe(1);
    expect(f.saldoAFaturar).toBeCloseTo(800);
  });

  test("curva ABC por faturamento acumulado", () => {
    const outra = { name: "Y", nomeFantasia: "Marca Y", representante: "" };
    const terceira = { name: "Z", nomeFantasia: "Marca Z", representante: "" };
    const contas = montarContas(
      [],
      [pedido("1", 8500), pedido("2", 1000, {}, outra), pedido("3", 500, {}, terceira)],
    );
    expect(curvaAbc(contas).map((l) => [l.conta.key, l.classe])).toEqual([
      ["BOCA ROSA", "A"],
      ["MARCA Y", "B"],
      ["MARCA Z", "C"],
    ]);
  });

  test("preço do último pedido × custo unitário do orçamento salvo", () => {
    const contas = montarContas(clientes, [pedido("1", 2000)]);
    const orc = [
      {
        requestId: "1",
        itemId: "i-Batom",
        quantidades: [1000],
        precoUnitario: 2.2,
        precoTotal: 2200,
        custoIndustrial: 1500,
        atualizadoEm: "2026-06-01T00:00:00Z",
      },
    ];
    const [l] = precoVsCusto(contas, orc, NOW);
    expect(l!.precoUnitario).toBe(2);
    expect(l!.custoUnitario).toBe(1.5);
    expect(l!.margem).toBeCloseTo(0.25);
    expect(l!.custoAntigo).toBe(true);
  });

  test("carteira por representante: comissão do cliente ou padrão e meta do mês", () => {
    const contas = montarContas(clientes, [
      pedido(
        "1",
        1000,
        {},
        {
          name: "LIPSON LTDA",
          nomeFantasia: "Boca Rosa",
          representante: "Formapack",
          comissao: "3",
        },
      ),
      pedido(
        "2",
        2000,
        {},
        { name: "OUTRA", nomeFantasia: "Outra", representante: "Goffredo", comissao: "0" },
      ),
    ]);
    const cadastro = [
      { id: "g", nome: "Goffredo", comissao_padrao_pct: 5, meta_mensal: 4000, ativo: true },
      { id: "d", nome: "Domenico", comissao_padrao_pct: 2, meta_mensal: null, ativo: true },
    ];
    const c = carteiraPorRepresentante(contas, cadastro, [], { mes: "2026-12" });
    const gof = c.find((x) => x.representante === "Goffredo")!;
    expect(gof.vendidoSemIpi).toBe(2000);
    expect(gof.comissaoPrevista).toBeCloseTo(100);
    expect(gof.atingimento).toBeCloseTo(0.5);
    const fp = c.find((x) => x.representante === "Formapack")!;
    expect(fp.comissaoPrevista).toBeCloseTo(30);
    expect(c.find((x) => x.representante === "Domenico")!.pedidos).toBe(0);
  });
});
