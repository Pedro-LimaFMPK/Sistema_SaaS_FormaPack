import type { jsPDF } from "jspdf";
import type { PackagingRequest, RequestItem } from "./requests";
import { getEngineeringComponents } from "./requests";
import type { CalcResult } from "./orcamento-calc";
import type { EquipmentAllocation } from "./equipamento-alocacao";
import { formatHours } from "./equipamento-alocacao";
import { formatLimitesEquipamento, type Equipamento } from "./equipamentos";
import { clientDisplayName } from "./client-mapping";
import { ACCESSORY_CATALOG, PROCESS_LABELS } from "./budget-parameters";
import { substratoNomeOf } from "./substratos";
import { MODELS } from "./pricing";

const money = (value: number) => (Number(value) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const num = (value: number) => (Number(value) || 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 });

export interface DossierEntry {
  index: number;
  item: RequestItem;
  results: CalcResult[];
  allocations: EquipmentAllocation[];
}

export interface ValidationDossierInput {
  req: PackagingRequest;
  entries: DossierEntry[];
  equipments: Equipamento[];
  includeCover: boolean;
}

/** Dossiê interno: SOD (Folha A) + memória de cálculo (Folha B) por produto. Nunca enviar ao cliente. */
export async function generateValidationDossierPDF({ req, entries, equipments, includeCover }: ValidationDossierInput): Promise<void> {
  const { generateBriefingPDF, loadLogoDataURL } = await import("./pdf");
  const logo = await loadLogoDataURL();
  const byItem = new Map(entries.map(entry => [entry.item.itemId, entry]));
  await generateBriefingPDF(req, {
    itemIndexes: entries.map(entry => entry.index),
    includeCover,
    footerLabel: `Formapack — Dossiê de Validação [${req.id}]`,
    fileName: `Dossie_Validacao_${req.id}.pdf`,
    afterItem: (doc, item, index) => {
      const entry = byItem.get(item.itemId);
      if (entry) drawCostSheet(doc, { req, item, index, results: entry.results, allocations: entry.allocations, equipments, logo });
    },
  });
}

interface SheetInput {
  req: PackagingRequest; item: RequestItem; index: number; results: CalcResult[];
  allocations: EquipmentAllocation[]; equipments: Equipamento[]; logo: string | null;
}

type Row = { label: string; values: (r: CalcResult) => string; kind?: "subtotal" | "total" | "section" };

function drawCostSheet(doc: jsPDF, { req, item, index, results, allocations, equipments, logo }: SheetInput) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 24;
  const contentW = pageW - margin * 2;
  const bottomLimit = pageH - 26;
  const INK: [number, number, number] = [20, 20, 20];
  const MUTED: [number, number, number] = [80, 80, 80];
  const RULE: [number, number, number] = [170, 170, 170];
  const FILL: [number, number, number] = [232, 232, 232];
  const font = (style: "normal" | "bold" | "italic", size: number, color = INK) => {
    doc.setFont("SodNoto", style); doc.setFontSize(size); doc.setTextColor(...color);
  };
  const product = item.nomeProduto?.trim() || MODELS.find(m => m.id === item.modelId)?.name || "Embalagem";
  let y = 0;

  const header = (continued = false) => {
    doc.addPage();
    if (logo) doc.addImage(logo, "PNG", margin, 15, 96, 28);
    font("bold", 11);
    doc.text(`FOLHA INTERNA DE CUSTOS — VALIDAÇÃO${continued ? " (cont.)" : ""}`, 135, 26);
    font("normal", 8, MUTED);
    doc.text(`${req.id} · ${clientDisplayName(req.client).toUpperCase()} · #${index + 1} ${product}`, 135, 39, { maxWidth: 460 });
    font("bold", 8);
    doc.text("USO INTERNO — NÃO ENVIAR AO CLIENTE", pageW - margin, 24, { align: "right" });
    font("normal", 7, MUTED);
    doc.text(new Date().toLocaleString("pt-BR"), pageW - margin, 36, { align: "right" });
    doc.setDrawColor(...INK); doc.setLineWidth(0.9);
    doc.line(margin, 50, pageW - margin, 50);
    y = 60;
  };
  const ensure = (h: number) => { if (y + h > bottomLimit) header(true); };
  const title = (text: string) => {
    ensure(34);
    font("bold", 9);
    doc.text(text, margin, y + 9);
    y += 14;
  };

  header();

  // Quadro 1 — Recursos e equipamentos.
  title("QUADRO 1 — RECURSOS E EQUIPAMENTOS ALOCADOS");
  const cols = [92, 230, 80, 170, contentW - 572];
  const resHeader = () => {
    doc.setFillColor(...FILL); doc.rect(margin, y, contentW, 14, "F");
    font("bold", 6.8);
    let x = margin;
    ["SETOR", "EQUIPAMENTO / COMPONENTE · ETAPA", "PROD. (UN/H)", "TEMPO ESTIMADO POR TIRAGEM", "LIMITE DE FORMATO"].forEach((l, i) => {
      doc.text(l, x + 4, y + 9.5); x += cols[i]!;
    });
    y += 14;
  };
  resHeader();
  const withEquipment = allocations.filter(a => a.equipamentoId);
  if (!withEquipment.length) {
    font("italic", 7.5, MUTED);
    doc.text("Nenhum equipamento alocado.", margin + 4, y + 10);
    y += 16;
  }
  for (const a of withEquipment) {
    const eq = equipments.find(e => e.id === a.equipamentoId);
    font("normal", 7);
    const eqLines = doc.splitTextToSize(`${a.equipamentoNome} — ${a.componenteNome} · ${a.etapaLabel}`, cols[1]! - 8) as string[];
    const times = results.map(r => {
      const c = r.components.find(cc => cc.id === a.componentId);
      return `${r.quantidade.toLocaleString("pt-BR")} un: ${formatHours(c?.horasEquipamentos[a.etapa] ?? null)}`;
    }).join(" | ");
    const timeLines = doc.splitTextToSize(times || "—", cols[3]! - 8) as string[];
    const limLines = doc.splitTextToSize(eq ? formatLimitesEquipamento(eq) : "—", cols[4]! - 8) as string[];
    const h = Math.max(eqLines.length, timeLines.length, limLines.length) * 8.5 + 5;
    if (y + h > bottomLimit) { header(true); resHeader(); }
    const vals: (string | string[])[] = [a.setor, eqLines, a.produtividadeHora?.toLocaleString("pt-BR") ?? "—", timeLines, limLines];
    let x = margin;
    vals.forEach((v, i) => { font(i === 1 ? "bold" : "normal", 7); doc.text(v, x + 4, y + 8.5, { lineHeightFactor: 1.2 }); x += cols[i]!; });
    doc.setDrawColor(...RULE); doc.setLineWidth(0.3); doc.line(margin, y + h, pageW - margin, y + h);
    y += h;
  }
  y += 8;

  // Quadro 2 + 3 — tabela aberta por tiragem.
  const sodComponents = getEngineeringComponents(item.engineering);
  const comps = results[0]?.components ?? [];
  const rows: Row[] = [];
  const perComp = (i: number, fn: (c: CalcResult["components"][number]) => string) => (r: CalcResult) => {
    const c = r.components[i]; return c ? fn(c) : "—";
  };
  rows.push({ label: "BLOCO A — CARTÃO / SUBSTRATO", values: () => "", kind: "section" });
  comps.forEach((c, i) => {
    const sod = sodComponents.find(s => s.id === c.id) ?? sodComponents.find(s => s.nome === c.nome);
    const sodName = sod ? substratoNomeOf(sod) : undefined;
    const unit = c.substrate.unidadeCobranca === "folha" ? "folha" : "kg";
    const fmt = c.substrate.folhaLarguraMm && c.substrate.folhaAlturaMm ? ` · ${c.substrate.folhaLarguraMm}×${c.substrate.folhaAlturaMm} mm` : "";
    rows.push({
      label: `${c.nome}: ${sodName || c.substrate.label}${c.substrate.gramatura ? ` ${c.substrate.gramatura} g/m²` : ""}${fmt} · ${c.poses} pose(s) · ${money(c.substrate.valorKg)}/${unit}`,
      values: perComp(i, cc => `${num(cc.folhasBrutas)} + ${num(cc.folhasComQuebra - cc.folhasBrutas)} (${cc.folhasBrutas ? Math.round((cc.folhasComQuebra / cc.folhasBrutas - 1) * 100) : 0}%) fl · ${money(cc.custoPapel)}`),
    });
  });
  rows.push({ label: "Subtotal Bloco A", values: r => money(r.blocoA), kind: "subtotal" });

  rows.push({ label: "BLOCO B — IMPRESSÃO, TINTA E HORA-MÁQUINA", values: () => "", kind: "section" });
  comps.forEach((c, i) => {
    if (!c.numCores) return;
    rows.push({ label: `${c.nome}: ${c.numCores} cor(es) — chapas / acerto`, values: perComp(i, cc => `${money(cc.custoChapas)} / ${money(cc.custoSetupKba)}`) });
    rows.push({ label: `${c.nome}: hora-máquina / tinta`, values: perComp(i, cc => `${money(cc.custoHoraMaquina)} / ${money(cc.custoTinta)}`) });
  });
  rows.push({ label: "Subtotal Bloco B", values: r => money(r.blocoB), kind: "subtotal" });

  rows.push({ label: "BLOCO C — ACABAMENTOS E PROCESSOS", values: () => "", kind: "section" });
  comps.forEach((c, i) => {
    (Object.keys(PROCESS_LABELS) as (keyof typeof PROCESS_LABELS)[]).forEach(key => {
      if (!results.some(r => (r.components[i]?.custosProcessos[key] ?? 0) > 0)) return;
      rows.push({ label: `${c.nome}: ${PROCESS_LABELS[key]}`, values: perComp(i, cc => money(cc.custosProcessos[key])) });
    });
    if (results.some(r => (r.components[i]?.custoEquipamentosCaixaRigid ?? 0) > 0)) {
      rows.push({ label: `${c.nome}: Equipamentos Caixa Rígida`, values: perComp(i, cc => money(cc.custoEquipamentosCaixaRigid)) });
    }
  });
  rows.push({ label: "Subtotal Bloco C", values: r => money(r.blocoC), kind: "subtotal" });

  rows.push({ label: "BLOCO D — EMBALAGEM, FERRAMENTAIS E ACESSÓRIOS", values: () => "", kind: "section" });
  rows.push({ label: "Caixas de embarque", values: r => money(r.custoCaixas) });
  const facaLabel = comps.filter(c => c.hasFaca).map(c => `${c.nome}${c.facaExistente ? " (Faca Existente — R$ 0)" : ""}`).join(", ");
  rows.push({ label: `Facas novas${facaLabel ? ` — ${facaLabel}` : ""}`, values: r => money(r.custoFerramental) });
  if (results.some(r => r.custoMontagem > 0)) rows.push({ label: "Montagem manual", values: r => money(r.custoMontagem) });
  ACCESSORY_CATALOG.forEach(acc => {
    if (results.some(r => (r.custosAcessorios[acc.id] ?? 0) > 0)) rows.push({ label: `Acessório: ${acc.nome}`, values: r => money(r.custosAcessorios[acc.id] ?? 0) });
  });
  rows.push({ label: "Subtotal Bloco D", values: r => money(r.blocoD), kind: "subtotal" });

  rows.push({ label: "QUADRO 3 — RESUMO FINANCEIRO E PREÇO FINAL", values: () => "", kind: "section" });
  rows.push({ label: "Custo Industrial Total", values: r => money(r.custoIndustrial), kind: "subtotal" });
  rows.push({ label: "ICMS", values: r => money(r.financeiro.icms) });
  rows.push({ label: "PIS / COFINS", values: r => money(r.financeiro.pis + r.financeiro.cofins) });
  rows.push({ label: "Comissão / Despesas fixas", values: r => money(r.financeiro.despesas) });
  rows.push({ label: "Financeiro / Prazo", values: r => money(r.financeiro.prazo) });
  if (results.some(r => Math.abs(r.financeiro.ajusteIndice || 0) >= 0.01)) rows.push({ label: "Ajuste do índice manual", values: r => money(r.financeiro.ajusteIndice) });
  rows.push({ label: "Lucro líquido", values: r => money(r.financeiro.lucro) });
  rows.push({ label: "PREÇO TOTAL", values: r => money(r.precoVendaTotal), kind: "total" });
  rows.push({ label: "PREÇO UNITÁRIO", values: r => money(r.precoUnitario), kind: "total" });

  title("QUADRO 2 — MEMÓRIA DE CÁLCULO ABERTA (POR TIRAGEM)");
  const labelW = results.length > 2 ? 300 : 360;
  const colW = results.length ? (contentW - labelW) / results.length : contentW - labelW;
  const tableHeader = () => {
    doc.setFillColor(...INK); doc.rect(margin, y, contentW, 14, "F");
    font("bold", 7.2, [255, 255, 255]);
    doc.text("ITEM", margin + 4, y + 9.5);
    results.forEach((r, i) => doc.text(`${r.quantidade.toLocaleString("pt-BR")} un`, margin + labelW + colW * (i + 1) - 4, y + 9.5, { align: "right" }));
    y += 14;
  };
  tableHeader();
  if (!results.length) {
    font("italic", 8, MUTED);
    doc.text("Orçamento sem dados calculáveis para este produto (verifique substrato, gramatura e formato).", margin + 4, y + 11);
    y += 18;
  }
  for (const row of results.length ? rows : []) {
    font(row.kind === "section" ? "bold" : row.kind ? "bold" : "normal", row.kind === "total" ? 8 : 7);
    const lines = doc.splitTextToSize(row.label, labelW - 8) as string[];
    const valueLines = results.map(r => doc.splitTextToSize(row.values(r), colW - 8) as string[]);
    const h = Math.max(lines.length, ...valueLines.map(v => v.length)) * 8.6 + 4;
    if (y + h > bottomLimit) { header(true); tableHeader(); }
    if (row.kind === "section") { doc.setFillColor(...FILL); doc.rect(margin, y, contentW, h, "F"); }
    font(row.kind ? "bold" : "normal", row.kind === "total" ? 8 : 7);
    doc.text(lines, margin + 4, y + 8.3, { lineHeightFactor: 1.2 });
    valueLines.forEach((v, i) => doc.text(v, margin + labelW + colW * (i + 1) - 4, y + 8.3, { align: "right", lineHeightFactor: 1.2 }));
    doc.setDrawColor(...(row.kind === "total" ? INK : RULE));
    doc.setLineWidth(row.kind === "total" ? 0.7 : 0.25);
    doc.line(margin, y + h, pageW - margin, y + h);
    y += h;
  }

  const lead = Math.max(0, ...results.map(r => r.prazoMaximoInsumos));
  if (lead >= 12) {
    ensure(20);
    y += 4;
    doc.setDrawColor(...INK); doc.setLineWidth(0.8);
    doc.rect(margin, y, contentW, 14);
    font("bold", 7.5);
    doc.text(`ATENÇÃO — LEAD TIME DE INSUMOS: este orçamento contém insumos com prazo de entrega de até ${lead} dias.`, margin + 6, y + 9.5);
    y += 16;
  }

  // Quadro 4 — conferência manual (impressa).
  const boxH = 92;
  if (y + boxH + 8 > bottomLimit) header(true);
  y = Math.max(y + 8, bottomLimit - boxH);
  doc.setDrawColor(...INK); doc.setLineWidth(0.6);
  doc.rect(margin, y, contentW, boxH);
  font("bold", 8);
  doc.text("QUADRO 4 — CONFERÊNCIA DO ORÇAMENTISTA", margin + 8, y + 12);
  const checks = ["Aproveitamento e Facas conferidos", "Substrato/Gramatura conferidos", "Custos e Máquinas validados"];
  font("normal", 8);
  checks.forEach((label, i) => {
    const x = margin + 8 + i * (contentW / 3);
    doc.rect(x, y + 20, 9, 9);
    doc.text(label, x + 14, y + 27.5);
  });
  font("normal", 7.5, MUTED);
  doc.text("Anotações / Ajuste Manual:", margin + 8, y + 45);
  doc.setDrawColor(...RULE); doc.setLineWidth(0.4);
  [52, 66].forEach(off => doc.line(margin + 8, y + off, pageW - margin - 8, y + off));
  doc.line(margin + 125, y + 45, pageW - margin - 8, y + 45);
  font("normal", 8);
  doc.text("Validado por: ______________________________", margin + 8, y + 84);
  doc.text("Data: ___/___/______", pageW - margin - 120, y + 84);
}
