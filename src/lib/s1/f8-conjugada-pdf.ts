import { jsPDF } from "jspdf";
import type { F8PdfData } from "./f8-pdf";
import { instrucaoConjugada } from "./f8-conjugada";

async function imageData(url?: string | null): Promise<{ data: string; width: number; height: number } | null> {
  if (!url) return null;
  const image = new Image();
  image.crossOrigin = "anonymous";
  return new Promise((resolve) => {
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) { resolve(null); return; }
      context.drawImage(image, 0, 0);
      try { resolve({ data: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height }); }
      catch { resolve(null); }
    };
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

/** Dedicated shared-sheet template: A3 or A4 landscape, no individual QR. */
export async function buildConjugadaPdf(d: F8PdfData): Promise<Blob> {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: d.formatoPdf === "A4" ? "a4" : "a3" });
  const w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight();
  const scale = w / 420;
  const m = 9 * scale, gap = 5 * scale;
  const font = (size: number, bold = false) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size * scale).setTextColor(0);
  const text = (value: string, x: number, y: number, width: number, lines = 3) => {
    doc.text((doc.splitTextToSize(value || "—", width) as string[]).slice(0, lines), x, y);
  };
  const block = (x: number, y: number, width: number, height: number, title: string) => {
    doc.setDrawColor(45).setLineWidth(0.3); doc.rect(x, y, width, height);
    font(9, true); text(title, x + 3 * scale, y + 6 * scale, width - 6 * scale, 1);
    doc.line(x + 3 * scale, y + 9 * scale, x + width - 3 * scale, y + 9 * scale);
  };
  const [logo, montagem] = await Promise.all([imageData(d.logoUrl), imageData(d.artFrenteUrl)]);
  if (!montagem) throw new Error("Não foi possível carregar o preview da montagem. Confira o arquivo antes de exportar.");
  if (logo) doc.addImage(logo.data, "PNG", m, m, 32 * scale, 12 * scale);
  font(8, true); doc.text("FORMAPACK · F8", m, m + 17 * scale);
  const title = /^CONJUGA[ÇC][ÃA]O\s*-/i.test(d.tituloConjugacao ?? "") ? d.tituloConjugacao ?? "" : `CONJUGAÇÃO - ${d.tituloConjugacao || d.cliente}`;
  const badgeX = 65 * scale, badgeW = 195 * scale;
  doc.setFillColor(238, 238, 238).setDrawColor(30); doc.rect(badgeX, m, badgeW, 16 * scale, "FD");
  font(12, true); text(title, badgeX + 4 * scale, m + 6 * scale, badgeW - 8 * scale, 2);
  font(10, true); text(d.cliente, w - 145 * scale, m + 5 * scale, 136 * scale, 2);
  font(7); doc.text(`${d.sodId} · ${d.emissao ? new Date(d.emissao).toLocaleDateString("pt-BR") : ""}`, w - m, m + 16 * scale, { align: "right" });
  const y = 34 * scale, leftW = 132 * scale, previewX = m + leftW + gap, previewW = w - m - previewX;
  const bottomY = h - 78 * scale, bottomH = 62 * scale;
  const field = (label: string, value: string, x: number, cy: number, width: number) => {
    font(6.5); text(label.toUpperCase(), x, cy, width, 1);
    font(9, true); text(value, x, cy + 4 * scale, width, 2);
  };
  block(m, y, leftW, 36 * scale, "1 · INFORMAÇÕES DO PRODUTO");
  field("Produto", d.produto, m + 3 * scale, y + 15 * scale, leftW - 6 * scale);
  field("Representante", d.representante, m + 3 * scale, y + 28 * scale, leftW - 6 * scale);
  const y2 = y + 41 * scale;
  block(m, y2, leftW, 47 * scale, "2 · SUBSTRATO, CORTE E APROVEITAMENTO");
  field("Substrato / Papel", d.substratoReal, m + 3 * scale, y2 + 15 * scale, leftW - 6 * scale);
  field("Faca / Poses", `${d.codigoFaca}${d.faca_existente === true ? " (FACA EXISTENTE)" : ""} · ${d.aproveitamento}`, m + 3 * scale, y2 + 28 * scale, leftW - 6 * scale);
  field("Formato da folha", `${d.formatoAbertoX || "—"} × ${d.formatoAbertoY || "—"} mm`, m + 3 * scale, y2 + 39 * scale, leftW - 6 * scale);
  const y3 = y2 + 52 * scale;
  block(m, y3, leftW, bottomY - gap - y3, "3 · IMPRESSÃO");
  field("Tipo / Lados / Máquina", [d.tipoImpressao, d.ladosImpressao, d.maquinaImpressao].filter(Boolean).join(" · "), m + 3 * scale, y3 + 15 * scale, leftW - 6 * scale);
  field("Referência de cor", d.referenciaCor, m + 3 * scale, y3 + 28 * scale, leftW - 6 * scale);
  font(8); text([d.frente.cromia ? "CMYK" : "", ...d.frente.pantoneList.map((p) => `Pantone ${p.replace(/^PANTONE\s+/i, "").trim() || p}`), ...d.frente.tintasEspeciais].filter(Boolean).join(" · "), m + 3 * scale, y3 + 41 * scale, leftW - 6 * scale, 8);
  block(previewX, y, previewW, bottomY - gap - y, "PREVIEW DA ARTE · MONTAGEM COMBINADA");
  const iw = previewW - 8 * scale, ih = bottomY - gap - y - 17 * scale;
  const ratio = Math.min(iw / montagem.width, ih / montagem.height);
  doc.addImage(montagem.data, "PNG", previewX + (previewW - montagem.width * ratio) / 2, y + 13 * scale + (ih - montagem.height * ratio) / 2, montagem.width * ratio, montagem.height * ratio);
  const c4 = 100 * scale, c5 = 176 * scale, c6 = w - 2 * m - 2 * gap - c4 - c5;
  const x5 = m + c4 + gap, x6 = x5 + c5 + gap;
  block(m, bottomY, c4, bottomH, "4 · ACABAMENTOS");
  font(8); text([d.acabamentos.join(" · "), d.formatoHotRelevo ? `Formato do Clichê: ${d.formatoHotRelevo}` : "", d.acabamentosObs].filter(Boolean).join("\n"), m + 3 * scale, bottomY + 15 * scale, c4 - 6 * scale, 10);
  block(x5, bottomY, c5, bottomH, "5 · INSTRUÇÕES DE PRODUÇÃO");
  font(11, true); const instruction = instrucaoConjugada(d.itensConjugados ?? []);
  const instructionLines = doc.splitTextToSize(instruction, c5 - 8 * scale) as string[];
  doc.text(instructionLines.slice(0, 6), x5 + 4 * scale, bottomY + 16 * scale);
  font(8); const extras = d.observacoesGerais.split("\n").filter((line) => !line.startsWith("CONJUGADO -")).join("\n");
  text(extras, x5 + 4 * scale, bottomY + (20 + Math.min(instructionLines.length, 6) * 4) * scale, c5 - 8 * scale, 4);
  block(x6, bottomY, c6, bottomH, "6 · LISTA DE COMPONENTES");
  const items = d.itensConjugados ?? [];
  const rows = Math.min(items.length, 8), rowH = Math.min(11 * scale, (bottomH - 14 * scale) / Math.max(rows, 1));
  items.slice(0, 8).forEach((item, i) => {
    const cy = bottomY + 14 * scale + i * rowH;
    // Schematic product-type diagrams, not a claim to be the actual dieline.
    doc.setDrawColor(40).setLineWidth(0.25); doc.rect(x6 + 3 * scale, cy, 10 * scale, rowH - 2 * scale);
    if (item.tipo === "Berço") { doc.circle(x6 + 8 * scale, cy + (rowH - 2 * scale) / 2, 1.3 * scale); }
    else { doc.line(x6 + 3 * scale, cy + 2 * scale, x6 + 13 * scale, cy + 2 * scale); }
    font(7, true); text(`${item.poses}X ${item.produto_nome}`, x6 + 16 * scale, cy + 3 * scale, c6 - 19 * scale, 2);
  });
  font(7); doc.text(`Formapack · F8 Conjugada · ${d.formatoPdf || "A3"} · ${d.statusProducao}`, m, h - 7 * scale);
  return doc.output("blob");
}