import { jsPDF } from "jspdf";
import { hexToRgb, resolveSwatch } from "./pantone";

/** Rótulo do badge de hotstamping conforme a cor exata selecionada. */
function acabLabels(d: { acabamentos: string[]; hotstampingCores: string[]; corHotstamping?: string; hotstampingOutro?: string }): string[] {
  const out: string[] = [];
  for (const a of d.acabamentos) {
    const l = /^relevo seco/i.test(a)
      ? "Alto Relevo"
      : /^hotstamping/i.test(a)
        ? hotstampingBadgeLabel(d.hotstampingCores, d.corHotstamping || d.hotstampingOutro, a)
        : a;
    if (!out.includes(l)) out.push(l);
  }
  return out;
}

export function hotstampingBadgeLabel(cores: string[], corNome: string | undefined, fallback: string): string {
  if (cores.includes("Outro") && corNome?.trim()) return `Hotstamping (${corNome.trim()})`;
  if (cores.includes("Dourado") && !cores.includes("Prata")) return "Hotstamping Dourado";
  if (cores.includes("Prata") && !cores.includes("Dourado")) return "Hotstamping Prata";
  return fallback;
}

export interface F8ColorSpec {
  cromia: boolean;
  cmyk: { c: boolean; m: boolean; y: boolean; k: boolean };
  pantoneAtivo: boolean;
  pantoneList: string[];
  tintasEspeciais: string[];
  /** código da cor -> HEX (dicionário Pantone ou escolha manual) */
  swatches?: Record<string, string>;
}

export interface F8Componente {
  nome: string;
  ativo: boolean;
}

export interface F8Revisao {
  data: string;
  num: string;
  descricao: string;
}


/** Estado da F8 lido diretamente do formulário React (tempo real). */
export interface F8PdfData {
  isConjugada?: boolean;
  tituloConjugacao?: string;
  itensConjugados?: import("./f8-conjugada").ItemConjugado[];
  maquinaImpressao?: string;
  formatoPdf?: "A3" | "A4";
  sodId: string;
  cliente: string;
  emissao: string; // ISO ou vazio
  produto: string;
  representante: string;
  modeloEmbalagem: string;
  fechamento: string;
  substratoReal: string;
  aproveitamento: string;
  codigoFaca: string;
  faca_existente?: boolean;
  formatoAbertoX: string;
  formatoAbertoY: string;
  formatoFechadoX: string;
  formatoFechadoY: string;
  formatoFechadoZ: string;
  facaFormatoLargura: string;
  facaFormatoAltura: string;
  facaRefileLargura: string;
  facaRefileAltura: string;
  tipoImpressao: string;
  ladosImpressao: string;
  referenciaCor: string;
  duplex: boolean;
  frente: F8ColorSpec;
  verso: F8ColorSpec;
  acabamentos: string[];
  hotstampingCores: string[];
  hotstampingOutro: string;
  corHotstamping?: string;
  formatoHotRelevo?: string;
  especificacaoCordao?: string;
  acabamentosObs: string;
  observacoesGerais: string;
  necessitaMockup?: boolean;
  componentes: F8Componente[];
  componenteAtivo: string;
  artproLink: string;
  statusProducao: string;
  artFrenteUrl?: string | null;
  artVersoUrl?: string | null;
  /** Arte do componente conjugado / suporte (opcional). */
  artSuporteUrl?: string | null;
  /** Esquema de montagem / imposição das peças na chapa (opcional). */
  desenhoTecnicoUrl?: string | null;
  /** Máscara / arquivo técnico de ferramentais (PG 02). */
  ferramentalUrl?: string | null;
  /** Habilita a segunda página (Especificação Técnica — Ferramentais). */
  hasFerramentalPage?: boolean;
  /** Legendas configuráveis do quadro de ferramentais. */
  legendas?: { cor: string; label: string }[];
  qrUrl: string;
  qrTarget: string;
  logoUrl?: string | null;
  revisoes?: F8Revisao[];
  revNumero?: string;
  revData?: string;
}


type Img = { dataUrl: string; w: number; h: number };

async function loadImage(url?: string | null): Promise<Img | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { mode: "cors" });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith("image/")) return null;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(blob);
    });
    const dims = await new Promise<{ w: number; h: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => resolve({ w: 1, h: 1 });
      img.src = dataUrl;
    });
    return { dataUrl, ...dims };
  } catch {
    return null;
  }
}

function slug(s: string): string {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();
}

const DASH = "—";
const v = (s?: string) => (s && String(s).trim() ? String(s).trim() : DASH);

/** Super A3 / SRA3 paisagem */
const PW = 480;
const PH = 330;
const M = 10;

async function renderPage(doc: jsPDF, d: F8PdfData) {
  const contentW = PW - M * 2;

  const [logo, frente, verso, suporte, qr] = await Promise.all([
    loadImage(d.logoUrl),
    loadImage(d.artFrenteUrl),
    loadImage(d.artVersoUrl),
    loadImage(d.artSuporteUrl),
    loadImage(d.qrUrl),
  ]);

  // ---------- helpers ----------
  function card(x: number, cy: number, w: number, h: number, num: string | null, title: string) {
    doc.setDrawColor(31).setLineWidth(0.4);
    doc.roundedRect(x, cy, w, h, 2, 2);
    let tx = x + 4;
    if (num) {
      doc.setFillColor(0, 0, 0);
      doc.roundedRect(tx, cy + 3, 5, 5, 1, 1, "F");
      doc.setTextColor(255).setFont("helvetica", "bold").setFontSize(7);
      doc.text(num, tx + 2.5, cy + 6.6, { align: "center" });
      tx += 7;
    }
    doc.setTextColor(0).setFont("helvetica", "bold").setFontSize(8.5);
    doc.text(title.toUpperCase(), tx, cy + 6.8);
    doc.setDrawColor(0).setLineWidth(0.3);
    doc.line(x + 4, cy + 9.5, x + w - 4, cy + 9.5);
  }

  function field(label: string, value: string, x: number, fy: number, w: number): number {
    doc.setFont("helvetica", "bold").setFontSize(6.2).setTextColor(74);
    doc.text(label.toUpperCase(), x, fy);
    const val = v(value);
    doc.setFont("helvetica", "bold").setFontSize(8.6).setTextColor(val === DASH ? 120 : 0);
    const lines = doc.splitTextToSize(val, w) as string[];
    doc.text(lines.slice(0, 2), x, fy + 4);
    return 4 + Math.min(lines.length, 2) * 3.6;
  }

  function chips(
    items: string[],
    x: number,
    cy: number,
    w: number,
    swatches?: (string | null)[],
    opts?: { minFs?: number; dry?: boolean; compress?: boolean },
  ): number {
    const minFs = opts?.minFs ?? 5.5;
    const dry = opts?.dry ?? false;
    const padV = opts?.compress ? 2.2 : 3;
    const rowGap = opts?.compress ? 1 : 1.4;
    let cx = x;
    let yy = cy;
    let rowH = 0;
    items.forEach((it, i) => {
      const hex = swatches?.[i] ?? null;
      const sw = hex ? 5.5 : 0;
      let fs = 7;
      doc.setFont("helvetica", "bold").setFontSize(fs);
      // Reduz a fonte até um mínimo legível; abaixo disso o texto quebra em várias linhas (sem cortes).
      while (doc.getTextWidth(it) + 5 + sw > w && fs > minFs) {
        fs -= 0.25;
        doc.setFontSize(fs);
      }
      const maxTextW = w - 6 - sw;
      const lines =
        doc.getTextWidth(it) > maxTextW
          ? (doc.splitTextToSize(it, maxTextW) as string[])
          : [it];
      const lineH = fs * 0.42;
      const chipH = padV + lines.length * lineH;
      const tw = Math.min(
        w,
        Math.max(...lines.map((l) => doc.getTextWidth(l))) + 6 + sw,
      );
      // Quebra de linha do container (flex-wrap): chip não cabe na linha atual.
      if (cx + tw > x + w) {
        cx = x;
        yy += rowH + rowGap;
        rowH = 0;
      }
      if (!dry) {
        doc.setDrawColor(0).setLineWidth(0.3).setTextColor(0);
        doc.roundedRect(cx, yy, tw, chipH, 1, 1);
        if (hex) {
          const [r, g, b] = hexToRgb(hex);
          doc.setFillColor(r, g, b).setDrawColor(80).setLineWidth(0.25);
          doc.rect(cx + 1.6, yy + 1.1, 3.4, 2.6, "FD");
          doc.setTextColor(0);
        }
        lines.forEach((l, li) => {
          const ty = yy + 2.2 + li * lineH + lineH * 0.35;
          if (hex) {
            doc.text(l, cx + sw + 1.5, ty);
          } else {
            doc.text(l, cx + tw / 2, ty, { align: "center" });
          }
        });
      }
      rowH = Math.max(rowH, chipH);
      cx += tw + 2;
    });
    return yy - cy + rowH + 1.5;
  }

  /** Bloco de cores (CMYK + Pantone + Tinta Especial). Retorna altura usada. */
  /** Remove prefixo duplicado: o usuário pode digitar "PANTONE 300 U" e o rótulo já adiciona "P". */
  const pantoneLabel = (p: string) => p.replace(/^PANTONE\s+/i, "").trim() || p;

  function colorBlock(
    spec: F8ColorSpec,
    x: number,
    cy: number,
    w: number,
    titulo?: string,
    opts?: { minFs?: number; dry?: boolean; compress?: boolean },
  ): number {
    const dry = opts?.dry ?? false;
    const compress = opts?.compress ?? false;
    const rowAdv = compress ? 11 : 14;
    let yy = cy;
    if (titulo) {
      if (!dry) {
        doc.setFont("helvetica", "bold").setFontSize(8).setTextColor(0);
        doc.text(titulo.toUpperCase(), x, yy);
      }
      yy += compress ? 3.5 : 4;
    }
    const half = w / 2;
    if (spec.cromia && !dry) {
      doc.setFont("helvetica", "bold").setFontSize(6.2).setTextColor(74);
      doc.text("CMYK", x, yy + 3);
    const meta: [keyof F8ColorSpec["cmyk"], string, [number, number, number]][] = [
      ["c", "C", [0, 174, 239]],
      ["m", "M", [236, 0, 140]],
      ["y", "Y", [247, 214, 0]],
      ["k", "K", [0, 0, 0]],
    ];
    let sx = x;
      meta.forEach(([k, label, rgb]) => {
      const on = spec.cmyk[k];
      doc.setLineWidth(0.4);
      if (on) {
        doc.setDrawColor(rgb[0], rgb[1], rgb[2]).setFillColor(rgb[0], rgb[1], rgb[2]);
        doc.roundedRect(sx, yy + 5, 7.5, 6.5, 1, 1, "FD");
        doc.setTextColor(k === "y" ? 60 : 255);
      } else {
        doc.setDrawColor(200);
        doc.roundedRect(sx, yy + 5, 7.5, 6.5, 1, 1);
        doc.setTextColor(180);
      }
      doc.setFont("helvetica", "bold").setFontSize(7.5);
      doc.text(label, sx + 3.75, yy + 9.4, { align: "center" });
      sx += 9.5;
      });
    }

    if (!dry) {
      doc.setFont("helvetica", "bold").setFontSize(6.2).setTextColor(74);
      doc.text("PANTONE", x + half, yy + 3);
    }
    if (spec.pantoneAtivo && spec.pantoneList.length) {
      const used = chips(
        spec.pantoneList.map((p) => `P ${pantoneLabel(p)}`),
        x + half,
        yy + 5,
        half - 2,
        spec.pantoneList.map((p) => resolveSwatch(p, spec.swatches)),
        opts,
      );
      yy += Math.max(rowAdv, 5 + used);
    } else {
      if (!dry) {
        doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(120);
        doc.text(spec.pantoneAtivo ? "Sim — sem códigos" : "Não utilizado", x + half, yy + 9);
      }
      yy += rowAdv;
    }

    // Em modo compacto, omite a linha de Tinta Especial quando não há nenhuma (economia de espaço).
    if (compress && !spec.tintasEspeciais.length) {
      return yy + 2 - cy;
    }
    if (!dry) {
      doc.setFont("helvetica", "bold").setFontSize(6.2).setTextColor(74);
      doc.text("TINTA ESPECIAL / COR ADICIONAL", x, yy + 3);
    }
    if (spec.tintasEspeciais.length) {
      chips(
        spec.tintasEspeciais.map((t) => `TINTA ESPECIAL: ${t}`),
        x + 52,
        yy,
        w - 52,
        spec.tintasEspeciais.map((t) => resolveSwatch(t, spec.swatches)),
        opts,
      );
    } else if (!dry) {
      doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(120);
      doc.text("Não utilizada", x + 52, yy + 3);
    }
    return yy + (compress ? 5 : 7) - cy;
  }

  // ---------- HEADER ----------
  let y = M;
  if (logo) {
    const h = 12;
    const w = Math.min(45, (logo.w / logo.h) * h);
    doc.addImage(logo.dataUrl, "PNG", M, y, w, h, undefined, "FAST");
  }
  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold").setFontSize(16);
  doc.text("Ficha Técnica de Produção", M + 50, y + 6);
  doc.setFont("helvetica", "normal").setFontSize(9);
  doc.setTextColor(60, 60, 60);
  doc.text(
    `Formapack — F8 - PG 01 / ${d.hasFerramentalPage ? "02" : "01"}`,
    M + 50,
    y + 11,
  );

  if (d.componenteAtivo) {
    doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(0);
    const label = `COMPONENTE: ${d.componenteAtivo.toUpperCase()}${
      d.produto ? ` — ${d.produto}` : ""
    }`;
    const cw = doc.getTextWidth(label) + 6;
    doc.setDrawColor(0).setLineWidth(0.4);
    doc.roundedRect(M + 160, y + 1.5, cw, 6, 1, 1);
    doc.text(label, M + 163, y + 5.8);
  }

  const emissao = d.emissao ? new Date(d.emissao).toLocaleDateString("pt-BR") : DASH;
  doc.setTextColor(0, 0, 0);
  doc.setFont("courier", "normal").setFontSize(9);
  doc.text(`SOD #${d.sodId}`, PW - M, y + 3, { align: "right" });
  doc.setFont("helvetica", "bold").setFontSize(13);
  doc.text(d.cliente || DASH, PW - M, y + 9, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(8.5);
  doc.setTextColor(60, 60, 60);
  const revDataFmt = d.revData ? new Date(`${d.revData}T00:00:00`).toLocaleDateString("pt-BR") : DASH;
  doc.text(
    `Emissão: ${emissao}   |   Última revisão: ${revDataFmt}   |   Nº revisão: ${d.revNumero || "REV 00"}`,
    PW - M,
    y + 13.5,
    { align: "right" },
  );


  const st = (d.statusProducao || DASH).toUpperCase();
  doc.setFont("helvetica", "bold").setFontSize(8);
  const stW = doc.getTextWidth(st) + 6;
  doc.setDrawColor(0).setLineWidth(0.4);
  doc.roundedRect(PW - M - stW, y + 15.5, stW, 5.5, 1, 1);
  doc.setTextColor(0, 0, 0);
  doc.text(st, PW - M - stW / 2, y + 19.3, { align: "center" });

  y += 24;
  doc.setDrawColor(0).setLineWidth(0.6);
  doc.line(M, y, PW - M, y);
  y += 5;

  // ---------- GRID ----------
  const gap = 5;
  const leftW = contentW * 0.268;
  const rightX = M + leftW + gap;
  const rightW = contentW - leftW - gap;

  const footerY = PH - M;
  const bottomH = 76;
  const bottomY = footerY - 4 - bottomH;
  const topH = bottomY - gap - y;

  // ===== 1 · Produto =====
  const sec1H = 38;
  card(M, y, leftW, sec1H, "1", "Informações do Produto");
  {
    const cw = (leftW - 8) / 3;
    field("Cliente", d.cliente, M + 4, y + 15, cw - 3);
    field("Produto", d.produto, M + 4 + cw, y + 15, cw - 3);
    field("Representante", d.representante, M + 4 + cw * 2, y + 15, cw - 3);
    field("Modelo", d.modeloEmbalagem, M + 4, y + 28, cw * 1.5 - 3);
    field("Fechamento", d.fechamento, M + 4 + cw * 1.5, y + 28, cw * 1.5 - 3);
  }

  // ===== 2 · Substrato =====
  const sec2Y = y + sec1H + gap;
  const sec2H = 62;
  card(M, sec2Y, leftW, sec2H, "2", "Substrato, Corte e Aproveitamento");
  {
    const cw = (leftW - 8) / 2;
    field("Substrato / Papel", d.substratoReal, M + 4, sec2Y + 15, leftW - 8);
    doc.setDrawColor(210).setLineWidth(0.2);
    doc.line(M + 4, sec2Y + 24, M + leftW - 4, sec2Y + 24);
    field(
      "Formato Aberto",
      `${v(d.formatoAbertoX)} × ${v(d.formatoAbertoY)} mm`,
      M + 4,
      sec2Y + 29,
      cw - 3,
    );
    field(
      "Formato Fechado",
      `${v(d.formatoFechadoX)} × ${v(d.formatoFechadoY)} × ${v(d.formatoFechadoZ)} mm`,
      M + 4 + cw,
      sec2Y + 29,
      cw - 3,
    );
    field(
      "Formato da Faca (mm)",
      `${v(d.facaFormatoLargura)} × ${v(d.facaFormatoAltura)} mm`,
      M + 4,
      sec2Y + 41,
      cw - 3,
    );
    field(
      "Refile",
      `${v(d.facaRefileLargura)} × ${v(d.facaRefileAltura)} mm`,
      M + 4 + cw,
      sec2Y + 41,
      cw - 3,
    );
    field("Aproveitamento", d.aproveitamento, M + 4, sec2Y + 53, cw - 3);
    field("Código da Faca", `${d.codigoFaca || "—"}${d.faca_existente === true ? " (FACA EXISTENTE)" : ""}`, M + 4 + cw, sec2Y + 53, cw - 3);
  }

  // ===== 3 · Impressão =====
  const sec3Y = sec2Y + sec2H + gap;
  const sec3H = y + topH - sec3Y;
  card(M, sec3Y, leftW, sec3H, "3", "Impressão");
  {
    const cw = (leftW - 8) / 4;
    field("Tipo", d.tipoImpressao, M + 4, sec3Y + 15, cw - 3);
    field("Lados", d.ladosImpressao, M + 4 + cw, sec3Y + 15, cw - 3);
    field("Cromia", d.frente.cromia ? "Sim" : "Não", M + 4 + cw * 2, sec3Y + 15, cw - 3);
    field("Ref. de Cor", d.referenciaCor, M + 4 + cw * 3, sec3Y + 15, cw - 3);

    doc.setDrawColor(210).setLineWidth(0.2);
    doc.line(M + 4, sec3Y + 24, M + leftW - 4, sec3Y + 24);

    // Medição prévia: se os blocos de cor não couberem no quadro, refaz com fonte mínima menor e depois compactado.
    const measure = (minFs: number, compress: boolean) => {
      let h = compress ? 27 : 30;
      h += colorBlock(d.frente, M + 4, sec3Y + h, leftW - 8, d.duplex ? "Frente" : undefined, { minFs, dry: true, compress });
      if (d.duplex) {
        h += compress ? 4 : 5;
        h += colorBlock(d.verso, M + 4, sec3Y + h, leftW - 8, "Verso", { minFs, dry: true, compress });
      }
      return h;
    };
    let minFs = 5.5;
    let compress = false;
    if (measure(minFs, compress) > sec3H - 4) minFs = 4.2;
    if (measure(minFs, compress) > sec3H - 4) compress = true;
    if (measure(minFs, compress) > sec3H - 4) minFs = 3.6;

    let cy = sec3Y + (compress ? 27 : 30);
    cy += colorBlock(d.frente, M + 4, cy, leftW - 8, d.duplex ? "Frente" : undefined, { minFs, compress });
    if (d.duplex) {
      doc.setDrawColor(210).setLineWidth(0.2);
      doc.line(M + 4, cy, M + leftW - 4, cy);
      cy += compress ? 4 : 5;
      colorBlock(d.verso, M + 4, cy, leftW - 8, "Verso", { minFs, compress });
    }
  }

  // ===== PREVIEW DA ARTE =====
  doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(0);
  doc.text("PREVIEW DA ARTE", rightX, y + 4);
  doc.setDrawColor(0).setLineWidth(0.4);
  doc.line(rightX, y + 6, PW - M, y + 6);

  const artTop = y + 12;
  const revBandH = 30;
  const artH = topH - 12 - revBandH - gap;

  const frames: { img: Img | null; selo: string }[] = [
    { img: frente, selo: "ARTE — FRENTE" },
  ];
  if (d.duplex) frames.push({ img: verso, selo: "ARTE — VERSO" });
  if (suporte) frames.push({ img: suporte, selo: "ARTE — SUPORTE" });
  const fw = (rightW - gap * (frames.length - 1)) / frames.length;
  frames.forEach((f, i) => {
    const fx = rightX + i * (fw + gap);
    doc.setFont("helvetica", "bold").setFontSize(6.5).setTextColor(0);
    doc.setDrawColor(0).setLineWidth(0.3);
    const lw = doc.getTextWidth(f.selo) + 4;
    doc.roundedRect(fx, artTop, lw, 4.5, 1, 1);
    doc.text(f.selo, fx + 2, artTop + 3.2);
    const frameTop = artTop + 6;
    const frameH = artH - 6;
    doc.setDrawColor(0).setLineWidth(0.3);
    doc.roundedRect(fx, frameTop, fw, frameH, 2, 2);
    if (f.img) {
      const maxW = fw - 6;
      const maxH = frameH - 6;
      const ratio = Math.min(maxW / f.img.w, maxH / f.img.h);
      const iw = f.img.w * ratio;
      const ih = f.img.h * ratio;
      doc.addImage(
        f.img.dataUrl,
        fx + (fw - iw) / 2,
        frameTop + (frameH - ih) / 2,
        iw,
        ih,
        undefined,
        "FAST",
      );
    } else {
      doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(150);
      doc.text("Arte não disponível", fx + fw / 2, frameTop + frameH / 2, { align: "center" });
    }
  });

  // ===== ANOTAÇÕES DE REVISÕES =====
  {
    const rY = artTop + artH + gap;
    card(rightX, rY, rightW, revBandH, null, "Anotações de Revisões");
    const colD = 24;
    const colN = 20;
    let ry = rY + 13;
    doc.setFont("helvetica", "bold").setFontSize(6).setTextColor(74);
    doc.text("DATA REV.", rightX + 4, ry);
    doc.text("REV. Nº", rightX + 4 + colD, ry);
    doc.text("DESCRIÇÃO DA ALTERAÇÃO", rightX + 4 + colD + colN, ry);
    ry += 2;
    doc.setDrawColor(210).setLineWidth(0.2);
    doc.line(rightX + 4, ry, rightX + rightW - 4, ry);
    ry += 3.5;
    const revs = d.revisoes ?? [];
    if (!revs.length) {
      doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(120);
      doc.text("Nenhuma revisão registrada.", rightX + 4, ry + 1);
    } else {
      const descW = rightW - 8 - colD - colN;
      for (const r of revs) {
        if (ry > rY + revBandH - 3) break;
        const dt = r.data ? new Date(`${r.data}T00:00:00`).toLocaleDateString("pt-BR") : DASH;
        doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(0);
        doc.text(dt, rightX + 4, ry);
        doc.setFont("helvetica", "bold");
        doc.text(r.num || DASH, rightX + 4 + colD, ry);
        doc.setFont("helvetica", "normal");
        const lines = doc.splitTextToSize(r.descricao || DASH, descW) as string[];
        doc.text(lines.slice(0, 2), rightX + 4 + colD + colN, ry);
        ry += Math.min(lines.length, 2) * 3.2 + 1.4;
      }
    }
  }

  // ===== LINHA INFERIOR: 4 · Acabamentos | 5 · Observações | 6 · Componentes + QR =====

  const qrW = 46;
  const c6W = 78;
  const c4W = leftW;
  const c5W = contentW - c4W - c6W - qrW - gap * 3;
  const c5X = M + c4W + gap;
  const c6X = c5X + c5W + gap;
  const qrX = c6X + c6W + gap;

  // 4
  card(M, bottomY, c4W, bottomH, "4", "Acabamentos");
  {
    let ay = bottomY + 13;
    if (d.acabamentos.length) {
      ay += chips(acabLabels(d), M + 4, ay, c4W - 8);
    } else {
      doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(90);
      doc.text("Nenhum acabamento selecionado.", M + 4, ay + 3);
      ay += 7;
    }
    const extras: string[] = [];
    const temHot = d.acabamentos.some((a) => /hotstamping/i.test(a));
    if (temHot && d.hotstampingCores.length) {
      extras.push(
        `Hotstamping — Cores: ${d.hotstampingCores.join(", ")}${
          d.hotstampingOutro ? ` (${d.hotstampingOutro})` : ""
        }`,
      );
    }
    if (d.corHotstamping) extras.push(`Cor Hot: ${d.corHotstamping}`);
    if (d.formatoHotRelevo) extras.push(`Formato do Clichê: ${d.formatoHotRelevo}`);
    if (d.especificacaoCordao) extras.push(`Cordão/Alça: ${d.especificacaoCordao}`);
    if (d.acabamentosObs) extras.push(`Obs.: ${d.acabamentosObs}`);
    if (extras.length) {
      doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(40);
      const lines = doc.splitTextToSize(extras.join("   |   "), c4W - 8) as string[];
      doc.text(lines.slice(0, 5), M + 4, ay + 2);
    }
  }

  // 5
  card(c5X, bottomY, c5W, bottomH, "5", "Observações Gerais (Instruções de Produção)");
  {
    let oy = bottomY + 13;
    if (d.necessitaMockup) {
      doc.setFillColor(254, 243, 199).setDrawColor(180, 83, 9).setLineWidth(0.5);
      doc.rect(c5X + 4, oy, c5W - 8, 6, "FD");
      doc.setFont("helvetica", "bold").setFontSize(8).setTextColor(124, 45, 18);
      doc.text("REQUER MOCKUP EM BRANCO ANTES DA PRODUÇÃO", c5X + 6, oy + 4);
      oy += 8;
    }
    const boxH = bottomY + bottomH - 5 - oy;
    doc.setDrawColor(0).setLineWidth(0.5).setFillColor(250, 250, 250);
    doc.roundedRect(c5X + 4, oy, c5W - 8, boxH, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(0);
    const txt = d.observacoesGerais || "— sem observações —";
    const lines = doc.splitTextToSize(txt, c5W - 14) as string[];
    doc.text(lines.slice(0, Math.floor((boxH - 4) / 4)), c5X + 7, oy + 5.5);
  }

  // 6
  card(c6X, bottomY, c6W, bottomH, "6", "Lista de Componentes");
  {
    doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(60);
    doc.text(`Total de Componentes: ${d.componentes.length}`, c6X + 4, bottomY + 14);
    const cols = d.componentes.length > 5 ? 2 : 1;
    const colW = (c6W - 8) / cols;
    d.componentes.forEach((c, i) => {
      const col = Math.floor(i / Math.ceil(d.componentes.length / cols));
      const row = i % Math.ceil(d.componentes.length / cols);
      const cx = c6X + 4 + col * colW;
      const cyy = bottomY + 20 + row * 7;
      if (cyy > bottomY + bottomH - 4) return;
      doc.setLineWidth(0.4).setDrawColor(0);
      if (c.ativo) {
        doc.setFillColor(16, 122, 87);
        doc.circle(cx + 2, cyy, 2, "FD");
      } else {
        doc.setDrawColor(120);
        doc.circle(cx + 2, cyy, 2, "D");
      }
      doc.setFont("helvetica", c.ativo ? "bold" : "normal").setFontSize(8).setTextColor(0);
      doc.text(doc.splitTextToSize(c.nome, colW - 8)[0] as string, cx + 6, cyy + 1.2);
    });
  }

  // QR
  doc.setFont("helvetica", "bold").setFontSize(8).setTextColor(0);
  doc.text("VALIDAÇÃO INTERNA", qrX, bottomY + 5);
  if (qr) {
    const size = Math.min(qrW, bottomH - 16);
    doc.addImage(qr.dataUrl, "PNG", qrX, bottomY + 9, size, size, undefined, "FAST");
  }
  doc.setFont("helvetica", "normal").setFontSize(5.5).setTextColor(90);
  const qrLines = doc.splitTextToSize(d.qrTarget, qrW + 4) as string[];
  doc.text(qrLines.slice(0, 2), qrX, bottomY + bottomH - 4);

  // ---------- FOOTER ----------
  doc.setDrawColor(0).setLineWidth(0.3);
  doc.line(M, footerY, PW - M, footerY);
  doc.setFont("helvetica", "normal").setFontSize(7).setTextColor(60);
  doc.text("Formapack · Ficha F8", M, footerY + 3.5);
  doc.text(`Gerado em ${new Date().toLocaleString("pt-BR")}`, PW / 2, footerY + 3.5, {
    align: "center",
  });
  doc.text(`SOD #${d.sodId}`, PW - M, footerY + 3.5, { align: "right" });
}

/** PG 02 / 02 — Especificação Técnica: máscaras e ferramentais. */
async function renderFerramentaisPage(doc: jsPDF, d: F8PdfData) {
  const contentW = PW - M * 2;
  const [logo, montagem, mask] = await Promise.all([
    loadImage(d.logoUrl),
    loadImage(d.desenhoTecnicoUrl),
    loadImage(d.ferramentalUrl),
  ]);

  let y = M;
  if (logo) {
    const h = 12;
    const w = Math.min(45, (logo.w / logo.h) * h);
    doc.addImage(logo.dataUrl, "PNG", M, y, w, h, undefined, "FAST");
  }
  doc.setTextColor(0).setFont("helvetica", "bold").setFontSize(16);
  doc.text("F8 - PG 02 / 02 - ESPECIFICAÇÃO TÉCNICA - FERRAMENTAIS", M + 50, y + 6);
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(60);
  doc.text(
    `${d.produto || DASH} — ${d.componenteAtivo || DASH}`,
    M + 50,
    y + 11,
  );
  doc.setFont("courier", "normal").setFontSize(9).setTextColor(0);
  doc.text(`SOD #${d.sodId}`, PW - M, y + 4, { align: "right" });
  doc.setFont("helvetica", "bold").setFontSize(13);
  doc.text(d.cliente || DASH, PW - M, y + 10, { align: "right" });

  y += 18;
  doc.setDrawColor(0).setLineWidth(0.6);
  doc.line(M, y, PW - M, y);
  y += 5;

  const footerY = PH - M;
  const legendH = mask ? 60 : 0;
  const viewBottom = footerY - 6 - (legendH ? legendH + 5 : 0);
  const frameTop = y + 7;
  const frameH = viewBottom - frameTop;
  const gap = 5;
  const both = !!montagem && !!mask;

  function imageFrame(title: string, img: Img, x: number, w: number) {
    doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(0);
    doc.text(title, x, y + 4);
    doc.setDrawColor(0).setLineWidth(0.4);
    doc.roundedRect(x, frameTop, w, frameH, 2, 2);
    const maxW = w - 8;
    const maxH = frameH - 8;
    const ratio = Math.min(maxW / img.w, maxH / img.h);
    const iw = img.w * ratio;
    const ih = img.h * ratio;
    doc.addImage(
      img.dataUrl,
      x + (w - iw) / 2,
      frameTop + (frameH - ih) / 2,
      iw,
      ih,
      undefined,
      "FAST",
    );
  }

  if (both && montagem && mask) {
    const frameW = (contentW - gap) / 2;
    imageFrame("ESQUEMA DE MONTAGEM / APROVEITAMENTO DA CHAPA", montagem, M, frameW);
    imageFrame("MÁSCARAS DE ACABAMENTO / VISÃO GERAL", mask, M + frameW + gap, frameW);
  } else if (montagem) {
    imageFrame("ESQUEMA DE MONTAGEM / APROVEITAMENTO DA CHAPA", montagem, M, contentW);
  } else if (mask) {
    imageFrame("MÁSCARAS DE ACABAMENTO / VISÃO GERAL", mask, M, contentW);
  }

  // Legendas do ferramental no rodapé, exibidas somente quando há máscara.
  const legY = viewBottom + 5;
  const legW = contentW * 0.4;
  if (mask) {
    doc.setDrawColor(0).setLineWidth(0.4);
    doc.roundedRect(M, legY, legW, legendH, 2, 2);
    doc.setFont("helvetica", "bold").setFontSize(8.5).setTextColor(0);
    doc.text("LEGENDAS", M + 4, legY + 6.5);
    doc.setDrawColor(0).setLineWidth(0.3);
    doc.line(M + 4, legY + 9, M + legW - 4, legY + 9);

    const legendas = (d.legendas ?? []).filter((l) => l.label?.trim());
    if (!legendas.length) {
      doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(120);
      doc.text("Nenhuma legenda configurada.", M + 4, legY + 16);
    } else {
      let ly = legY + 15;
      for (const l of legendas) {
        if (ly > legY + legendH - 4) break;
        const [r, g, b] = hexToRgb(l.cor || "#111827");
        doc.setFillColor(r, g, b).setDrawColor(60).setLineWidth(0.25);
        doc.circle(M + 7, ly - 1, 2, "FD");
        doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(0);
        doc.text(l.label, M + 12, ly);
        ly += 7;
      }
    }

    const obsX = M + legW + 5;
    const obsW = contentW - legW - 5;
    doc.setDrawColor(0).setLineWidth(0.4);
    doc.roundedRect(obsX, legY, obsW, legendH, 2, 2);
    doc.setFont("helvetica", "bold").setFontSize(8.5).setTextColor(0);
    doc.text("ACABAMENTOS ESPECIAIS / OBSERVAÇÕES", obsX + 4, legY + 6.5);
    doc.setDrawColor(0).setLineWidth(0.3);
    doc.line(obsX + 4, legY + 9, obsX + obsW - 4, legY + 9);
    doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(0);
    const obsTxt =
      [acabLabels(d).join(" · "), d.acabamentosObs].filter(Boolean).join("   |   ") ||
      "— sem observações —";
    const obsLines = doc.splitTextToSize(obsTxt, obsW - 8) as string[];
    doc.text(obsLines.slice(0, 10), obsX + 4, legY + 15);
  }

  doc.setDrawColor(0).setLineWidth(0.3);
  doc.line(M, footerY, PW - M, footerY);
  doc.setFont("helvetica", "normal").setFontSize(7).setTextColor(60);
  doc.text("Formapack · Ficha F8 — PG 02 / 02", M, footerY + 3.5);
  doc.text(`SOD #${d.sodId}`, PW - M, footerY + 3.5, { align: "right" });
}

/** Nome estrito do arquivo: [CLIENTE]_[PRODUTO]_[COMPONENTE]_F8.pdf */
export function f8PdfFileName(d: F8PdfData): string {
  const cliente = slug(d.cliente) || "CLIENTE";
  const produto = slug(d.produto) || "PRODUTO";
  const componente = slug(d.componenteAtivo) || "COMPONENTE";
  return `${cliente}_${produto}_${componente}_F8.pdf`;
}

/** Gera o PDF A3 de um único componente e devolve o blob + nome do arquivo. */
export async function buildF8PdfBlob(data: F8PdfData): Promise<{ name: string; blob: Blob }> {
  if (data.isConjugada) {
    const { buildConjugadaPdf } = await import("./f8-conjugada-pdf");
    return { name: f8PdfFileName(data), blob: await buildConjugadaPdf(data) };
  }
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: [PW, PH] });
  await renderPage(doc, data);
  if (data.hasFerramentalPage) {
    doc.addPage([PW, PH], "landscape");
    await renderFerramentaisPage(doc, data);
  }
  return { name: f8PdfFileName(data), blob: doc.output("blob") as Blob };
}

export async function generateF8Pdf(input: F8PdfData | F8PdfData[]): Promise<void> {
  const pages = Array.isArray(input) ? input : [input];
  if (!pages.length) return;
  const conjugada = pages[0];
  if (conjugada?.isConjugada) {
    const { blob, name } = await buildF8PdfBlob(conjugada);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: [PW, PH] });
  let primeira = true;
  for (const p of pages) {
    if (!primeira) doc.addPage([PW, PH], "landscape");
    primeira = false;
    await renderPage(doc, p);
    if (p.hasFerramentalPage) {
      doc.addPage([PW, PH], "landscape");
      await renderFerramentaisPage(doc, p);
    }
  }
  const first = pages[0]!;
  // Padrão estrito: [CLIENTE]_[PRODUTO]_[COMPONENTE]_F8.pdf
  const cliente = slug(first.cliente) || "CLIENTE";
  const produto = slug(first.produto) || "PRODUTO";
  const componente = pages.length > 1 ? "LOTE" : slug(first.componenteAtivo) || "COMPONENTE";
  doc.save(`${cliente}_${produto}_${componente}_F8.pdf`);
}
