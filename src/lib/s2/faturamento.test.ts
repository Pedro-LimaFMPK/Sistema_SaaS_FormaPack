import { describe, expect, it } from "vitest";
import {
  CATEGORIA_PRESTACAO_SERVICOS,
  CATEGORIA_REMESSA_ESTOQUE,
  CATEGORIA_VENDA_FATURAMENTO,
  CATEGORIA_VENDA_SEM_COBRANCA,
  buildNotaDuplicadaMessage,
  calcularValoresNota,
  classifyCategoriaOperacao,
  compareNumeroNf,
  findNotaDuplicada,
  isNotaDuplicada,
  getMonthWeeklySummary,
  getQuickToggleAction,
  isNotaFaturada,
  maskDateBR,
  matchesNotaFilter,
  matchesNotaPeriod,
  matchesNotaSearch,
  matchesNumeroNfFilter,
  matchesTipoNotaFilter,
  normalizeEmpresaEmissora,
  normalizarNumeroNf,
  limparCnpjDoNomeCliente,
  resolveClienteNome,
  parseDateBRToIso,
  parseNumeroNfInt,
  resolveNomeImposto,
  summarizeCanceladas,
  summarizeFaturamento,
  summarizePorCategoria,
  FATURAMENTO_COLUNAS_SOB_DEMANDA,
  FATURAMENTO_LISTA_COLUNAS,
  type FaturamentoNota,
} from "./faturamento";

function makeNota(overrides: Partial<FaturamentoNota> = {}): FaturamentoNota {
  return {
    id: "nota-1",
    numero_nf: "1001",
    tipo_nota: "Produto",
    status_nota: "Autorizada",
    categoria_operacao: "Venda / Faturamento",
    cfop: "5102",
    empresa_emissora: "FORMA PACK",
    cnpj_emissor: "00000000000191",
    regime_tributario: "Lucro Presumido",
    cliente_nome: "CLIENTE TESTE",
    cliente_cnpj: "11111111000191",
    data_emissao: "2026-11-10",
    data_vencimento: "2026-12-10",
    valor_produtos_servicos: 1000,
    valor_icms: 120,
    valor_icms_st: 0,
    valor_ipi: 0,
    valor_pis: 16.5,
    valor_cofins: 76,
    valor_iss: 0,
    valor_ibs: 0,
    valor_cbs: 0,
    valor_is: 0,
    total_impostos: 212.5,
    valor_total_nf: 1000,
    valor_liquido: 787.5,
    criado_em: "2026-11-10T12:00:00Z",
    updated_at: "2026-11-10T12:00:00Z",
    serie: "1",
    chave_acesso: null,
    protocolo: null,
    protocolo_autorizacao: null,
    nome_imposto: null,
    justificativa_cancelamento: null,
    observacoes_adicionais: null,
    data_cancelamento: null,
    pdf_path: null,
    pdf_name: null,
    pdf_url: null,
    xml_path: null,
    xml_name: null,
    xml_url: null,
    xml_hash: null,
    xml_cancelamento_url: null,
    cartas_correcao: [],
    dados_especiais: false,
    segmento_obs: null,
    banco_id: null,
    ...overrides,
  };
}

describe("padronização dos números e nomes das notas", () => {
  it.each([
    ["0001498", "1498"],
    ["0001501", "1501"],
    ["1500", "1500"],
    ["0000", "0"],
    [" 0001499 ", "1499"],
  ])("normaliza o número %s para %s sem deixá-lo vazio", (entrada, esperado) =>
    expect(normalizarNumeroNf(entrada!)).toBe(esperado),
  );

  it("remove só o CNPJ entre parênteses no final, mantendo outros trechos do nome", () => {
    expect(limparCnpjDoNomeCliente("TEMAKI MOOCA LTDA (66.413.123/0001-45)")).toBe(
      "TEMAKI MOOCA LTDA",
    );
    expect(limparCnpjDoNomeCliente("TEMAKI MOOCA LTDA (66413123000145)")).toBe("TEMAKI MOOCA LTDA");
    expect(limparCnpjDoNomeCliente("TEMAKI (MOOCA) LTDA")).toBe("TEMAKI (MOOCA) LTDA");
    expect(limparCnpjDoNomeCliente("TEMAKI (66.413.123/0001-45) FILIAL")).toBe(
      "TEMAKI (66.413.123/0001-45) FILIAL",
    );
    expect(limparCnpjDoNomeCliente("TEMAKI (123.456.789-09)")).toBe("TEMAKI (123.456.789-09)");
  });

  it("limpa o nome exibido tanto da nota quanto do cadastro sem alterar seu CNPJ", () => {
    const nota = makeNota({
      cliente_nome: "TEMAKI MOOCA LTDA (66.413.123/0001-45)",
      cliente_cnpj: "66413123000145",
    });
    expect(resolveClienteNome(nota, new Map())).toEqual({
      nome: "TEMAKI MOOCA LTDA",
      matchedClient: false,
    });
    expect(
      resolveClienteNome(
        nota,
        new Map([["66413123000145", "TEMAKI MOOCA LTDA (66.413.123/0001-45)"]]),
      ),
    ).toEqual({ nome: "TEMAKI MOOCA LTDA", matchedClient: true });
    expect(nota.cliente_cnpj).toBe("66413123000145");
  });
});

describe("regras de cálculo e classificação de faturamento", () => {
  it("exclui Serviço e Produto cancelados dos totais de bruto, impostos e líquido", () => {
    const canceladas = [
      makeNota({ tipo_nota: "Serviço", status_nota: "Cancelada" }),
      makeNota({ tipo_nota: "Produto", status_nota: "Cancelada" }),
    ];
    for (const nota of canceladas) expect(isNotaFaturada(nota)).toBe(false);
    const totals = summarizeFaturamento([makeNota(), ...canceladas]);
    expect(totals.count).toBe(1);
    expect(totals.bruto).toBe(1000);
    expect(totals.totalImpostos).toBe(212.5);
    expect(totals.liquido).toBe(787.5);
  });

  it("separa canceladas de faturadas e remessas e inclui canceladas em todas", () => {
    const nota = makeNota({ status_nota: "Cancelada", data_vencimento: null });
    expect(matchesNotaFilter(nota, "canceladas")).toBe(true);
    expect(matchesNotaFilter(nota, "todas")).toBe(true);
    expect(matchesNotaFilter(nota, "remessas")).toBe(false);
    expect(matchesNotaFilter(nota, "faturadas")).toBe(false);
    expect(matchesNotaFilter(makeNota(), "canceladas")).toBe(false);
  });

  it("inclui notas de Serviço mesmo sem data de vencimento", () => {
    expect(
      isNotaFaturada(makeNota({ tipo_nota: "Serviço", data_vencimento: null, cfop: "ISS" })),
    ).toBe(true);
    expect(
      isNotaFaturada(
        makeNota({ tipo_nota: "Serviço", data_vencimento: "2026-12-01", cfop: "ISS" }),
      ),
    ).toBe(true);
  });

  it("inclui notas de Produto com data de vencimento e CFOP diferente de 5117/6117", () => {
    expect(
      isNotaFaturada(
        makeNota({ tipo_nota: "Produto", data_vencimento: "2026-12-10", cfop: "5102" }),
      ),
    ).toBe(true);
  });

  it("exclui notas de Produto sem data de vencimento", () => {
    expect(
      isNotaFaturada(
        makeNota({
          tipo_nota: "Produto",
          data_vencimento: null,
          cfop: "5101",
          categoria_operacao: null,
        }),
      ),
    ).toBe(false);
  });

  it("exclui notas de Produto com CFOP 5117 ou 6117 mesmo quando possuem vencimento", () => {
    expect(
      isNotaFaturada(
        makeNota({
          tipo_nota: "Produto",
          data_vencimento: "2026-12-10",
          cfop: "5117",
          categoria_operacao: null,
        }),
      ),
    ).toBe(false);
    expect(
      isNotaFaturada(
        makeNota({
          tipo_nota: "Produto",
          data_vencimento: "2026-12-10",
          cfop: "6117",
          categoria_operacao: null,
        }),
      ),
    ).toBe(false);
  });

  it("respeita a alternância manual de categoria_operacao entre Faturamento e Remessa", () => {
    expect(
      isNotaFaturada(
        makeNota({
          tipo_nota: "Produto",
          data_vencimento: "2026-12-10",
          cfop: "5102",
          categoria_operacao: CATEGORIA_REMESSA_ESTOQUE,
        }),
      ),
    ).toBe(false);
    expect(
      isNotaFaturada(
        makeNota({
          tipo_nota: "Produto",
          data_vencimento: "2026-12-10",
          cfop: "5102",
          categoria_operacao: CATEGORIA_VENDA_SEM_COBRANCA,
        }),
      ),
    ).toBe(false);
    expect(
      isNotaFaturada(
        makeNota({
          tipo_nota: "Produto",
          data_vencimento: null,
          cfop: "5117",
          categoria_operacao: CATEGORIA_VENDA_FATURAMENTO,
        }),
      ),
    ).toBe(true);
    expect(
      getQuickToggleAction(makeNota({ categoria_operacao: CATEGORIA_VENDA_FATURAMENTO })),
    ).toBe("to_remessa");
    expect(getQuickToggleAction(makeNota({ categoria_operacao: CATEGORIA_REMESSA_ESTOQUE }))).toBe(
      "to_faturamento",
    );
    expect(
      getQuickToggleAction(makeNota({ categoria_operacao: CATEGORIA_VENDA_SEM_COBRANCA })),
    ).toBe("to_faturamento");
    expect(getQuickToggleAction(makeNota({ status_nota: "Cancelada" }))).toBeNull();
  });

  it("classifica notas de Produto sem vencimento como Remessa / Retirada Estoque", () => {
    expect(classifyCategoriaOperacao("Produto", null, "Venda / Faturamento")).toBe(
      CATEGORIA_REMESSA_ESTOQUE,
    );
    expect(classifyCategoriaOperacao("Serviço", null, "Venda / Faturamento")).toBe(
      CATEGORIA_PRESTACAO_SERVICOS,
    );
    expect(classifyCategoriaOperacao("Produto", "2026-12-10", "Venda / Faturamento")).toBe(
      "Venda / Faturamento",
    );
  });

  it("soma apenas notas faturadas nos totais de bruto, impostos e líquido", () => {
    const notas = [
      makeNota({
        id: "1",
        tipo_nota: "Serviço",
        data_vencimento: null,
        cfop: "ISS",
        valor_total_nf: 500,
        total_impostos: 25,
        valor_liquido: 475,
        valor_iss: 25,
        valor_icms: 0,
        valor_pis: 0,
        valor_cofins: 0,
      }),
      makeNota({
        id: "2",
        tipo_nota: "Produto",
        data_vencimento: "2026-12-10",
        cfop: "5102",
        valor_total_nf: 1000,
        total_impostos: 200,
        valor_liquido: 800,
        valor_icms: 200,
        valor_pis: 0,
        valor_cofins: 0,
      }),
      makeNota({
        id: "3",
        tipo_nota: "Produto",
        data_vencimento: null,
        cfop: "5901",
        categoria_operacao: CATEGORIA_REMESSA_ESTOQUE,
        valor_total_nf: 9000,
        total_impostos: 900,
        valor_liquido: 8100,
      }),
      makeNota({
        id: "4",
        tipo_nota: "Produto",
        data_vencimento: "2026-12-10",
        cfop: "5117",
        categoria_operacao: CATEGORIA_REMESSA_ESTOQUE,
        valor_total_nf: 4000,
        total_impostos: 400,
        valor_liquido: 3600,
      }),
      makeNota({
        id: "5",
        tipo_nota: "Produto",
        data_vencimento: "2026-12-10",
        cfop: "6117",
        categoria_operacao: null,
        valor_total_nf: 3000,
        total_impostos: 300,
        valor_liquido: 2700,
      }),
    ];

    const totals = summarizeFaturamento(notas);
    expect(totals.count).toBe(2);
    expect(totals.bruto).toBe(1500);
    expect(totals.totalImpostos).toBe(225);
    expect(totals.liquido).toBe(1275);
    expect(totals.icms).toBe(200);
    expect(totals.iss).toBe(25);
  });

  it("ordena notas numericamente por numero_nf em ordem crescente e decrescente", () => {
    const notas = [
      makeNota({ id: "a", numero_nf: "1000" }),
      makeNota({ id: "b", numero_nf: "440" }),
      makeNota({ id: "c", numero_nf: "0442" }),
      makeNota({ id: "d", numero_nf: "441" }),
    ];
    expect(parseNumeroNfInt("0442")).toBe(442);
    expect([...notas].sort((a, b) => compareNumeroNf(a, b, "asc")).map((n) => n.numero_nf)).toEqual(
      ["440", "441", "0442", "1000"],
    );
    expect(
      [...notas].sort((a, b) => compareNumeroNf(a, b, "desc")).map((n) => n.numero_nf),
    ).toEqual(["1000", "0442", "441", "440"]);
  });

  it("filtra por número único, lista separada por vírgula e intervalo de NFs", () => {
    expect(matchesNumeroNfFilter("451", "451")).toBe(true);
    expect(matchesNumeroNfFilter("0451", "451")).toBe(true);
    expect(matchesNumeroNfFilter("4510", "451")).toBe(false);

    expect(matchesNumeroNfFilter("445", "440, 445, 452")).toBe(true);
    expect(matchesNumeroNfFilter("446", "440, 445, 452")).toBe(false);

    expect(matchesNumeroNfFilter("440", "440-450")).toBe(true);
    expect(matchesNumeroNfFilter("445", "440-450")).toBe(true);
    expect(matchesNumeroNfFilter("450", "440-450")).toBe(true);
    expect(matchesNumeroNfFilter("451", "440-450")).toBe(false);

    expect(matchesNumeroNfFilter("455", "440-450, 455")).toBe(true);
    expect(matchesNumeroNfFilter("451", "451 440")).toBe(true);
    expect(matchesNumeroNfFilter("440", "451 440")).toBe(true);
    expect(matchesNumeroNfFilter("445", "451 | 445")).toBe(true);
    expect(matchesNumeroNfFilter("442", "440 - 445")).toBe(true);
    expect(matchesNumeroNfFilter("440", "abc")).toBe(false);
    expect(matchesNumeroNfFilter("440", "-5")).toBe(false);
    expect(matchesNumeroNfFilter("440", "   ")).toBe(true);
  });

  it("busca simultaneamente por número de NF, múltiplas NFs, nome do cliente e CNPJ/CPF", () => {
    const notaA = makeNota({
      numero_nf: "451",
      cliente_nome: "PADARIA SÃO JOÃO LTDA",
      cliente_cnpj: "12345678000195",
    });
    const notaB = makeNota({
      numero_nf: "440",
      cliente_nome: "MERCADO ALPHA",
      cliente_cnpj: "98765432000100",
    });

    expect(matchesNotaSearch(notaA, "451 440")).toBe(true);
    expect(matchesNotaSearch(notaB, "451 440")).toBe(true);
    expect(matchesNotaSearch(notaA, "451 | 999")).toBe(true);
    expect(matchesNotaSearch(notaB, "451 | 999")).toBe(false);

    expect(matchesNotaSearch(notaA, "sao joao")).toBe(true);
    expect(matchesNotaSearch(notaA, "padaria joao")).toBe(true);
    expect(matchesNotaSearch(notaB, "sao joao")).toBe(false);
    expect(matchesNotaSearch(notaB, "RAZAO CADASTRADA", "RAZÃO CADASTRADA S/A")).toBe(true);

    expect(matchesNotaSearch(notaA, "12.345.678/0001-95")).toBe(true);
    expect(matchesNotaSearch(notaA, "12345678")).toBe(true);
    expect(matchesNotaSearch(notaB, "12345678")).toBe(false);
  });

  it("filtra notas canceladas rigorosamente pela data de emissão ou cancelamento no período selecionado", () => {
    const canceladaSemDatas = makeNota({
      id: "c1",
      status_nota: "Cancelada",
      data_emissao: null,
      data_cancelamento: null,
      criado_em: "2026-12-01T13:23:00Z",
    });
    const canceladaNovembro = makeNota({
      id: "c2",
      status_nota: "Cancelada",
      data_emissao: "2026-11-24",
      data_cancelamento: null,
      criado_em: "2026-12-01T13:23:00Z",
    });
    const canceladaEmDezembro = makeNota({
      id: "c3",
      status_nota: "Cancelada",
      data_emissao: "2026-11-29",
      data_cancelamento: "2026-12-02T15:00:00Z",
      criado_em: "2026-12-01T13:23:00Z",
    });

    const dezembro = { mode: "mensal", month: "2026-12" } as const;
    expect(matchesNotaPeriod(canceladaSemDatas, dezembro)).toBe(false);
    expect(matchesNotaPeriod(canceladaNovembro, dezembro)).toBe(false);
    expect(matchesNotaPeriod(canceladaEmDezembro, dezembro)).toBe(true);

    const dias = { mode: "dias", start: "2026-12-01", end: "2026-12-03" } as const;
    expect(matchesNotaPeriod(canceladaSemDatas, dias)).toBe(false);
    expect(matchesNotaPeriod(canceladaEmDezembro, dias)).toBe(true);

    const diaUnico = { mode: "dias", start: "2026-12-04", end: "2026-12-04" } as const;
    expect(matchesNotaPeriod(canceladaEmDezembro, diaUnico)).toBe(false);

    const todos = { mode: "todos" } as const;
    expect(matchesNotaPeriod(canceladaSemDatas, todos)).toBe(true);
    expect(matchesNotaPeriod(canceladaNovembro, todos)).toBe(true);
  });

  it("converte e mascara datas no formato dd/mm/aaaa rejeitando datas inválidas", () => {
    expect(maskDateBR("01122026")).toBe("01/12/2026");
    expect(parseDateBRToIso("01/12/2026")).toBe("2026-12-01");
    expect(parseDateBRToIso("04/12/2026")).toBe("2026-12-04");
    expect(parseDateBRToIso("31/02/2026")).toBeNull();
    expect(parseDateBRToIso("99/99/2026")).toBeNull();
  });

  it("contabiliza canceladas separadamente e agrupa faturamento por categoria apenas com notas válidas", () => {
    const notas = [
      makeNota({
        id: "1",
        categoria_operacao: "Venda / Faturamento",
        valor_total_nf: 1000,
        valor_liquido: 800,
      }),
      makeNota({
        id: "2",
        categoria_operacao: "Prestação de Serviços",
        tipo_nota: "Serviço",
        data_vencimento: null,
        valor_total_nf: 500,
        valor_liquido: 450,
      }),
      makeNota({
        id: "3",
        categoria_operacao: "Venda / Faturamento",
        status_nota: "Cancelada",
        valor_total_nf: 3000,
        valor_liquido: 2500,
      }),
    ];
    const canceladas = summarizeCanceladas(notas);
    expect(canceladas).toEqual({ count: 1, bruto: 3000, liquido: 2500 });

    const porCategoria = summarizePorCategoria(notas);
    expect(porCategoria).toHaveLength(2);
    expect(porCategoria[0]?.categoria).toBe("Venda / Faturamento");
    expect(porCategoria[0]?.liquido).toBe(800);
    expect(porCategoria[1]?.categoria).toBe("Prestação de Serviços");
    expect(porCategoria[1]?.liquido).toBe(450);
  });

  it("usa nome_imposto informado ou deriva dos impostos com valor maior que zero", () => {
    expect(resolveNomeImposto(makeNota({ nome_imposto: "ICMS ST + DIFAL" }))).toBe(
      "ICMS ST + DIFAL",
    );
    expect(
      resolveNomeImposto(
        makeNota({ nome_imposto: null, valor_icms: 120, valor_pis: 10, valor_cofins: 0 }),
      ),
    ).toBe("ICMS + PIS/COFINS");
    expect(
      resolveNomeImposto(
        makeNota({
          nome_imposto: null,
          valor_icms: 0,
          valor_pis: 0,
          valor_cofins: 0,
          valor_iss: 50,
        }),
      ),
    ).toBe("ISS");
  });

  it("calcula o resumo semanal do mês corretamente para meses de 4 e 5 semanas", () => {
    const feb2027 = getMonthWeeklySummary([], "2027-02");
    expect(feb2027.weeks).toHaveLength(4);
    expect(feb2027.weeks.map((w) => w.emailLabel)).toEqual([
      "1º SEMANA",
      "2º SEMANA",
      "3º SEMANA",
      "4º SEMANA",
    ]);

    const decNotas = [
      makeNota({ id: "w1", data_emissao: "2026-12-02", valor_total_nf: 1000 }),
      makeNota({ id: "w2", data_emissao: "2026-12-10", valor_total_nf: 2500 }),
      makeNota({ id: "w5", data_emissao: "2026-12-30", valor_total_nf: 750 }),
      makeNota({
        id: "rem",
        data_emissao: "2026-12-10",
        categoria_operacao: CATEGORIA_REMESSA_ESTOQUE,
        valor_total_nf: 9999,
      }),
      makeNota({
        id: "canc",
        data_emissao: "2026-12-10",
        status_nota: "Cancelada",
        valor_total_nf: 8888,
      }),
    ];
    const dec2026 = getMonthWeeklySummary(decNotas, "2026-12");
    expect(dec2026.weeks).toHaveLength(5);
    expect(dec2026.weeks[0]?.total).toBe(1000);
    expect(dec2026.weeks[1]?.total).toBe(2500);
    expect(dec2026.weeks[4]?.total).toBe(750);
    expect(dec2026.total).toBe(4250);
  });
});
describe("emissora unificada e notas de serviço", () => {
  it("unifica FORMA PACK por CNPJ ou por nome", () => {
    expect(normalizeEmpresaEmissora("FORMA PACK GRAFICA E EDITORA LTDA", "06037783000164")).toBe(
      "FORMA PACK",
    );
    expect(normalizeEmpresaEmissora("Outra Razão", "06.037.783/0001-64")).toBe("FORMA PACK");
    expect(normalizeEmpresaEmissora("forma pack grafica", "99999999000199")).toBe("FORMA PACK");
    expect(normalizeEmpresaEmissora("CUBO IN BOX", "17255348000122")).toBe("CUBO IN BOX");
    expect(normalizeEmpresaEmissora(null, null)).toBeNull();
  });

  it("classifica Serviço ou CFOP ISS como Prestação de Serviços", () => {
    expect(classifyCategoriaOperacao("Serviço", null, "Venda / Faturamento")).toBe(
      "Prestação de Serviços",
    );
    expect(classifyCategoriaOperacao("Produto", "2026-12-10", "Venda / Faturamento", "ISS")).toBe(
      "Prestação de Serviços",
    );
  });

  it("soma Prestação de Serviços no faturamento em linha própria por categoria", () => {
    const notas = [
      makeNota({ id: "p", valor_total_nf: 1000, valor_liquido: 900, total_impostos: 100 }),
      makeNota({
        id: "s",
        tipo_nota: "Serviço",
        cfop: "ISS",
        data_vencimento: null,
        categoria_operacao: CATEGORIA_PRESTACAO_SERVICOS,
        valor_total_nf: 500,
        valor_liquido: 450,
        total_impostos: 50,
      }),
    ];
    expect(isNotaFaturada(notas[1]!)).toBe(true);
    expect(getQuickToggleAction(notas[1]!)).toBe("to_remessa");
    expect(summarizeFaturamento(notas).bruto).toBe(1500);
    const cats = summarizePorCategoria(notas);
    expect(cats.map((c) => [c.categoria, c.bruto])).toEqual([
      ["Venda / Faturamento", 1000],
      ["Prestação de Serviços", 500],
    ]);
  });

  it("filtra por tipo de nota", () => {
    const produto = makeNota();
    const servico = makeNota({ tipo_nota: "Serviço", cfop: "ISS" });
    expect(matchesTipoNotaFilter(produto, "produto")).toBe(true);
    expect(matchesTipoNotaFilter(servico, "produto")).toBe(false);
    expect(matchesTipoNotaFilter(servico, "servico")).toBe(true);
    expect(matchesTipoNotaFilter(produto, "todos")).toBe(true);
  });
});

describe("bloqueio de notas duplicadas", () => {
  const existente = {
    id: "nota-1",
    numero_nf: "1498",
    tipo_nota: "Produto",
    chave_acesso: "35261206037783000164550010000014981000000011",
    empresa_emissora: "FORMA PACK",
    cnpj_emissor: "06037783000164",
  };

  it("considera duplicada a nota com a mesma chave de acesso", () => {
    expect(
      isNotaDuplicada(
        { numero_nf: "9999", tipo_nota: "Serviço", chave_acesso: existente.chave_acesso },
        existente,
      ),
    ).toBe(true);
  });

  it("ignora zeros à esquerda no número: 0001498 = 1498 para a mesma emissora e tipo", () => {
    expect(
      isNotaDuplicada(
        { numero_nf: "0001498", tipo_nota: "Produto", cnpj_emissor: "06.037.783/0001-64" },
        existente,
      ),
    ).toBe(true);
    expect(
      isNotaDuplicada(
        {
          numero_nf: "0001498",
          tipo_nota: "Produto",
          empresa_emissora: "Forma Pack Grafica e Editora Ltda",
        },
        existente,
      ),
    ).toBe(true);
  });

  it("não bloqueia quando muda o número, a emissora ou o tipo", () => {
    const base = { numero_nf: "1498", tipo_nota: "Produto", cnpj_emissor: "06037783000164" };
    expect(isNotaDuplicada({ ...base, numero_nf: "1499" }, existente)).toBe(false);
    expect(isNotaDuplicada({ ...base, tipo_nota: "Serviço" }, existente)).toBe(false);
    expect(
      isNotaDuplicada(
        { ...base, cnpj_emissor: "51960832000190", empresa_emissora: "EAT BOX" },
        existente,
      ),
    ).toBe(false);
  });

  it("não acusa a própria nota como duplicada durante a edição", () => {
    const candidata = { numero_nf: "1498", tipo_nota: "Produto", cnpj_emissor: "06037783000164" };
    expect(findNotaDuplicada(candidata, [existente], "nota-1")).toBeNull();
    expect(findNotaDuplicada(candidata, [existente])?.id).toBe("nota-1");
  });

  it("monta o alerta com o número e a emissora", () => {
    expect(buildNotaDuplicadaMessage("0001498", "FORMA PACK")).toBe(
      "Nota Fiscal nº 0001498 (FORMA PACK) já está cadastrada no sistema! Não é permitido inserir notas duplicadas.",
    );
  });
});

describe("recálculo do valor líquido na edição", () => {
  it("soma todos os impostos e desconta do valor total", () => {
    const impostos = {
      valor_icms: 120,
      valor_icms_st: 10,
      valor_ipi: 5,
      valor_pis: 16.5,
      valor_cofins: 76,
      valor_iss: 0,
      valor_ibs: 1,
      valor_cbs: 2,
      valor_is: 0.5,
    };
    expect(calcularValoresNota(1000, impostos)).toEqual({
      total_impostos: 231,
      valor_liquido: 769,
    });
  });

  it("nunca deixa o valor líquido negativo", () => {
    const zero = {
      valor_icms: 0,
      valor_icms_st: 0,
      valor_ipi: 0,
      valor_pis: 0,
      valor_cofins: 0,
      valor_iss: 0,
      valor_ibs: 0,
      valor_cbs: 0,
      valor_is: 0,
    };
    expect(calcularValoresNota(100, { ...zero, valor_icms: 150 }).valor_liquido).toBe(0);
  });
});

describe("colunas da listagem de notas", () => {
  it("carrega na lista ou sob demanda cada coluna da nota, sem repetir", () => {
    const lista: readonly string[] = FATURAMENTO_LISTA_COLUNAS;
    const sobDemanda: readonly string[] = FATURAMENTO_COLUNAS_SOB_DEMANDA;
    for (const coluna of Object.keys(makeNota())) {
      expect([lista.includes(coluna), sobDemanda.includes(coluna)], coluna).toEqual(
        sobDemanda.includes(coluna) ? [false, true] : [true, false],
      );
    }
  });

  it("deixa os arquivos (PDF / XML) fora da listagem", () => {
    const lista: readonly string[] = FATURAMENTO_LISTA_COLUNAS;
    for (const coluna of ["pdf_path", "pdf_url", "xml_path", "xml_url", "xml_cancelamento_url"]) {
      expect(lista).not.toContain(coluna);
    }
  });
});
