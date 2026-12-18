import { calcEntrada } from "./pedido-entrada";
import { jsPDF } from "jspdf";
import logoUrl from "@/assets/formapack-logo.png";
import { formatCNPJ } from "./client-mapping";
import type { ClientData, PedidoData, RequestItem } from "./requests";

async function loadLogo(): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const res = await fetch(logoUrl);
    const blob = await res.blob();
    const data = await new Promise<string | null>((resolve) => {
      const r = new FileReader();
      r.onloadend = () => resolve(typeof r.result === "string" ? r.result : null);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
    if (!data) return null;
    const dims = await new Promise<{ w: number; h: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth || 300, h: img.naturalHeight || 84 });
      img.onerror = () => resolve({ w: 300, h: 84 });
      img.src = data;
    });
    return { data, ...dims };
  } catch {
    return null;
  }
}

const ORANGE: [number, number, number] = [214, 94, 32];
const DARK: [number, number, number] = [26, 32, 30];
const GREY: [number, number, number] = [78, 82, 84];
const LINE: [number, number, number] = [214, 218, 220];
const SOFTBG: [number, number, number] = [247, 248, 249];
const WHITE: [number, number, number] = [255, 255, 255];

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const num = (v: string | number | undefined) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(",", ".").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const fmtDate = (iso?: string) => {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
};
const clean = (v?: string) => {
  const t = String(v ?? "").trim();
  return !t || ["0", "nan", "null"].includes(t.toLowerCase()) ? "" : t;
};

export interface PedidoPdfInput {
  client: ClientData;
  pedido: PedidoData;
  items: RequestItem[];
}

export function pedidoTotals(items: RequestItem[]) {
  let sem = 0;
  let ipi = 0;
  for (const it of items) {
    const s = Math.round(num(it.quantidadeConfirmada) * num(it.valorUnitario) * 100) / 100;
    sem += s;
    ipi += Math.round(s * (num(it.ipiPercent) / 100) * 100) / 100;
  }
  return { sem, ipi, total: sem + ipi };
}

export async function generatePedidoPDF({ client, pedido, items }: PedidoPdfInput) {
  const missing = items.flatMap((item, index) =>
    typeof item.quantidadeConfirmada !== "number" || item.quantidadeConfirmada <= 0
      ? [`Item #${index + 1} (${item.nomeProduto?.trim() || item.codigoItem?.trim() || "sem nome"})`]
      : [],
  );
  if (missing.length) throw new Error(`Informe uma Quantidade maior que zero para: ${missing.join(", ")}.`);

  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 32;
  const innerW = pageW - margin * 2;
  const bottom = pageH - 50;
  const logo = await loadLogo();
  const logoSize = (maxW: number, maxH: number) => {
    if (!logo) return { w: 0, h: 0 };
    const r = Math.min(maxW / logo.w, maxH / logo.h);
    return { w: logo.w * r, h: logo.h * r };
  };
  let y = margin;

  // Cabeçalho
  if (logo) {
    const s = logoSize(150, 44);
    try { doc.addImage(logo.data, "PNG", margin, y, s.w, s.h); } catch { /* ignore */ }
  }
  doc.setTextColor(...DARK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("PEDIDO DE PRODUÇÃO", pageW - margin, y + 20, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...GREY);
  const sub = [`Nº ${pedido.numeroPedido || "—"}`, clean(pedido.guiaOP) ? `Guia O.P. ${pedido.guiaOP}` : ""].filter(Boolean).join("  ·  ");
  doc.text(sub, pageW - margin, y + 36, { align: "right" });
  y += 56;

  // Faixa laranja do cliente
  const marca = clean(client.nomeFantasia) || clean(client.name) || "—";
  const cnpj = clean(client.cnpj) ? formatCNPJ(client.cnpj) : "—";
  const ie = clean(client.inscricaoEstadual) || "—";
  doc.setFillColor(...ORANGE);
  doc.rect(margin, y, innerW, 26, "F");
  doc.setTextColor(...WHITE);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  const left = doc.splitTextToSize(`CLIENTE: ${marca.toUpperCase()}`, innerW * 0.55)[0] ?? "";
  doc.text(left, margin + 8, y + 17);
  doc.setFontSize(9);
  doc.text(`CNPJ: ${cnpj}  |  IE: ${ie}`, pageW - margin - 8, y + 17, { align: "right" });
  y += 40;

  // Bloco de dados
  const field = (x: number, w: number, label: string, value: string) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...DARK);
    doc.text(label, x, y);
    const lw = doc.getTextWidth(label) + 4;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...GREY);
    const lines = doc.splitTextToSize(value || "—", w - lw);
    doc.text(lines.slice(0, 3), x + lw, y);
    return Math.min(lines.length, 3);
  };
  const half = innerW / 2;
  const lx = margin + 4;
  const rx = margin + half + 4;
  let n = field(lx, innerW - 8, "RAZÃO SOCIAL:", clean(client.name));
  y += 13 * n + 2;
  n = Math.max(
    field(lx, half - 8, "NEGOCIANTE:", clean(client.representante)),
    field(rx, half - 8, "COMISSÃO (%):", clean(client.comissao) ? `${client.comissao}%` : "—"),
  );
  y += 13 * n + 2;
  field(lx, half - 8, "DATA DE ENTRADA DO PEDIDO:", fmtDate(pedido.dataEntrada));
  field(rx, half - 8, "DATA PREVISTA DE ENTREGA:", fmtDate(pedido.previsaoEntrega));
  y += 20;

  // Especificações
  const cols = [
    { key: "codigo", label: "CÓDIGO", w: innerW * 0.17, align: "left" as const },
    { key: "item", label: "ITEM", w: innerW * 0.29, align: "left" as const },
    { key: "qtd", label: "QUANTIDADE", w: innerW * 0.13, align: "right" as const },
    { key: "vu", label: "VALOR UNITÁRIO", w: innerW * 0.14, align: "right" as const },
    { key: "ipi", label: "IPI %", w: innerW * 0.09, align: "right" as const },
    { key: "total", label: "VALOR TOTAL DO ITEM", w: innerW * 0.18, align: "right" as const },
  ];
  const tableHeader = () => {
    doc.setFillColor(...GREY);
    doc.rect(margin, y, innerW, 18, "F");
    doc.setTextColor(...WHITE);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("ESPECIFICAÇÕES", margin + innerW / 2, y + 12.5, { align: "center" });
    y += 18;
    doc.setFillColor(...ORANGE);
    doc.rect(margin, y, innerW, 22, "F");
    doc.setFontSize(7.5);
    let cx = margin;
    cols.forEach((c) => {
      doc.text(c.label, c.align === "right" ? cx + c.w - 5 : cx + 5, y + 14, { align: c.align });
      cx += c.w;
    });
    y += 22;
  };
  tableHeader();

  doc.setFontSize(8.5);
  items.forEach((it, i) => {
    const qtd = num(it.quantidadeConfirmada);
    const vu = num(it.valorUnitario);
    const ipi = num(it.ipiPercent);
    const sem = Math.round(qtd * vu * 100) / 100;
    const total = sem + Math.round(sem * (ipi / 100) * 100) / 100;
    doc.setFont("helvetica", "normal");
    const nameLines = doc.splitTextToSize(
      `${it.nomeProduto || "—"}${it.necessitaMockup ? " [REQUER MOCKUP]" : ""}`,
      cols[1].w - 10,
    ).slice(0, 3) as string[];
    const codeLines = doc.splitTextToSize(it.codigoItem || "—", cols[0].w - 10).slice(0, 2) as string[];
    const rowH = Math.max(20, 8 + Math.max(nameLines.length, codeLines.length) * 10.5);
    if (y + rowH > bottom) {
      doc.addPage();
      y = margin;
      tableHeader();
      doc.setFontSize(8.5);
    }
    if (i % 2 === 1) {
      doc.setFillColor(...SOFTBG);
      doc.rect(margin, y, innerW, rowH, "F");
    }
    doc.setDrawColor(...LINE);
    doc.line(margin, y + rowH, margin + innerW, y + rowH);
    const values: Record<string, string | string[]> = {
      codigo: codeLines.length ? codeLines : "—",
      item: nameLines,
      qtd: qtd ? qtd.toLocaleString("pt-BR") : "—",
      vu: vu ? vu.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 4 }) : "—",
      ipi: `${ipi.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}%`,
      total: brl(total),
    };
    let cx = margin;
    cols.forEach((c) => {
      doc.setTextColor(...DARK);
      doc.setFont("helvetica", c.key === "total" ? "bold" : "normal");
      doc.text(values[c.key] ?? "", c.align === "right" ? cx + c.w - 5 : cx + 5, y + 13, { align: c.align });
      cx += c.w;
    });
    y += rowH;
  });
  if (items.length === 0) {
    doc.setTextColor(...GREY);
    doc.text("Nenhum item no pedido.", margin + 6, y + 14);
    y += 20;
  }

  // Subtotais
  const t = pedidoTotals(items);
  if (y + 90 > bottom) { doc.addPage(); y = margin; }
  y += 10;
  const boxW = innerW * 0.5;
  const boxX = margin + innerW - boxW;
  const totalRow = (label: string, value: string, invert = false) => {
    doc.setFillColor(...(invert ? DARK : SOFTBG));
    doc.rect(boxX, y, boxW * 0.62, 22, "F");
    doc.setFillColor(...(invert ? ORANGE : SOFTBG));
    doc.rect(boxX + boxW * 0.62, y, boxW * 0.38, 22, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...(invert ? WHITE : DARK));
    doc.text(label, boxX + 8, y + 14.5);
    doc.setTextColor(...(invert ? WHITE : ORANGE));
    doc.text(value, boxX + boxW - 8, y + 14.5, { align: "right" });
    y += 24;
  };
  totalRow("VALOR TOTAL DO PEDIDO SEM IPI:", brl(t.sem));
  totalRow("VALOR DO IPI:", brl(t.ipi));
  totalRow("VALOR TOTAL COM IPI:", brl(t.total), true);
  y += 12;

  // Rodapé de dados
  const footer: [string, string][] = [
    ["ENDEREÇO FISCAL:", clean(client.address)],
    ["ENDEREÇO DE ENTREGA:", clean(client.enderecoEntrega) || clean(client.address)],
    ["VIA DE FATURAMENTO:", clean(pedido.viaFaturamento) || clean(client.faturamento)],
    ["TIPO DE NOTA:", clean(pedido.tipoNota)],
    ["CONDIÇÃO DE PAGAMENTO:", clean(client.condicaoPagamento)],
    ["E-MAIL:", clean(client.email)],
  ];
  for (const [label, value] of footer) {
    if (y + 30 > bottom) { doc.addPage(); y = margin; }
    const lines = field(lx, innerW - 8, label, value);
    y += 13 * lines + 2;
  }
  y += 6;

  const pt = pedidoTotals(items);
  const ent = calcEntrada(pt.sem, pt.total, pedido.percentualEntrada);
  const brlPdf = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const entLines = ent.valorEntrada !== null ? [
    `Valor de ${ent.percentualEntrada!.toLocaleString("pt-BR")}% de Entrada: R$ ${brlPdf(ent.valorEntrada)}`,
    `Saldo Restante (${(100 - ent.percentualEntrada!).toLocaleString("pt-BR")}%): R$ ${brlPdf(ent.saldoRestante ?? 0)} + Excedente produtivo`,
  ] : [];
  if (pedido.observacoes?.trim() || entLines.length) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    const obs = [
      ...(pedido.observacoes?.trim() ? (doc.splitTextToSize(`OBS.: ${pedido.observacoes.trim()}`, innerW - 16) as string[]) : []),
      ...entLines.flatMap((l) => doc.splitTextToSize(l, innerW - 16) as string[]),
    ];
    const h = 12 + obs.length * 11.5;
    if (y + h > bottom) { doc.addPage(); y = margin; }
    doc.setFillColor(253, 244, 238);
    doc.setDrawColor(...ORANGE);
    doc.rect(margin, y, innerW, h, "FD");
    doc.setTextColor(...ORANGE);
    doc.text(obs, margin + 8, y + 15);
    y += h + 8;
  }

  // Rodapé inferior em todas as páginas
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    const fy = pageH - 34;
    doc.setDrawColor(...LINE);
    doc.line(margin, fy - 8, margin + innerW, fy - 8);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...GREY);
    doc.text(`Gerado em ${new Date().toLocaleDateString("pt-BR")}${pages > 1 ? `  ·  Página ${p}/${pages}` : ""}`, margin, fy + 6);
    if (logo) {
      const s = logoSize(80, 20);
      try { doc.addImage(logo.data, "PNG", pageW - margin - s.w, fy - 4, s.w, s.h); } catch { /* ignore */ }
    } else {
      doc.text("Formapack · Premium Packaging", pageW - margin, fy + 6, { align: "right" });
    }
  }

  doc.save(`Pedido-${(pedido.numeroPedido || "sem-numero").replace(/[^\w.-]+/g, "_")}.pdf`);
}
