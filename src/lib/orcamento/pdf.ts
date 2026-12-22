/**
 * PDF do orçamento (D-035), gerado no navegador com jsPDF, no mesmo visual do
 * PDF do pedido (src/lib/s1/pedido-pdf.ts).
 * - "cliente": proposta comercial, sem custo nem margem.
 * - "interno": a mesma proposta mais como o preço foi formado (custo por etapa,
 *   mark-up, lucro). Leva a marca "uso interno" em todas as páginas.
 */
import { jsPDF } from "jspdf";
import logoUrl from "@/assets/formapack-logo.png";
import type { PackagingRequest, RequestItem } from "@/lib/s1/requests";
import { MODELS } from "@/lib/s1/pricing";
import { formatCNPJ } from "@/lib/s1/client-mapping";
import { calcularMarkup, n, type Equipamento, type Totais } from "./motor";
import type { MaterialLinha } from "./precos";
import type { EntradasOrcamento } from "./salvo";
import {
  composicao,
  especificacoes,
  especificacoesInternas,
  impostosInclusos,
  juntarNomes,
  lucroNoNegociado,
  numero,
  prazoPagamento,
  precoCliente,
  reais,
  type Especificacao,
} from "./documento";

export type TipoPdf = "cliente" | "interno";

export interface DadosPdf {
  req: PackagingRequest;
  item: RequestItem;
  nomeItem: string;
  entradas: EntradasOrcamento;
  totais: Totais;
  /** Todas as quantidades (a principal incluída), em ordem crescente. */
  tabelaQtd: Totais[];
  numero: number | null;
  materiais: MaterialLinha[];
  equipamentos: Equipamento[];
  avisos: string[];
}

// Cores do documento impresso (as mesmas do PDF do pedido).
type Rgb = [number, number, number];
const LARANJA: Rgb = [214, 94, 32];
const ESCURO: Rgb = [26, 32, 30];
const CINZA: Rgb = [78, 82, 84];
const LINHA: Rgb = [214, 218, 220];
const FUNDO: Rgb = [247, 248, 249];
const BRANCO: Rgb = [255, 255, 255];
const LARANJA_CLARO: Rgb = [253, 244, 238];

async function carregarLogo(): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const blob = await (await fetch(logoUrl)).blob();
    const data = await new Promise<string | null>((ok) => {
      const r = new FileReader();
      r.onloadend = () => ok(typeof r.result === "string" ? r.result : null);
      r.onerror = () => ok(null);
      r.readAsDataURL(blob);
    });
    if (!data) return null;
    const img = await new Promise<HTMLImageElement | null>((ok) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => ok(null);
      i.src = data;
    });
    if (!img) return null;
    // Reduz a logo antes de pôr no PDF: no tamanho original o arquivo passa de 2 MB.
    const escala = Math.min(1, 600 / (img.naturalWidth || 600));
    const w = Math.round((img.naturalWidth || 300) * escala);
    const h = Math.round((img.naturalHeight || 84) * escala);
    const tela = document.createElement("canvas");
    tela.width = w;
    tela.height = h;
    const g = tela.getContext("2d");
    if (!g) return { data, w, h };
    g.drawImage(img, 0, 0, w, h);
    return { data: tela.toDataURL("image/png"), w, h };
  } catch {
    return null;
  }
}

const hoje = () => new Date().toLocaleDateString("pt-BR");

export async function gerarPdfOrcamento(d: DadosPdf, tipo: TipoPdf): Promise<void> {
  const interno = tipo === "interno";
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait", compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  const L = W - M * 2;
  const FIM = H - 56;
  const logo = await carregarLogo();
  const tamLogo = (mw: number, mh: number) => {
    if (!logo) return { w: 0, h: 0 };
    const r = Math.min(mw / logo.w, mh / logo.h);
    return { w: logo.w * r, h: logo.h * r };
  };
  let y = M;

  const fonte = (peso: "normal" | "bold", tam: number, cor: Rgb = ESCURO) => {
    doc.setFont("helvetica", peso);
    doc.setFontSize(tam);
    doc.setTextColor(...cor);
  };
  const quebrar = (t: string, w: number) => doc.splitTextToSize(t, w) as string[];
  const garantir = (h: number) => {
    if (y + h > FIM) {
      doc.addPage();
      y = M;
    }
  };
  const titulo = (t: string) => {
    garantir(46);
    y += 14;
    fonte("bold", 11, ESCURO);
    doc.text(t, M, y + 10);
    doc.setDrawColor(...LARANJA);
    doc.setLineWidth(1.5);
    doc.line(M, y + 16, M + 28, y + 16);
    doc.setLineWidth(0.5);
    y += 28;
  };
  /** Tabela de duas colunas: rótulo à esquerda, valor à direita. */
  const fichaTecnica = (linhas: Especificacao[]) => {
    const wr = L * 0.3;
    for (const [i, l] of linhas.entries()) {
      fonte("normal", 10);
      const vs = quebrar(l.valor, L - wr - 16);
      const h = Math.max(22, 10 + vs.length * 12.5);
      garantir(h);
      if (i % 2 === 0) {
        doc.setFillColor(...FUNDO);
        doc.rect(M, y, L, h, "F");
      }
      fonte("bold", 9.5, CINZA);
      doc.text(l.rotulo, M + 8, y + 14.5);
      fonte("normal", 10, ESCURO);
      doc.text(vs, M + wr, y + 14.5);
      y += h;
    }
  };
  const linhaValor = (rot: string, val: string, forte = false, recuo = 0) => {
    garantir(18);
    fonte(forte ? "bold" : "normal", 10, forte ? ESCURO : CINZA);
    doc.text(rot, M + 8 + recuo, y + 12);
    fonte(forte ? "bold" : "normal", 10, ESCURO);
    doc.text(val, M + L - 8, y + 12, { align: "right" });
    doc.setDrawColor(...LINHA);
    doc.line(M, y + 17, M + L, y + 17);
    y += 18;
  };
  const paragrafo = (t: string, cor: Rgb = CINZA, tam = 9.5) => {
    fonte("normal", tam, cor);
    const ls = quebrar(t, L);
    garantir(ls.length * 12 + 4);
    doc.text(ls, M, y + 10);
    y += ls.length * 12 + 4;
  };

  const { req, item, entradas: e, totais: t } = d;
  const cliente = req.client;
  const preco = precoCliente(t, e.preco_negociado);
  const mk = calcularMarkup(e.markup);

  // Cabeçalho
  if (logo) {
    const s = tamLogo(150, 44);
    try {
      doc.addImage(logo.data, "PNG", M, y, s.w, s.h, "logo", "FAST");
    } catch {
      /* sem logo */
    }
  }
  fonte("bold", 18);
  doc.text(interno ? "ORÇAMENTO - USO INTERNO" : "PROPOSTA COMERCIAL", W - M, y + 18, {
    align: "right",
  });
  fonte("normal", 10, CINZA);
  doc.text(
    `${d.numero ? `Orçamento nº ${d.numero}` : "Orçamento ainda não salvo"}   |   ${hoje()}`,
    W - M,
    y + 34,
    { align: "right" },
  );
  y += 58;

  // Faixa do cliente
  const marca = cliente?.nomeFantasia?.trim() || cliente?.name?.trim() || "Cliente";
  doc.setFillColor(...LARANJA);
  doc.rect(M, y, L, 28, "F");
  fonte("bold", 11, BRANCO);
  doc.text(quebrar(`Para: ${marca}`, L * 0.6)[0] ?? "", M + 10, y + 18);
  if (cliente?.cnpj?.trim()) {
    fonte("normal", 9, BRANCO);
    doc.text(`CNPJ ${formatCNPJ(cliente.cnpj)}`, W - M - 10, y + 18, { align: "right" });
  }
  y += 38;
  const dadosCliente: Especificacao[] = [
    { rotulo: "Razão social", valor: cliente?.name?.trim() || "-" },
    { rotulo: "Representante", valor: cliente?.representante?.trim() || "-" },
    { rotulo: "Solicitação (S.O.D.)", valor: req.id },
  ];
  fichaTecnica(dadosCliente);

  // Produto
  titulo("O produto");
  fonte("bold", 14);
  const nomeLs = quebrar(d.nomeItem, L);
  garantir(nomeLs.length * 17 + 18);
  doc.text(nomeLs, M, y + 12);
  y += nomeLs.length * 17;
  const modelo = MODELS.find((m) => m.id === item.modelId)?.name;
  const medidas =
    n(item.length) || n(item.width) || n(item.height)
      ? `${numero(n(item.length), 0)} × ${numero(n(item.width), 0)} × ${numero(n(item.height), 0)} mm (comprimento × largura × altura)`
      : "";
  const sub = [modelo, medidas].filter(Boolean).join("   |   ");
  if (sub) paragrafo(sub);
  y += 4;
  const varios = e.componentes.length > 1;
  for (const c of e.componentes) {
    if (varios) {
      garantir(40);
      fonte("bold", 10.5, LARANJA);
      doc.text(c.nome, M, y + 12);
      y += 18;
    }
    fichaTecnica([
      ...especificacoes(c.ficha, d.materiais),
      ...(interno ? especificacoesInternas(c.ficha, d.equipamentos) : []),
    ]);
    y += 8;
  }

  // Preço
  titulo("Preço");
  garantir(96);
  const colW = L / 3;
  doc.setFillColor(...ESCURO);
  doc.rect(M, y, L, 70, "F");
  doc.setFillColor(...LARANJA);
  doc.rect(M + colW * 2, y, colW, 70, "F");
  const coluna = (i: number, rot: string, val: string) => {
    fonte("normal", 9, BRANCO);
    doc.text(rot, M + colW * i + 12, y + 20);
    fonte("bold", 16, BRANCO);
    doc.text(val, M + colW * i + 12, y + 48);
  };
  coluna(0, "Quantidade", `${numero(preco.quantidade, 0)} un.`);
  coluna(1, "Preço por unidade", reais(preco.unitario, 4));
  coluna(2, "Valor total", reais(preco.total));
  y += 78;
  paragrafo(`Equivale a ${reais(preco.milheiro)} por milheiro (cada 1.000 unidades).`, ESCURO, 10);

  // Outras quantidades
  const outras = d.tabelaQtd.filter((r) => r.quantidade !== t.quantidade);
  if (outras.length) {
    titulo("Outras quantidades");
    paragrafo(
      "O mesmo produto em outras tiragens. Quanto maior a quantidade, menor o preço por unidade, porque o acerto das máquinas e as chapas se dividem por mais peças.",
    );
    y += 2;
    garantir(22);
    doc.setFillColor(...CINZA);
    doc.rect(M, y, L, 20, "F");
    fonte("bold", 9, BRANCO);
    doc.text("Quantidade", M + 8, y + 13.5);
    doc.text("Preço por unidade", M + L * 0.62, y + 13.5, { align: "right" });
    doc.text("Valor total", M + L - 8, y + 13.5, { align: "right" });
    y += 20;
    const linhas = d.tabelaQtd.map((r) =>
      r.quantidade === t.quantidade ? { ...r, unitario: preco.unitario, total: preco.total } : r,
    );
    for (const [i, r] of linhas.entries()) {
      garantir(20);
      const principal = r.quantidade === t.quantidade;
      if (principal) {
        doc.setFillColor(...LARANJA_CLARO);
        doc.rect(M, y, L, 20, "F");
      } else if (i % 2 === 1) {
        doc.setFillColor(...FUNDO);
        doc.rect(M, y, L, 20, "F");
      }
      fonte(principal ? "bold" : "normal", 10);
      doc.text(
        `${numero(r.quantidade, 0)} un.${principal ? "  (esta proposta)" : ""}`,
        M + 8,
        y + 13.5,
      );
      doc.text(reais(r.unitario, 4), M + L * 0.62, y + 13.5, { align: "right" });
      doc.text(reais(r.total), M + L - 8, y + 13.5, { align: "right" });
      y += 20;
    }
    y += 6;
  }

  // Condições
  titulo("Condições");
  const impostos = impostosInclusos(e.markup);
  const condicoes = [
    impostos.length
      ? `Impostos inclusos no preço: ${juntarNomes(impostos)}.`
      : "Impostos: conforme a nota fiscal.",
    `Condição de pagamento: ${cliente?.condicaoPagamento?.trim() || prazoPagamento(e.markup)}.`,
    "Preço calculado para a especificação acima. Mudanças de papel, cores, acabamentos, medidas ou quantidade alteram o valor.",
  ];
  for (const c of condicoes) paragrafo(`-  ${c}`, ESCURO, 10);

  if (e.observacoes.trim()) {
    y += 6;
    fonte("normal", 10);
    const ls = quebrar(e.observacoes.trim(), L - 20);
    const h = 26 + ls.length * 12.5;
    garantir(h);
    doc.setFillColor(...LARANJA_CLARO);
    doc.setDrawColor(...LARANJA);
    doc.rect(M, y, L, h, "FD");
    fonte("bold", 9.5, LARANJA);
    doc.text("Observações", M + 10, y + 15);
    fonte("normal", 10, ESCURO);
    doc.text(ls, M + 10, y + 29);
    y += h + 6;
  }

  if (interno) {
    // Como o preço foi formado
    titulo("Como o preço foi formado (uso interno)");
    paragrafo(
      "1) Somamos o custo de cada etapa de produção. 2) Multiplicamos pelo fator de mark-up, que cobre impostos, comissão, despesa financeira e lucro. 3) Dividimos pela quantidade para chegar ao preço por unidade.",
    );
    y += 4;
    for (const [rot, val] of composicao(e.componentes.map((c) => c.ficha)))
      linhaValor(rot, reais(val));
    linhaValor("Custo industrial (soma)", reais(t.custo), true);
    y += 10;

    garantir(60);
    fonte("bold", 10);
    doc.text("Mark-up (o que vai em cima do custo)", M, y + 10);
    y += 18;
    for (const enc of e.markup.encargos.filter((x) => n(x.pct)))
      linhaValor(enc.nome, `${numero(n(enc.pct))}%`, false, 8);
    if (mk.desp_fin_pct)
      linhaValor(
        `Despesa financeira (prazo ${prazoPagamento(e.markup)})`,
        `${numero(mk.desp_fin_pct)}%`,
        false,
        8,
      );
    linhaValor("Lucro", `${numero(n(e.markup.lucro_pct))}%`, false, 8);
    linhaValor("Total sobre o preço de venda", `${numero(mk.total_pct)}%`, true);
    paragrafo(
      `Fator = 100 ÷ (100 - ${numero(mk.total_pct)}) = ${numero(t.fator)}. Preço calculado = ${reais(t.custo)} × ${numero(t.fator)} = ${reais(t.total)}, ou ${reais(t.unitario, 4)} por unidade.`,
      ESCURO,
    );
    if (preco.negociado) {
      const lucro = lucroNoNegociado(
        t.custo,
        t.quantidade,
        mk.total_pct,
        n(e.markup.lucro_pct),
        e.preco_negociado,
      );
      paragrafo(
        `Preço negociado: ${reais(e.preco_negociado, 4)} por unidade (${reais(preco.total)} no total). Com ele sobra ${numero(lucro ?? 0)}% de lucro, contra ${numero(n(e.markup.lucro_pct))}% do preço calculado.`,
        ESCURO,
      );
    }
    if (d.avisos.length) {
      y += 6;
      fonte("normal", 9.5);
      const ls = d.avisos.flatMap((a) => quebrar(`-  ${a}`, L - 20));
      const h = 26 + ls.length * 12;
      garantir(h);
      doc.setFillColor(...LARANJA_CLARO);
      doc.setDrawColor(...LARANJA);
      doc.rect(M, y, L, h, "FD");
      fonte("bold", 9.5, LARANJA);
      doc.text("Confira antes de enviar", M + 10, y + 15);
      fonte("normal", 9.5, ESCURO);
      doc.text(ls, M + 10, y + 29);
      y += h + 6;
    }
  }

  // Rodapé em todas as páginas
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    const fy = H - 34;
    doc.setDrawColor(...LINHA);
    doc.line(M, fy - 8, M + L, fy - 8);
    fonte("normal", 8, CINZA);
    doc.text(
      `${interno ? "USO INTERNO - não enviar ao cliente   |   " : ""}Gerado em ${hoje()}${paginas > 1 ? `   |   Página ${p} de ${paginas}` : ""}`,
      M,
      fy + 6,
    );
    if (logo) {
      const s = tamLogo(80, 20);
      try {
        doc.addImage(logo.data, "PNG", W - M - s.w, fy - 4, s.w, s.h, "logo", "FAST");
      } catch {
        /* sem logo */
      }
    }
  }

  const nomeArq = `${interno ? "Orcamento-interno" : "Proposta"}-${d.numero ?? "rascunho"}-${marca}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w.-]+/g, "_");
  doc.save(`${nomeArq}.pdf`);
}
