import { substratoNomeOf } from "./substratos";
import { jsPDF } from "jspdf";
import logoUrl from "@/assets/formapack-logo.png";
import { FINISHINGS, MATERIALS, MODELS, CATEGORIES, finishingLabel } from "./pricing";
import { getEngineeringComponents, type PackagingRequest, type RequestItem } from "./requests";
import { clientDisplayName, formatCNPJ } from "./client-mapping";
import { containDrawing, sodComponentPages, sodGridLayout, sodComponentKnifeCodes, sodClientObservation, existingKnife } from "./sod-pdf-layout";

import { registerSodFonts } from "./sod-pdf-fonts";

export async function loadLogoDataURL(): Promise<string | null> {
  try {
    const res = await fetch(logoUrl);
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onloadend = () => resolve(typeof r.result === "string" ? r.result : null);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

const BRAND = { r: 14, g: 138, b: 76 };
const TEXT = { r: 30, g: 38, b: 51 };
const MUTED = { r: 110, g: 120, b: 132 };
const SOFT = { r: 220, g: 224, b: 228 };

export interface BriefingPdfOptions {
  /** Original item indexes to export; omitted = all items. */
  itemIndexes?: number[];
  includeCover?: boolean;
  /** Appends extra pages right after each product's SOD pages (e.g. internal cost sheet). */
  afterItem?: (doc: jsPDF, item: RequestItem, index: number) => Promise<void> | void;
  footerLabel?: string;
  fileName?: string;
}

export async function generateBriefingPDF(req: PackagingRequest, opts: BriefingPdfOptions = {}): Promise<void> {
  const selected = (opts.itemIndexes ?? req.items.map((_, i) => i))
    .filter(i => i >= 0 && i < req.items.length)
    .sort((a, b) => a - b)
    .map(i => ({ index: i, item: req.items[i]! }));
  const includeCover = opts.includeCover !== false;
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  await registerSodFonts(doc);
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 24;
  const logo = await loadLogoDataURL();
  const palette = {
    ink: [31, 41, 55], muted: [107, 114, 128], green: [11, 110, 79],
    light: [156, 163, 175], notes: [75, 85, 99],
    rule: [220, 224, 228], blue: [0, 112, 153], white: [255, 255, 255], dark: [25, 25, 25],
  } as const;
  const ink = () => doc.setTextColor(...palette.ink);
  const green = () => doc.setTextColor(...palette.green);

  // Wrap every character (including long unbroken codes) and shrink to fit the
  // available rectangle. Nothing is sliced, hidden or placed outside its box.
  const fitText = (text: string, x: number, y: number, w: number, h: number,
    size = 9, style: "normal" | "bold" | "italic" = "normal", align: "left" | "center" | "right" = "left") => {
    doc.setFont("SodNoto", style);
    let lines: string[] = [];
    let fontSize = size;
    for (;;) {
      doc.setFontSize(fontSize);
      lines = doc.splitTextToSize(text || "—", w) as string[];
      if (lines.length * fontSize * 1.16 <= h &&
        lines.every(line => doc.getTextWidth(line) <= w + 0.1)) break;
      fontSize *= 0.94;
    }
    doc.text(lines, align === "center" ? x + w / 2 : align === "right" ? x + w : x, y + fontSize, { lineHeightFactor: 1.16, align });
    return lines.length * fontSize * 1.16;
  };
  const frame = (x: number, y: number, w: number, h: number) => {
    doc.setDrawColor(...palette.green);
    doc.setLineWidth(0.8);
    doc.roundedRect(x, y, w, h, 8, 8);
  };
  const title = (text: string, x: number, y: number, w: number) => {
    green();
    fitText(text, x, y, w, 16, 10, "bold");
    doc.setDrawColor(SOFT.r, SOFT.g, SOFT.b);
    doc.setLineWidth(0.4);
    doc.line(x, y + 18, x + w, y + 18);
  };
  // One shared measurement path keeps every label/value inside its allocated frame.
  const fieldHeight = (value: string, w: number, scale = 1, gap = 4) => {
    doc.setFont("SodNoto", "bold");
    doc.setFontSize(9 * scale);
    const lines = doc.splitTextToSize(value || "—", w) as string[];
    return (10 + lines.length * 9 * 1.16 + gap) * scale;
  };
  const field = (label: string, value: string, x: number, y: number, w: number, gap = 4, scale = 1) => {
    doc.setFont("SodNoto", "normal");
    doc.setFontSize(7.25 * scale);
    doc.setTextColor(...palette.muted);
    doc.text(label.toUpperCase(), x, y + 7.25 * scale);
    ink();
    const height = fieldHeight(value, w, scale, gap);
    fitText(value || "—", x, y + 10 * scale, w, height - (10 + gap) * scale, 9 * scale, "bold");
    return y + height;
  };
  const fieldScale = (entries: [string, string][], w: number, available: number) => {
    let scale = 1;
    while (entries.reduce((sum, [, value]) => sum + fieldHeight(value, w, scale), 0) > available) scale *= 0.96;
    return scale;
  };
  const boxIllustration = (modelId: string, x: number, y: number) => {
    doc.setDrawColor(...palette.light);
    doc.setLineWidth(0.9);
    const path = (points: number[][]) => {
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        if (a && b) doc.line(x + a[0] * 0.36, y + a[1] * 0.36, x + b[0] * 0.36, y + b[1] * 0.36);
      }
    };
    if (modelId.startsWith("sacola")) {
      path([[7, 14], [7, 39], [31, 39], [31, 14], [7, 14]]);
      path([[12, 16], [12, 7], [26, 7], [26, 16]]);
    } else {
      path([[3, 18], [20, 10], [37, 18], [37, 36], [20, 44], [3, 36], [3, 18]]);
      path([[3, 18], [20, 26], [37, 18]]);
      path([[20, 26], [20, 44]]);
      if (modelId.includes("tampa-base")) path([[1, 7], [20, 0], [39, 7], [20, 15], [1, 7]]);
      else if (modelId.includes("gaveta")) path([[12, 39], [12, 46], [29, 46], [29, 39]]);
      else if (modelId.includes("ima") || modelId.includes("acoplada")) path([[8, 15], [8, 2], [30, 2], [30, 15]]);
    }
  };
  const header = (item?: RequestItem, index = 0, page = 0, total = 1) => {
    if (logo) doc.addImage(logo, "PNG", margin, 15, 110, 32);
    ink();
    fitText(req.id, 145, 20, 140, 22, 10, "bold");
    fitText(clientDisplayName(req.client).toUpperCase(), 145, 42, 140, 12, 7, "bold");
    if (!item) {
      fitText("Ficha de Solicitação (SOD)", pageW - 270, 20, 246, 22, 10, "bold");
      return;
    }
    const model = MODELS.find(m => m.id === item.modelId);
    const category = CATEGORIES.find(c => c.id === model?.category);
    const name = item.nomeProduto?.trim() || model?.name || "Embalagem";
    fitText(`#${index + 1}  ${name}`, 290, 12, 320, total > 1 ? 29 : 40, 10, "bold");
    if (total > 1) fitText(`PÁGINA ${page + 1}/${total}`, 290, 43, 180, 12, 7.25, "normal");
    doc.setTextColor(...palette.light);
    fitText(`${model?.name || "Embalagem"} / ${category?.label || "—"}`,
      624, 15, pageW - 624 - margin - 26, 36, 7.5, "normal", "right");
    boxIllustration(item.modelId, pageW - margin - 17, 20);
  };

  // Cover: master client information on the left; index and summary on the right.
  header();
  const top = 62;
  const bottom = pageH - 30;
  const leftW = 290;
  const rightX = margin + leftW + 12;
  const rightW = pageW - margin - rightX;
  frame(margin, top, leftW, bottom - top);
  frame(rightX, top, rightW, bottom - top);
  title("CLIENTE", margin + 12, top + 12, leftW - 24);
  const clientName = [req.client.codigoCliente ? `[${req.client.codigoCliente}]` : "",
    clientDisplayName(req.client).toUpperCase()].filter(Boolean).join(" ");
  const fields: [string, string][] = [
    ["NOME FANTASIA", clientName], ["RAZÃO SOCIAL", req.client.name || "—"], ["CNPJ", formatCNPJ(req.client.cnpj)],
    ["REPRESENTANTE", req.client.representante], ["FATURAMENTO", req.client.faturamento],
    ["INSCRIÇÃO ESTADUAL", req.client.inscricaoEstadual || "—"], ["COMISSÃO (%)", req.client.comissao],
    ["ENDEREÇO FISCAL", req.client.address], ["CONDIÇÃO DE PAGAMENTO", req.client.condicaoPagamento],
    ["E-MAILS DE COBRANÇA", req.client.email?.split(/[;,\s]+/).filter(Boolean).join("\n") || "—"], ["ESTADO DE FATURAMENTO (UF)", req.client.estadoFaturamento],
  ];
  const clientExtra = req.client as unknown as Record<string, unknown>;
  const observation = [clientExtra.observacoes, clientExtra.observations, clientExtra.obs].find(value => typeof value === "string" && value.trim());
  if (typeof observation === "string") fields.push(["OBS:", sodClientObservation(observation)]);
  const clientScale = fieldScale(fields, leftW - 24, bottom - top - 48);
  let clientY = top + 38;
  for (const [label, value] of fields) {
    clientY = field(label, value || "—", margin + 12, clientY, leftW - 24, 4, clientScale);
  }
  title("ÍNDICE — EMBALAGENS", rightX + 12, top + 12, rightW - 24);
  const indexText = selected.map(({ item, index: i }) => {
    const model = MODELS.find(m => m.id === item.modelId);
    const cat = CATEGORIES.find(c => c.id === model?.category);
    return `#${i + 1}  ${cat?.label || "Embalagem"} — ${item.nomeProduto?.trim() || model?.name || "Embalagem"}  ·  ${item.length}×${item.width}×${item.height} mm`;
  }).join("\n\n") || "Nenhuma embalagem cadastrada.";
  ink();
  fitText(indexText, rightX + 12, top + 42, rightW - 24, bottom - top - 152, 9, "normal");
  title("RESUMO DA SOLICITAÇÃO", rightX + 12, bottom - 102, rightW - 24);
  const summaryY = bottom - 76;
  const summaryNext = field("STATUS", req.status, rightX + 12, summaryY, rightW / 2 - 24, 3);
  field("CRIADA EM", new Date(req.createdAt).toLocaleString("pt-BR"), rightX + 12, summaryNext, rightW / 2 - 24, 0);
  const otherNext = field("EMBALAGENS", selected.length === req.items.length ? `${req.items.length} item(s)` : `${selected.length} de ${req.items.length} item(s)`, rightX + rightW / 2, summaryY, rightW / 2 - 12, 3);
  field("ATUALIZADA EM", new Date(req.updatedAt).toLocaleString("pt-BR"), rightX + rightW / 2, otherNext, rightW / 2 - 12, 0);

  // Pré-carrega em paralelo todos os desenhos/fotos antes de montar as páginas.
  await Promise.all(selected.map(s => s.item).flatMap(item => [
    item.engineering?.fotoPrototipoUrl,
    ...getEngineeringComponents(item.engineering).map(c => c.desenhoTecnicoUrl),
  ]).filter((u): u is string => !!u).map(u => loadImage(u)));
  for (const { index, item } of selected) {
    const model = MODELS.find(m => m.id === item.modelId);
    const cat = CATEGORIES.find(c => c.id === model?.category);
    const mat = MATERIALS.find(m => m.id === item.material);
    const components = getEngineeringComponents(item.engineering).map(c => ({
      ...c,
      faca_existente: existingKnife(c, req.f8?.forms[`${item.itemId}::${c.nome.trim()}`]),
    }));
    const pages = sodComponentPages(components);
    const knifeCodes = sodComponentKnifeCodes(components);
    const prototype = item.engineering?.fotoPrototipoUrl
      ? await loadImage(item.engineering.fotoPrototipoUrl) : null;
    const finishes = item.finishings.filter(id => FINISHINGS.find(f => f.id === id)?.group !== "printing")
      .map(id => finishingLabel(id));
    const specFields: [string, string][] = [
      ["DIMENSÕES (C×L×A MM)", `${item.length} × ${item.width} × ${item.height}`],
      ["QUANTIDADE", `${item.quantity || "—"} un.`], ["CATEGORIA", cat?.label || "—"],
      ["SUBSTRATO / PAPEL", `${mat?.label || item.material || "—"}${item.papelEspecialDetalhe ? ` — ${item.papelEspecialDetalhe}` : ""}`],
      ["ACOPLAMENTO", item.acoplamento ? `Paraná ${item.acoplamento}` : "—"],
      ["CORES", item.cores || "—"],
      ...(item.designerResponsavel ? [["DESIGNER RESPONSÁVEL", item.designerResponsavel] as [string, string]] : []),
    ];
    const finishFields: [string, string][] = [
      ["ACABAMENTOS", finishes.map(name => `• ${name}`).join("\n") || "—"],
      ...(item.hotstampingCor ? [["COR DO HOTSTAMPING", item.hotstampingCor] as [string, string]] : []),
      ...(item.hotRelevoFormato ? [["FORMATO DO CLICHÊ", item.hotRelevoFormato] as [string, string]] : []),
      ...(item.cordaoOutrosDetalhe ? [["CORDÃO (OUTROS)", item.cordaoOutrosDetalhe] as [string, string]] : []),
    ];
    const notes: [string, string][] = [
      ["OBSERVAÇÕES DO COMERCIAL", item.observations || "—"],
      ["OBSERVAÇÕES DO DESENVOLVIMENTO", item.engineering?.observacoesEngenharia || item.engineering?.observacoesTecnicas || "—"],
    ];
    const noteW = (pageW - margin * 2 - 10) / 2;
    doc.setFont("SodNoto", "italic");
    doc.setFontSize(8.25);
    const noteLines = notes.map(([, value]) => doc.splitTextToSize(value, noteW - 18) as string[]);
    const notesH = Math.min(130, Math.max(72, ...noteLines.map(lines => 42 + lines.length * 8.25 * 1.16)));

    for (const [pageIndex, pageComponents] of pages.entries()) {
      doc.addPage();
      header(item, index, pageIndex, pages.length);
      const specW = 190;
      const gridX = margin + specW + 10;
      const gridW = pageW - margin - gridX;
      const blockBottom = pageH - 30 - notesH - 10;
      const blockH = blockBottom - top;
      frame(margin, top, specW, blockH);
      title("ESPECIFICAÇÕES", margin + 10, top + 10, specW - 20);
      const specAvailable = blockH - 48 - (prototype ? 85 : 0);
      const specScale = fieldScale([...specFields, ...finishFields], specW - 20, specAvailable);
      let specY = top + 36;
      for (const [label, value] of specFields) specY = field(label, value, margin + 10, specY, specW - 20, 4, specScale);
      doc.setDrawColor(...palette.rule);
      doc.line(margin + 10, specY, margin + specW - 10, specY);
      specY += 6;
      for (const [label, value] of finishFields) specY = field(label, value, margin + 10, specY, specW - 20, 4, specScale);
      if (prototype) {
        const box = containDrawing(prototype.w, prototype.h, specW - 20, 65);
        green();
        fitText("PROTÓTIPO / AMOSTRA", margin + 10, blockBottom - 85, specW - 20, 12, 7, "bold");
        doc.addImage(prototype.dataUrl, prototype.format, margin + (specW - box.width) / 2,
          blockBottom - 70 + (65 - box.height) / 2, box.width, box.height);
      }
      doc.setDrawColor(SOFT.r, SOFT.g, SOFT.b);
      doc.roundedRect(gridX, top, gridW, blockH, 8, 8);
      title("DESENHO TÉCNICO / APROVEITAMENTO", gridX + 12, top + 9, gridW - 24);
      // Compute the black code bar height from its complete contents first.
      const codeText = `Cód. Facas: ${knifeCodes.join(" / ") || "—"}`;
      doc.setFont("SodNoto", "bold");
      doc.setFontSize(8);
      const codeLines = doc.splitTextToSize(codeText, gridW - 140) as string[];
      const codeH = Math.max(22, Math.min(55, codeLines.length * 9.3 + 8));
      const gridTop = top + 33;
      const gridBottom = blockBottom - codeH - 6;
      const { cols, rows } = sodGridLayout(pageComponents.length);
      const cellW = (gridW - 24) / cols;
      const cellH = (gridBottom - gridTop) / rows;
      const cellLeft = gridX + 12;
      for (const [cellIndex, cmp] of pageComponents.entries()) {
        const x = cellLeft + (cellIndex % cols) * cellW;
        const y = gridTop + Math.floor(cellIndex / cols) * cellH;
        doc.setDrawColor(SOFT.r, SOFT.g, SOFT.b);
        doc.rect(x, y, cellW, cellH);
        const name = `${cmp.nome || `Componente ${pageIndex * 4 + cellIndex + 1}`} — ${substratoNomeOf(cmp) || "Substrato não informado"}${cmp.papelEspecialDetalhe ? ` — ${cmp.papelEspecialDetalhe}` : ""}`;
        const nameH = cmp.faca_existente === true ? 35 : 23;
        const yieldH = 20;
        doc.setFillColor(...palette.green);
        doc.rect(x, y, cellW, nameH, "F");
        doc.setTextColor(255, 255, 255);
        fitText(name, x + 6, y + 3, cellW - 12, 17, 8.5, "bold", "center");
        if (cmp.faca_existente === true) {
          fitText("(FACA EXISTENTE)", x + 6, y + 22, cellW - 12, 10, 8, "italic", "center");
        }
        const imageY = y + nameH + 4;
        // Single/double-component sheets let the drawing grow to fill the taller cell.
        const imageH = rows === 1 ? cellH - nameH - yieldH - 8 : Math.min(pageH / 4, cellH - nameH - yieldH - 8);
        const img = cmp.desenhoTecnicoUrl ? await loadImage(cmp.desenhoTecnicoUrl) : null;
        if (img) {
          const box = containDrawing(img.w, img.h, cellW - 16, imageH);
          doc.addImage(img.dataUrl, img.format, x + (cellW - box.width) / 2,
            imageY + (imageH - box.height) / 2, box.width, box.height);
        } else {
          doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
          fitText(cmp.desenhoTecnicoUrl ? "Desenho técnico indisponível." : "Aguardando desenho técnico.",
            x + 12, imageY + imageH / 2 - 7, cellW - 24, 20, 8, "italic");
        }
        doc.setFillColor(0, 112, 153);
        doc.rect(x, y + cellH - yieldH, cellW, yieldH, "F");
        doc.setTextColor(255, 255, 255);
        fitText(cmp.aproveitamento || "Aproveitamento não informado", x + 6, y + cellH - yieldH + 3,
          cellW - 12, yieldH - 6, 8.5, "bold", "center");
      }
      if (!pageComponents.length) {
        ink();
        fitText("Aguardando componentes e desenhos técnicos da Engenharia.", cellLeft + 10,
          gridTop + 10, gridW - 44, 40, 10);
      }
      doc.setFillColor(25, 25, 25);
      doc.rect(gridX, blockBottom - codeH, gridW, codeH, "F");
      doc.setTextColor(255, 255, 255);
      fitText(codeText, gridX + 10, blockBottom - codeH + 4, gridW - 140, codeH - 8, 8, "bold");
      if (pages.length > 1) fitText(`PÁGINA ${pageIndex + 1}/${pages.length}`, gridX + gridW - 118,
        blockBottom - codeH + 4, 108, codeH - 8, 9, "bold", "right");
      const notesY = blockBottom + 10;
      for (const [i, [label]] of notes.entries()) {
        const x = margin + i * (noteW + 10);
        frame(x, notesY, noteW, notesH);
        title(label, x + 9, notesY + 6, noteW - 18);
        doc.setTextColor(...palette.notes);
        fitText(notes[i]?.[1] || "—", x + 9, notesY + 30, noteW - 18, notesH - 38, 8.25, "italic");
      }
    }
    if (opts.afterItem) await opts.afterItem(doc, item, index);
  }
  if (!includeCover && doc.getNumberOfPages() > 1) doc.deletePage(1);
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFont("SodNoto", "normal");
    doc.setFontSize(7);
    doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
    doc.text(`${opts.footerLabel ?? `Formapack — SOD ${req.id}`} · página ${p}/${total}`, pageW / 2, pageH - 12, { align: "center" });
  }
  if (opts.fileName) { doc.save(opts.fileName); return; }
  doc.save(`FichaTecnica-${req.id}-${(req.client.name || "cliente").replace(/\s+/g, "_")}.pdf`);
}

async function toPngBlob(blob: Blob): Promise<Blob | null> {
  try {
    const bmp = await createImageBitmap(blob);
    const c = document.createElement("canvas");
    c.width = bmp.width; c.height = bmp.height;
    c.getContext("2d")?.drawImage(bmp, 0, 0);
    return await new Promise((r) => c.toBlob((b) => r(b), "image/png"));
  } catch {
    return null;
  }
}

type LoadedImage = { dataUrl: string; format: "PNG" | "JPEG"; w: number; h: number };
const imageCache = new Map<string, Promise<LoadedImage | null>>();
function loadImage(url: string): Promise<LoadedImage | null> {
  let p = imageCache.get(url);
  if (!p) {
    // Máx. 3 s por imagem: se não carregar, segue com o placeholder "indisponível".
    const timed = Promise.race([
      loadImageUncached(url).catch(() => null),
      new Promise<null>((r) => setTimeout(() => r(null), 3000)),
    ]);
    p = timed.then((r) => { if (!r) imageCache.delete(url); return r; });
    imageCache.set(url, p);
  }
  return p;
}

async function loadImageUncached(url: string): Promise<LoadedImage | null> {
  try {
    // Bucket é privado: baixa pelo Storage autenticado a partir do caminho permanente.
    const { fetchStorageFileBlob } = await import("./uploads");
    let blob = url.startsWith("data:") ? await (await fetch(url)).blob() : await fetchStorageFileBlob(url);
    if (!blob || !blob.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif)$/i.test(url)) return null;
    if (!/image\/(png|jpe?g)/i.test(blob.type)) blob = (await toPngBlob(blob)) ?? blob;
    const dataUrl: string = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onloadend = () => resolve(typeof r.result === "string" ? r.result : "");
      r.onerror = () => reject(new Error("read"));
      r.readAsDataURL(blob);
    });
    if (!dataUrl) return null;
    const isPng = /image\/png/i.test(blob.type) || /^data:image\/png/i.test(dataUrl);
    const format: "PNG" | "JPEG" = isPng ? "PNG" : "JPEG";
    const dims = await new Promise<{ w: number; h: number } | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
    if (!dims || !dims.w || !dims.h) return null;
    return { dataUrl, format, w: dims.w, h: dims.h };
  } catch {
    return null;
  }
}

// =============================================================================
// PROPOSTA COMERCIAL — PDF do orçamento
// =============================================================================
const PROP_BRAND = { r: 45, g: 106, b: 79 }; // #2D6A4F

export interface ProposalQuote {
  quantidade: number;
  precoUnitario: number;
  precoVendaTotal: number;
}

export interface ProposalPDFInput {
  req: PackagingRequest;
  item: RequestItem;
  quotes: ProposalQuote[];
}

function brlFmt(n: number): string {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export async function generateProposalPDF({ req, item, quotes }: ProposalPDFInput): Promise<void> {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 48;

  const logo = await loadLogoDataURL();
  if (logo) {
    try { doc.addImage(logo, "PNG", margin, margin, 120, 34); } catch { /* ignore */ }
  }

  // Título
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(PROP_BRAND.r, PROP_BRAND.g, PROP_BRAND.b);
  doc.text("Proposta Comercial", pageW - margin, margin + 14, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
  doc.text(req.id, pageW - margin, margin + 30, { align: "right" });
  doc.text(new Date().toLocaleDateString("pt-BR"), pageW - margin, margin + 42, { align: "right" });

  // Linha
  doc.setDrawColor(PROP_BRAND.r, PROP_BRAND.g, PROP_BRAND.b);
  doc.setLineWidth(1.4);
  doc.line(margin, margin + 60, pageW - margin, margin + 60);

  let y = margin + 90;

  // Dados do cliente
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
  doc.text("CLIENTE", margin, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(clientDisplayName(req.client, "—"), margin, y);
  y += 14;
  doc.setFontSize(9);
  doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
  const sub: string[] = [];
  if (req.client.cnpj) sub.push(`CNPJ ${req.client.cnpj}`);
  if (req.client.representante) sub.push(`Representante: ${req.client.representante}`);
  if (sub.length) { doc.text(sub.join("  ·  "), margin, y); y += 14; }

  y += 14;

  // Produto
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
  doc.text("PRODUTO", margin, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.text(item.nomeProduto?.trim() || MODELS.find((m) => m.id === item.modelId)?.name || "Item", margin, y);
  y += 16;
  doc.setFontSize(9);
  doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
  const matLabel = MATERIALS.find((m) => m.id === item.material)?.label || item.material || "—";
  const dims = [item.length, item.width, item.height].filter((n) => Number(n) > 0);
  const meta = [
    `Material: ${matLabel}`,
    item.cores ? `Cores: ${item.cores}` : null,
    dims.length ? `Medidas: ${dims.join(" × ")} mm` : null,
  ].filter(Boolean) as string[];
  if (meta.length) { doc.text(meta.join("  ·  "), margin, y); y += 14; }

  y += 22;

  // ESPECIFICAÇÕES TÉCNICAS
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
  doc.text("ESPECIFICAÇÕES TÉCNICAS", margin, y);
  y += 14;

  const specs: Array<[string, string]> = [];
  if (item.necessitaMockup) specs.push(["Mockup", "REQUER MOCKUP EM BRANCO"]);
  specs.push(["Substrato / Papel", matLabel]);
  if (item.cores) specs.push(["Impressão (cores)", item.cores]);
  const compsForSpec = getEngineeringComponents(item.engineering);
  if (compsForSpec.length > 1) {
    specs.push([
      "Componentes técnicos",
      compsForSpec
        .map((c, i) => `${i + 1}. ${c.nome || `Componente ${i + 1}`}${c.aproveitamento ? ` (${c.aproveitamento})` : ""}`)
        .join("  ·  "),
    ]);
  } else if (item.aproveitamento) {
    specs.push(["Aproveitamento", item.aproveitamento]);
  }
  const acabLabels = item.finishings
    .map((id) => finishingLabel(id))
    .filter(Boolean) as string[];
  specs.push(["Acabamentos", acabLabels.length ? acabLabels.join(", ") : "Nenhum"]);
  if (dims.length) specs.push(["Medidas (C×L×A)", `${dims.join(" × ")} mm`]);

  doc.setFontSize(9);
  for (const [k, v] of specs) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
    doc.text(`${k}:`, margin, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
    const wrapped = doc.splitTextToSize(v, pageW - margin * 2 - 130);
    doc.text(wrapped, margin + 130, y);
    y += Math.max(12, wrapped.length * 11);
  }

  y += 16;

  // FAIXA DE PREÇO — verde escuro, largura total
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
  doc.text("VALORES E TIRAGENS", margin, y);
  y += 12;

  const rowH = 54;
  for (const q of quotes) {
    if (y + rowH > pageH - margin - 110) {
      doc.addPage();
      y = margin;
    }
    // Fundo pastel ultra-leve (#F4FBF7)
    doc.setFillColor(244, 251, 247);
    doc.roundedRect(margin, y, pageW - margin * 2, rowH, 4, 4, "F");
    // Borda lateral verde escura (#2D6A4F)
    doc.setFillColor(PROP_BRAND.r, PROP_BRAND.g, PROP_BRAND.b);
    doc.rect(margin, y, 4, rowH, "F");

    // Texto medium (helvetica normal) verde escuro
    doc.setTextColor(PROP_BRAND.r, PROP_BRAND.g, PROP_BRAND.b);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(17);
    const qtdText = `${q.quantidade.toLocaleString("pt-BR")} un.`;
    const unitText = `${brlFmt(q.precoUnitario)} / un.`;
    doc.text(qtdText, margin + 18, y + 30);
    doc.text(unitText, pageW - margin - 18, y + 30, { align: "right" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
    doc.text(`Total: ${brlFmt(q.precoVendaTotal)}`, pageW - margin - 18, y + 46, { align: "right" });
    y += rowH + 10;
  }

  // CONDIÇÕES GERAIS — rodapé
  const footerY = pageH - margin - 90;
  doc.setDrawColor(SOFT.r, SOFT.g, SOFT.b);
  doc.setLineWidth(0.5);
  doc.line(margin, footerY, pageW - margin, footerY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
  doc.text("CONDIÇÕES GERAIS", margin, footerY + 16);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
  const cond = [
    "• Prazo de entrega: até 30 dias úteis após aprovação de arte final e amostra física.",
    "• Variação de produção aceita: ±10% sobre a quantidade contratada (padrão gráfico).",
    "• Validade desta proposta: 20 dias corridos a partir da data de emissão.",
    "• Preços em Reais (BRL), impostos inclusos. Frete não incluso, salvo indicação em contrário.",
  ];
  let cy = footerY + 30;
  for (const line of cond) {
    doc.text(line, margin, cy);
    cy += 12;
  }

  const filename = `Proposta_${req.id}_${(item.nomeProduto || "item").replace(/[^a-z0-9]+/gi, "_")}.pdf`;
  doc.save(filename);
}

// =============================================================================
// PROPOSTA UNIFICADA — múltiplos itens em um único PDF
// =============================================================================
export interface UnifiedProposalItem {
  item: RequestItem;
  quotes: ProposalQuote[];
}

export interface UnifiedProposalInput {
  req: PackagingRequest;
  items: UnifiedProposalItem[];
}

export async function generateUnifiedProposalPDF({
  req,
  items,
}: UnifiedProposalInput): Promise<void> {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 48;
  const logo = await loadLogoDataURL();

  const drawHeader = () => {
    if (logo) {
      try { doc.addImage(logo, "PNG", margin, margin, 120, 34); } catch { /* ignore */ }
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(PROP_BRAND.r, PROP_BRAND.g, PROP_BRAND.b);
    doc.text("Proposta Comercial", pageW - margin, margin + 14, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
    doc.text(req.id, pageW - margin, margin + 30, { align: "right" });
    doc.text(new Date().toLocaleDateString("pt-BR"), pageW - margin, margin + 42, { align: "right" });
    doc.setDrawColor(PROP_BRAND.r, PROP_BRAND.g, PROP_BRAND.b);
    doc.setLineWidth(1.4);
    doc.line(margin, margin + 60, pageW - margin, margin + 60);
  };

  const drawFooterConditions = () => {
    const footerY = pageH - margin - 90;
    doc.setDrawColor(SOFT.r, SOFT.g, SOFT.b);
    doc.setLineWidth(0.5);
    doc.line(margin, footerY, pageW - margin, footerY);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
    doc.text("CONDIÇÕES GERAIS", margin, footerY + 16);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
    const cond = [
      "• Prazo de entrega: até 30 dias úteis após aprovação de arte final e amostra física.",
      "• Variação de produção aceita: ±10% sobre a quantidade contratada (padrão gráfico).",
      "• Validade desta proposta: 20 dias corridos a partir da data de emissão.",
      "• Preços em Reais (BRL), impostos inclusos. Frete não incluso, salvo indicação em contrário.",
    ];
    let cy = footerY + 30;
    for (const line of cond) { doc.text(line, margin, cy); cy += 12; }
  };

  // Capa: cliente + índice
  drawHeader();
  let y = margin + 90;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
  doc.text("CLIENTE", margin, y);
  y += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(clientDisplayName(req.client, "—"), margin, y);
  y += 14;
  doc.setFontSize(9);
  doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
  const sub: string[] = [];
  if (req.client.cnpj) sub.push(`CNPJ ${req.client.cnpj}`);
  if (req.client.representante) sub.push(`Representante: ${req.client.representante}`);
  if (sub.length) { doc.text(sub.join("  ·  "), margin, y); y += 14; }

  y += 20;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
  doc.text(`PROPOSTA UNIFICADA — ${items.length} produto(s)`, margin, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
  items.forEach((entry, idx) => {
    const nome =
      entry.item.nomeProduto?.trim() ||
      MODELS.find((m) => m.id === entry.item.modelId)?.name ||
      `Item ${idx + 1}`;
    doc.text(`#${idx + 1}  ${nome}`, margin, y);
    y += 14;
  });
  drawFooterConditions();

  // Páginas por item
  for (let idx = 0; idx < items.length; idx++) {
    const { item, quotes } = items[idx];
    doc.addPage();
    drawHeader();
    let py = margin + 90;

    // Cabeçalho do produto
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
    doc.text(`PRODUTO ${idx + 1} DE ${items.length}`, margin, py);
    py += 14;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
    const nome =
      item.nomeProduto?.trim() ||
      MODELS.find((m) => m.id === item.modelId)?.name ||
      `Item ${idx + 1}`;
    doc.text(nome, margin, py);
    py += 18;

    const matLabel = MATERIALS.find((m) => m.id === item.material)?.label || item.material || "—";
    const dims = [item.length, item.width, item.height].filter((n) => Number(n) > 0);

    // Especificações técnicas
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
    doc.text("ESPECIFICAÇÕES TÉCNICAS", margin, py);
    py += 14;

    const specs: Array<[string, string]> = [];
    if (item.necessitaMockup) specs.push(["Mockup", "REQUER MOCKUP EM BRANCO"]);
    specs.push(["Substrato / Papel", matLabel]);
    if (item.cores) specs.push(["Impressão (cores)", item.cores]);
    const compsForSpec = getEngineeringComponents(item.engineering);
    if (compsForSpec.length > 1) {
      specs.push([
        "Componentes técnicos",
        compsForSpec
          .map((c, i) => `${i + 1}. ${c.nome || `Componente ${i + 1}`}${c.aproveitamento ? ` (${c.aproveitamento})` : ""}`)
          .join("  ·  "),
      ]);
    } else if (item.aproveitamento) {
      specs.push(["Aproveitamento", item.aproveitamento]);
    }
    const acabLabels = item.finishings
      .map((id) => finishingLabel(id))
      .filter(Boolean) as string[];
    specs.push(["Acabamentos", acabLabels.length ? acabLabels.join(", ") : "Nenhum"]);
    if (dims.length) specs.push(["Medidas (C×L×A)", `${dims.join(" × ")} mm`]);

    doc.setFontSize(9);
    for (const [k, v] of specs) {
      doc.setFont("helvetica", "bold");
      doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
      doc.text(`${k}:`, margin, py);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
      const wrapped = doc.splitTextToSize(v, pageW - margin * 2 - 130);
      doc.text(wrapped, margin + 130, py);
      py += Math.max(12, wrapped.length * 11);
    }

    py += 16;

    // Faixa de valores — pastel suave
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(TEXT.r, TEXT.g, TEXT.b);
    doc.text("VALORES E TIRAGENS", margin, py);
    py += 12;

    const rowH = 54;
    for (const q of quotes) {
      if (py + rowH > pageH - margin - 110) {
        doc.addPage();
        drawHeader();
        py = margin + 90;
      }
      doc.setFillColor(244, 251, 247);
      doc.roundedRect(margin, py, pageW - margin * 2, rowH, 4, 4, "F");
      doc.setFillColor(PROP_BRAND.r, PROP_BRAND.g, PROP_BRAND.b);
      doc.rect(margin, py, 4, rowH, "F");
      doc.setTextColor(PROP_BRAND.r, PROP_BRAND.g, PROP_BRAND.b);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(17);
      doc.text(`${q.quantidade.toLocaleString("pt-BR")} un.`, margin + 18, py + 30);
      doc.text(`${brlFmt(q.precoUnitario)} / un.`, pageW - margin - 18, py + 30, { align: "right" });
      doc.setFontSize(9);
      doc.setTextColor(MUTED.r, MUTED.g, MUTED.b);
      doc.text(`Total: ${brlFmt(q.precoVendaTotal)}`, pageW - margin - 18, py + 46, { align: "right" });
      py += rowH + 10;
    }

    drawFooterConditions();
  }

  doc.save(`Proposta_Unificada_${req.id}.pdf`);
}

