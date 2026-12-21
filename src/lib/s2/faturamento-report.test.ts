import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  CATEGORIA_REMESSA_ESTOQUE,
  CATEGORIA_VENDA_FATURAMENTO,
  type FaturamentoNota,
} from "./faturamento";
import {
  buildEmailReportData,
  buildEmailReportHtml,
  buildEmailReportPlainText,
  buildFaturamentoWorkbook,
} from "./faturamento-report";

function makeNota(overrides: Partial<FaturamentoNota> = {}): FaturamentoNota {
  return {
    id: "nota-1",
    numero_nf: "1001",
    tipo_nota: "Produto",
    status_nota: "Autorizada",
    categoria_operacao: CATEGORIA_VENDA_FATURAMENTO,
    cfop: "5102",
    empresa_emissora: "CUBO IN BOX",
    cnpj_emissor: "00000000000191",
    regime_tributario: "Lucro Presumido",
    cliente_nome: "Cliente Alpha",
    cliente_cnpj: "11111111000191",
    data_emissao: "2026-12-02",
    data_vencimento: "2026-12-20",
    valor_produtos_servicos: 1500,
    valor_icms: 180,
    valor_icms_st: 0,
    valor_ipi: 0,
    valor_pis: 0,
    valor_cofins: 0,
    valor_iss: 0,
    valor_ibs: 0,
    valor_cbs: 0,
    valor_is: 0,
    total_impostos: 180,
    valor_total_nf: 1500,
    valor_liquido: 1320,
    criado_em: "2026-12-02T10:00:00Z",
    updated_at: "2026-12-02T10:00:00Z",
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

describe("relatório de e-mail e exportação Excel de faturamento", () => {
  const notas = [
    makeNota({
      id: "n2",
      numero_nf: "452",
      empresa_emissora: "FORMA PACK",
      tipo_nota: "Serviço",
      data_vencimento: null,
      valor_total_nf: 800,
      valor_produtos_servicos: 800,
    }),
    makeNota({ id: "n1", numero_nf: "450", empresa_emissora: "CUBO IN BOX", valor_total_nf: 1500 }),
    makeNota({
      id: "n3",
      numero_nf: "451",
      categoria_operacao: CATEGORIA_REMESSA_ESTOQUE,
      data_vencimento: null,
      valor_total_nf: 9000,
    }),
    makeNota({ id: "n4", numero_nf: "453", status_nota: "Cancelada", valor_total_nf: 5000 }),
  ];

  it("monta relatório de e-mail em ordem numérica com remessas fora da soma e HTML estilizado", () => {
    const report = buildEmailReportData({
      notasPeriodo: notas,
      todasNotasEmpresa: notas,
      periodStart: "2026-12-01",
      periodEnd: "2026-12-06",
      refYearMonth: "2026-12",
      cnpjMap: new Map(),
    });

    expect(report.introText).toContain("01/12/2026 a 06/12/2026");
    expect(report.rows.map((r) => r.nf)).toEqual(["450", "451", "452"]);
    expect(report.rows[0]?.tipo).toBe("VENDA - CUBO");
    expect(report.rows[1]?.tipo).toBe("REMESSA");
    expect(report.rows[1]?.isRemessa).toBe(true);
    expect(report.rows[1]?.valor).toBeNull();
    expect(report.rows[2]?.tipo).toBe("SERVIÇO - FORMA");
    expect(report.totalPeriodo).toBe(2300);
    expect(report.weeklySummary.total).toBe(2300);

    const html = buildEmailReportHtml(report);
    expect(html).toContain("#EA580C");
    expect(html).toContain("R$ -");
    expect(html).toContain("FATURAMENTO TOTAL");
    expect(html).toContain("Atenciosamente,");

    const plain = buildEmailReportPlainText(report);
    expect(plain).toContain("451 | REMESSA | REMESSA");
    expect(plain).toContain("R$ -");
  });

  it("gera workbook Excel com as abas Notas do Período e Resumo Semanal do Mês e fórmulas SUM", () => {
    const wb = buildFaturamentoWorkbook({
      notasPeriodo: notas,
      todasNotasEmpresa: notas,
      refYearMonth: "2026-12",
      cnpjMap: new Map(),
    });

    expect(wb.SheetNames).toEqual(["Notas do Período", "Resumo Semanal do Mês"]);
    const ws1 = wb.Sheets["Notas do Período"]!;
    const rows1 = XLSX.utils.sheet_to_json<unknown[]>(ws1, { header: 1 });
    expect(rows1[0]).toContain("Valor Total Faturado");
    expect((ws1["M6"] as XLSX.CellObject | undefined)?.f).toBe("SUM(M2:M5)");

    const ws2 = wb.Sheets["Resumo Semanal do Mês"]!;
    const rows2 = XLSX.utils.sheet_to_json<unknown[]>(ws2, { header: 1 });
    expect(rows2[1]?.[0]).toBe("1ª Semana");
    expect((ws2["D7"] as XLSX.CellObject | undefined)?.f).toBe("SUM(D2:D6)");
  });
});
