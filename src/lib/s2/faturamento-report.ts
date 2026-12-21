import * as XLSX from "xlsx";
import {
  compareNumeroNf,
  formatBRL,
  formatCnpj,
  formatDateBR,
  getMonthWeeklySummary,
  isNotaCancelada,
  isNotaFaturada,
  resolveClienteNome,
  type FaturamentoNotaLista,
  type MonthWeeklySummary,
} from "./faturamento";

export type EmailReportRow = {
  id: string;
  nf: string;
  tipo: string;
  obs: string;
  cliente: string;
  valor: number | null;
  isRemessa: boolean;
};

export type EmailReportData = {
  periodStartLabel: string;
  periodEndLabel: string;
  introText: string;
  rows: EmailReportRow[];
  totalPeriodo: number;
  weeklySummary: MonthWeeklySummary;
};

function normalizeLower(value: string | null | undefined): string {
  return (value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function shortEmitterTag(empresa: string | null | undefined): string {
  const raw = (empresa ?? "").trim().toUpperCase();
  if (!raw) return "";
  if (raw.includes("FORMA")) return "FORMA";
  if (raw.includes("CUBO")) return "CUBO";
  if (raw.includes("EAT")) return "EAT BOX";
  return raw.split(/\s+/)[0] ?? raw;
}

/** Formats the TIPO column for the email report (e.g. VENDA - CUBO, SERVIÇO - FORMA, REMESSA). */
export function formatEmailTipo(nota: FaturamentoNotaLista): string {
  if (!isNotaFaturada(nota) && !isNotaCancelada(nota)) {
    return "REMESSA";
  }
  const isServico = normalizeLower(nota.tipo_nota) === "servico";
  const prefix = isServico ? "SERVIÇO" : "VENDA";
  const tag = shortEmitterTag(nota.empresa_emissora);
  return tag ? `${prefix} - ${tag}` : prefix;
}

/** Formats the OBS/segment column for the email and Excel reports. */
export function formatEmailObs(nota: FaturamentoNotaLista): string {
  if (isNotaCancelada(nota)) return "CANCELADA";
  const manual = nota.segmento_obs?.trim();
  if (manual) return manual.toUpperCase();
  if (!isNotaFaturada(nota)) return "REMESSA";
  const cat = nota.categoria_operacao?.trim() ?? "";
  const normCat = normalizeLower(cat);
  if (cat && normCat !== "venda / faturamento" && normCat !== "prestacao de servicos") {
    return cat.toUpperCase();
  }
  return normalizeLower(nota.tipo_nota) === "servico" ? "SERVIÇO" : "VENDA";
}

export function buildEmailReportData(params: {
  notasPeriodo: FaturamentoNotaLista[];
  todasNotasEmpresa: FaturamentoNotaLista[];
  periodStart: string;
  periodEnd: string;
  refYearMonth: string;
  cnpjMap: Map<string, string>;
}): EmailReportData {
  const { notasPeriodo, todasNotasEmpresa, periodStart, periodEnd, refYearMonth, cnpjMap } = params;
  const periodStartLabel = formatDateBR(periodStart);
  const periodEndLabel = formatDateBR(periodEnd);

  const ordered = notasPeriodo
    .filter((n) => !isNotaCancelada(n))
    .sort((a, b) => compareNumeroNf(a, b, "asc"));

  let totalPeriodo = 0;
  const rows: EmailReportRow[] = ordered.map((nota) => {
    const faturada = isNotaFaturada(nota);
    const valor = faturada ? Number(nota.valor_total_nf ?? 0) : null;
    if (valor !== null) totalPeriodo += valor;
    return {
      id: nota.id,
      nf: nota.numero_nf,
      tipo: formatEmailTipo(nota),
      obs: formatEmailObs(nota),
      cliente: resolveClienteNome(nota, cnpjMap).nome.toUpperCase(),
      valor,
      isRemessa: !faturada,
    };
  });

  const weeklySummary = getMonthWeeklySummary(todasNotasEmpresa, refYearMonth);
  const introText = `Prezados, segue o relatório de faturamento referente ao período ${periodStartLabel} a ${periodEndLabel}. Qualquer dúvida me coloco à disposição.`;

  return {
    periodStartLabel,
    periodEndLabel,
    introText,
    rows,
    totalPeriodo,
    weeklySummary,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Builds rich inline-styled HTML for pasting directly into Gmail or Outlook. */
export function buildEmailReportHtml(report: EmailReportData): string {
  const border = "1px solid #BFBFBF";
  const headerBg = "#D9D9D9";
  const remessaColor = "#EA580C";

  const detailRowsHtml = report.rows
    .map((r) => {
      const color = r.isRemessa ? remessaColor : "#111827";
      const weight = r.isRemessa ? "600" : "400";
      const valText = r.isRemessa ? "R$ -" : formatBRL(r.valor);
      return `<tr>
        <td style="border:${border};padding:6px 10px;color:${color};font-weight:${weight};text-align:center;">${escapeHtml(r.nf)}</td>
        <td style="border:${border};padding:6px 10px;color:${color};font-weight:${weight};">${escapeHtml(r.tipo)}</td>
        <td style="border:${border};padding:6px 10px;color:${color};font-weight:${weight};">${escapeHtml(r.obs)}</td>
        <td style="border:${border};padding:6px 10px;color:${color};font-weight:${weight};">${escapeHtml(r.cliente)}</td>
        <td style="border:${border};padding:6px 10px;color:${color};font-weight:${weight};text-align:right;white-space:nowrap;">${escapeHtml(valText)}</td>
      </tr>`;
    })
    .join("");

  const weeklyRowsHtml = report.weeklySummary.weeks
    .map(
      (w) => `<tr>
        <td style="border:${border};padding:6px 12px;color:#111827;font-weight:500;">${escapeHtml(w.emailLabel)}</td>
        <td style="border:${border};padding:6px 12px;color:#111827;text-align:right;white-space:nowrap;">${escapeHtml(formatBRL(w.total))}</td>
      </tr>`,
    )
    .join("");

  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#111827;line-height:1.5;">
    <p style="margin:0 0 14px 0;">${escapeHtml(report.introText)}</p>
    <table style="border-collapse:collapse;width:100%;max-width:860px;font-size:12px;margin-bottom:20px;">
      <thead>
        <tr style="background-color:${headerBg};">
          <th style="border:${border};padding:7px 10px;text-align:center;font-weight:700;color:#111827;">NF</th>
          <th style="border:${border};padding:7px 10px;text-align:left;font-weight:700;color:#111827;">TIPO</th>
          <th style="border:${border};padding:7px 10px;text-align:left;font-weight:700;color:#111827;">OBS</th>
          <th style="border:${border};padding:7px 10px;text-align:left;font-weight:700;color:#111827;">CLIENTE</th>
          <th style="border:${border};padding:7px 10px;text-align:right;font-weight:700;color:#111827;white-space:nowrap;">VALOR TOTAL FATURADO</th>
        </tr>
      </thead>
      <tbody>
        ${detailRowsHtml}
        <tr style="background-color:${headerBg};font-weight:700;">
          <td colspan="4" style="border:${border};padding:7px 10px;text-align:right;color:#111827;">TOTAL:</td>
          <td style="border:${border};padding:7px 10px;text-align:right;color:#111827;white-space:nowrap;">${escapeHtml(formatBRL(report.totalPeriodo))}</td>
        </tr>
      </tbody>
    </table>
    <table style="border-collapse:collapse;width:100%;max-width:340px;font-size:12px;margin-bottom:18px;">
      <thead>
        <tr style="background-color:${headerBg};">
          <th colspan="2" style="border:${border};padding:7px 12px;text-align:center;font-weight:700;color:#111827;">FATURAMENTO TOTAL</th>
        </tr>
      </thead>
      <tbody>
        ${weeklyRowsHtml}
        <tr style="background-color:${headerBg};font-weight:700;">
          <td style="border:${border};padding:7px 12px;color:#111827;">TOTAL</td>
          <td style="border:${border};padding:7px 12px;text-align:right;color:#111827;white-space:nowrap;">${escapeHtml(formatBRL(report.weeklySummary.total))}</td>
        </tr>
      </tbody>
    </table>
    <p style="margin:0;">Atenciosamente,</p>
  </div>`;
}

/** Builds clean plain-text representation for clipboard fallback and mailto body. */
export function buildEmailReportPlainText(report: EmailReportData): string {
  const lines: string[] = [report.introText, ""];
  lines.push("NF | TIPO | OBS | CLIENTE | VALOR TOTAL FATURADO");
  for (const r of report.rows) {
    const val = r.isRemessa ? "R$ -" : formatBRL(r.valor);
    lines.push(`${r.nf} | ${r.tipo} | ${r.obs} | ${r.cliente} | ${val}`);
  }
  lines.push(`TOTAL: ${formatBRL(report.totalPeriodo)}`);
  lines.push("");
  lines.push("FATURAMENTO TOTAL");
  for (const w of report.weeklySummary.weeks) {
    lines.push(`${w.emailLabel}: ${formatBRL(w.total)}`);
  }
  lines.push(`TOTAL: ${formatBRL(report.weeklySummary.total)}`);
  lines.push("");
  lines.push("Atenciosamente,");
  return lines.join("\n");
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function deliverFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return;
    }
  }
  downloadBlob(blob, filename);
}

/** Builds a real .xlsx workbook with "Notas do Período" and "Resumo Semanal do Mês" sheets. */
export function buildFaturamentoWorkbook(params: {
  notasPeriodo: FaturamentoNotaLista[];
  todasNotasEmpresa: FaturamentoNotaLista[];
  refYearMonth: string;
  cnpjMap: Map<string, string>;
}): XLSX.WorkBook {
  const { notasPeriodo, todasNotasEmpresa, refYearMonth, cnpjMap } = params;
  const ordered = [...notasPeriodo].sort((a, b) => compareNumeroNf(a, b, "asc"));

  const header1 = [
    "NF",
    "Empresa Emissora",
    "Tipo",
    "Categoria",
    "Segmento/OBS",
    "Cliente",
    "CNPJ",
    "Emissão",
    "Vencimento",
    "Status",
    "Valor Produtos",
    "Impostos",
    "Valor Total Faturado",
  ];

  const rows1: Array<Array<string | number>> = ordered.map((n) => {
    const cancelada = isNotaCancelada(n);
    const faturada = isNotaFaturada(n);
    const status = cancelada ? "CANCELADA" : faturada ? "ATIVA" : "REMESSA";
    const valorProdutos = faturada ? Number(n.valor_produtos_servicos ?? 0) : 0;
    const impostos = faturada ? Number(n.total_impostos ?? 0) : 0;
    const valorFaturado = faturada ? Number(n.valor_total_nf ?? 0) : 0;

    return [
      n.numero_nf,
      n.empresa_emissora?.trim() || "—",
      n.tipo_nota,
      n.categoria_operacao?.trim() || "—",
      formatEmailObs(n),
      resolveClienteNome(n, cnpjMap).nome,
      formatCnpj(n.cliente_cnpj),
      formatDateBR(n.data_emissao),
      formatDateBR(n.data_vencimento),
      status,
      valorProdutos,
      impostos,
      valorFaturado,
    ];
  });

  const lastDataRow = rows1.length + 1;
  const totalRowIdx = lastDataRow + 1;
  const ws1 = XLSX.utils.aoa_to_sheet([header1, ...rows1]);

  // Add TOTAL row with Excel SUM formulas
  const sumRange = (col: string) =>
    rows1.length > 0
      ? { t: "n", f: `SUM(${col}2:${col}${lastDataRow})`, z: "R$ #,##0.00" }
      : { t: "n", v: 0, z: "R$ #,##0.00" };
  ws1[`A${totalRowIdx}`] = { t: "s", v: "TOTAL" };
  ws1[`K${totalRowIdx}`] = sumRange("K");
  ws1[`L${totalRowIdx}`] = sumRange("L");
  ws1[`M${totalRowIdx}`] = sumRange("M");
  ws1["!ref"] = `A1:M${totalRowIdx}`;

  // Apply currency formatting to data cells in columns K, L, M
  for (let r = 2; r <= lastDataRow; r += 1) {
    for (const col of ["K", "L", "M"]) {
      const cell = ws1[`${col}${r}`] as XLSX.CellObject | undefined;
      if (cell) cell.z = "R$ #,##0.00";
    }
  }

  ws1["!cols"] = [
    { wch: 10 },
    { wch: 18 },
    { wch: 12 },
    { wch: 26 },
    { wch: 20 },
    { wch: 36 },
    { wch: 20 },
    { wch: 13 },
    { wch: 13 },
    { wch: 13 },
    { wch: 16 },
    { wch: 15 },
    { wch: 20 },
  ];

  const weekly = getMonthWeeklySummary(todasNotasEmpresa, refYearMonth);
  const header2 = ["Semana", "Período", "Qtd. Notas Faturadas", "Valor Faturado"];
  const rows2: Array<Array<string | number>> = weekly.weeks.map((w) => [
    w.label,
    `${formatDateBR(w.start)} a ${formatDateBR(w.end)}`,
    w.count,
    w.total,
  ]);

  const ws2 = XLSX.utils.aoa_to_sheet([header2, ...rows2]);
  const lastWeekRow = rows2.length + 1;
  const totalWeekRow = lastWeekRow + 1;
  ws2[`A${totalWeekRow}`] = { t: "s", v: "Total Mensal" };
  ws2[`C${totalWeekRow}`] = { t: "n", f: `SUM(C2:C${lastWeekRow})` };
  ws2[`D${totalWeekRow}`] = { t: "n", f: `SUM(D2:D${lastWeekRow})`, z: "R$ #,##0.00" };
  ws2["!ref"] = `A1:D${totalWeekRow}`;

  for (let r = 2; r <= lastWeekRow; r += 1) {
    const cell = ws2[`D${r}`] as XLSX.CellObject | undefined;
    if (cell) cell.z = "R$ #,##0.00";
  }
  ws2["!cols"] = [{ wch: 16 }, { wch: 26 }, { wch: 22 }, { wch: 18 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws1, "Notas do Período");
  XLSX.utils.book_append_sheet(wb, ws2, "Resumo Semanal do Mês");
  return wb;
}

export async function downloadFaturamentoXlsx(params: {
  notasPeriodo: FaturamentoNotaLista[];
  todasNotasEmpresa: FaturamentoNotaLista[];
  refYearMonth: string;
  fileSuffix: string;
  cnpjMap: Map<string, string>;
}): Promise<void> {
  const wb = buildFaturamentoWorkbook(params);
  const arrayBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const safeSuffix = params.fileSuffix.replace(/[^a-zA-Z0-9_-]+/g, "-");
  await deliverFile(blob, `relatorio-faturamento-${safeSuffix}.xlsx`);
}
