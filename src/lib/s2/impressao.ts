/**
 * Documentos impressos do S2 (romaneio de entrega e etiquetas 10 x 8 cm).
 * HTML aberto numa janela para imprimir: as cores e fontes vão em CSS inline
 * porque não é interface do app (exceção no verificar-tokens, como src/lib/s1).
 */
import { toast } from "sonner";
import {
  enderecoCompleto,
  formatDate,
  formatNfs,
  itemVolumes,
  lotesResumo,
  nfsDoRomaneio,
  signedUrl,
  volumeLotes,
  type Cliente,
  type Romaneio,
  type RomaneioItem,
} from "./gestao";

export function abrirJanelaImpressao(html: string) {
  const w = window.open("", "_blank");
  if (!w) {
    toast.error("Permita pop-ups para imprimir.");
    return;
  }
  w.document.write(html);
  w.document.close();
}

export async function printRomaneio(r: Romaneio, todos: Romaneio[] = [], cliente?: Cliente) {
  const itensDoc = r.delivery_receipt_items ?? [];
  const nf = (r.invoice_number ?? "").trim().toLowerCase();
  const finalizado = (i: RomaneioItem) => {
    if (!nf) return false;
    const nome = i.item_name.trim().toLowerCase();
    let fat = 0;
    let ent = 0;
    for (const x of todos.length ? todos : [r])
      for (const y of x.delivery_receipt_items ?? [])
        if (
          (x.invoice_number ?? "").trim().toLowerCase() === nf &&
          y.item_name.trim().toLowerCase() === nome
        ) {
          fat = Math.max(fat, Number(y.invoiced_quantity) || 0);
          ent += Number(y.quantity) || 0;
        }
    return fat > 0 && ent >= fat;
  };
  const rows = itensDoc
    .map((i) => {
      const vols = itemVolumes(i);
      const soma = vols.reduce((a, b) => a + b, 0);
      const lotes = volumeLotes(vols);
      const detalhe = `<b>${soma.toLocaleString("pt-BR")} unidades</b><br><span style="font-size:12px">${escapeHtml(lotesResumo(lotes))} · ${vols.length} volume${vols.length === 1 ? "" : "s"}</span>`;
      return `<tr><td>${escapeHtml(i.item_name)}${finalizado(i) ? ' <span style="display:inline-block;border:1px solid #16a34a;color:#16a34a;border-radius:999px;padding:0 6px;font-size:11px">✅ Item Finalizado</span>' : ""}</td><td>${i.item_code ? escapeHtml(i.item_code) : ""}</td><td>${i.order_code ? escapeHtml(i.order_code) : "—"}</td><td>${detalhe}</td></tr>`;
    })
    .join("");

  const logo = await signedUrl(r.issuer_logo_url);
  const mostrarNf = r.invoice_mode !== "Não foi preciso" && !!r.invoice_number;
  const razaoSocial = cliente?.razao_social || r.receiver_name;
  const nomeFantasia = cliente?.nome_fantasia?.trim();
  const recebedor = `${escapeHtml(razaoSocial)}${nomeFantasia && nomeFantasia !== razaoSocial ? `<br><span class="trade-name">— ${escapeHtml(nomeFantasia)}</span>` : ""}`;

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${r.number}</title>
<style>
  *{box-sizing:border-box}
  body{font-family:Arial,Helvetica,sans-serif;color:#22312a;margin:32px}
  .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #000;padding-bottom:12px}
  .head img{max-height:56px;max-width:230px;margin-bottom:8px;display:block}
  .brand{font-size:22px;font-weight:bold;color:#13543c}
  .num{font-size:18px;font-weight:bold;color:#d06c1d}
  .issuer{margin-top:12px;font-size:13px;font-weight:bold;color:#13543c}
  .trade-name{display:inline-block;margin-top:3px;font-weight:normal;color:#4b5563}
  h2{font-size:13px;text-transform:uppercase;letter-spacing:.06em;margin:22px 0 8px;color:#13543c}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;font-size:13px}
  table{width:100%;border-collapse:collapse;font-size:13px;margin-top:4px}
  th,td{border:1px solid #000;padding:7px}
  th{background:#eef2ef;text-align:left}
  .sign{border-top:1px solid #000;padding-top:8px;font-size:12px}
  .sign-grid{display:grid;grid-template-columns:1fr 1fr;gap:40px 40px;margin-top:70px}
  @media print{body{margin:12mm}}
</style></head><body>
<div class="head">
  <div>${logo ? `<img src="${logo}" alt="Logo do emissor">` : ""}<div class="brand">Romaneio de Entrega</div></div>
  <div style="text-align:right"><div class="num">${escapeHtml(r.number)}</div><div style="font-size:12px">Emissão: ${formatDate(r.issue_date)}</div></div>
</div>
<div class="issuer">Emissor: ${escapeHtml(r.issuer_name ?? "-")}</div>
<h2>Dados da entrega</h2>
<div class="grid">
  <div><b>Recebedor/Empresa:</b> ${recebedor}</div>
  <div><b>CNPJ:</b> ${escapeHtml(r.receiver_cnpj ?? "-")}</div>
  <div><b>Endereço:</b> ${escapeHtml(enderecoCompleto(r) || r.address || "-")}</div>
  <div><b>Emitido por:</b> ${escapeHtml(r.issued_by_name ?? "-")}</div>
  ${mostrarNf ? `<div><b>Notas Fiscais:</b> ${escapeHtml(formatNfs(nfsDoRomaneio(r), " | "))}</div>` : ""}
</div>
<h2>Itens</h2>
<table><thead><tr><th>Item</th><th>Código</th><th>Nº Pedido</th><th style="width:230px">Volumes / Quantidade</th></tr></thead><tbody>${rows}</tbody></table>
${r.notes ? `<h2>Observações</h2><p style="font-size:13px">${escapeHtml(r.notes)}</p>` : ""}
<div class="sign-grid">
  <div class="sign">Assinatura do recebedor</div>
  <div class="sign">Nome legível</div>
  <div class="sign">RG / CPF</div>
  <div class="sign">Data _____ / _____ / __________</div>
</div>
<script>window.onload=function(){window.print()}</script>
</body></html>`;

  abrirJanelaImpressao(html);
}

export async function printEtiquetas(r: Romaneio, only?: RomaneioItem) {
  const itens = only ? [only] : (r.delivery_receipt_items ?? []);
  if (!itens.length) {
    toast.error("Este romaneio não possui itens para etiquetar.");
    return;
  }
  const logo = await signedUrl(r.issuer_logo_url);
  const mostrarNf = r.invoice_mode !== "Não foi preciso" && !!r.invoice_number;

  // One label per volume; the pagination counter RESTARTS per item.
  const labels = itens
    .flatMap((i) => {
      const vols = itemVolumes(i);
      return vols.map((qty, boxIdx) => ({ i, qty, boxIdx, totalDeCaixas: vols.length }));
    })
    .map(({ i, qty, boxIdx, totalDeCaixas }) => {
      return `<div class="label">
  <div class="lbl-head">
    ${logo ? `<img src="${logo}" alt="Logo">` : `<span class="lbl-issuer">${escapeHtml(r.issuer_name ?? "")}</span>`}
    <div class="head-right"><div class="pag">${boxIdx + 1}/${totalDeCaixas}</div><div class="qtd">Qtde. ${qty.toLocaleString("pt-BR")}</div></div>
  </div>
  <div class="cliente">Cliente: ${escapeHtml(r.receiver_name)}</div>
  <div class="desc">Nome do item: ${escapeHtml(i.item_name)}</div>
  ${i.item_code ? `<div class="linha">Código do item: ${escapeHtml(i.item_code)}</div>` : ""}
  ${i.order_code ? `<div class="linha">Pedido: ${escapeHtml(i.order_code)}</div>` : ""}
  ${mostrarNf ? `<div class="linha">${escapeHtml(formatNfs(nfsDoRomaneio(r), " | "))}</div>` : ""}
  <div class="lbl-foot"><span>${formatDate(r.issue_date)}</span><span>${escapeHtml(r.issuer_name ?? r.issued_by_name ?? "")}</span></div>
</div>`;
    })
    .join("");

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Etiquetas ${escapeHtml(r.number)}</title>
<style>
  @page{size:100mm 80mm;margin:0}
  *{box-sizing:border-box}
  body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#111;background:#f4f4f4}
  .label{width:100mm;height:80mm;padding:5mm;background:#fff;display:flex;flex-direction:column;page-break-after:always;overflow:hidden}
  .lbl-head{display:flex;align-items:flex-start;justify-content:space-between;border-bottom:1px solid #000;padding-bottom:2mm}
  .lbl-head img{max-height:16mm;max-width:48mm;object-fit:contain}
  .lbl-issuer{font-size:13pt;font-weight:bold}
  .head-right{text-align:right}
  .pag{font-size:20pt;font-weight:bold;line-height:1}
  .qtd{margin-top:1mm;font-size:14pt;font-weight:bold}
  .cliente{margin-top:3mm;font-size:14pt;font-weight:bold}
  .linha{font-size:10pt;margin-top:1mm}
  .desc{margin-top:2mm;font-size:15pt;font-weight:bold;line-height:1.15}
  .lbl-foot{margin-top:auto;display:flex;justify-content:space-between;font-size:9pt;color:#444;border-top:1px solid #000;padding-top:2mm}
  @media screen{body{padding:10px}.label{margin:0 auto 10px;box-shadow:0 1px 6px rgba(0,0,0,.2)}}
  @media print{body{background:#fff;padding:0}.label:last-child{page-break-after:auto}}
</style></head><body>
${labels}
<script>window.onload=function(){window.print()}</script>
</body></html>`;

  abrirJanelaImpressao(html);
}

export function escapeHtml(s: string) {
  return s.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );
}

/** Escala tipográfica da etiqueta avulsa por quantidade de caracteres (em pt). */
export function escalaEtiqueta(len: number) {
  if (len <= 20) return { titlePt: 30, subPt: 13, weight: 700 };
  if (len <= 45) return { titlePt: 22, subPt: 12, weight: 700 };
  if (len <= 80) return { titlePt: 16, subPt: 11, weight: 600 };
  return { titlePt: 12, subPt: 9.5, weight: 400 };
}

/** HTML das etiquetas avulsas 10 x 8 cm (pastas e documentos). */
export function htmlEtiquetaAvulsa(opts: {
  logo: string | null;
  issuerName: string;
  title: string;
  subtitle: string;
  copies: number;
  imprimir: boolean;
}) {
  const { logo, issuerName, title, subtitle, copies, imprimir } = opts;
  const sc = escalaEtiqueta(title.trim().length);
  const label = `<div class="label">
  <div class="top">${
    logo
      ? `<img src="${logo}" alt="Logo ${escapeHtml(issuerName)}">`
      : `<div class="issuer">${escapeHtml(issuerName)}</div>`
  }</div>
  <div class="body">
    <div class="title">${escapeHtml(title)}</div>
    ${subtitle ? `<div class="sub">${escapeHtml(subtitle)}</div>` : ""}
  </div>
</div>`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Etiquetas — ${escapeHtml(title)}</title>
<style>
  @page{size:100mm 80mm;margin:0}
  *{box-sizing:border-box}
  body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#000;background:#f4f4f4}
  .label{width:100mm;height:80mm;padding:5mm;background:#fff;border:1px solid #000;display:flex;flex-direction:column;align-items:center;break-after:page;page-break-after:always;overflow:hidden}
  .top{width:100%;display:flex;justify-content:center;align-items:center;border-bottom:1px solid #000;padding-bottom:5mm;min-height:20mm}
  .top img{max-height:18mm;max-width:60mm;object-fit:contain}
  .issuer{font-size:14pt;font-weight:bold;text-align:center}
  .body{flex:1;width:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:5mm 0 0;overflow:hidden}
  .title{font-size:${sc.titlePt}pt;font-weight:${sc.weight};line-height:1.15;text-transform:uppercase;word-break:break-word;overflow-wrap:anywhere;max-width:100%}
  .sub{margin-top:4mm;font-size:${sc.subPt}pt;line-height:1.25;word-break:break-word;overflow-wrap:anywhere;max-width:100%}
  @media screen{body{padding:10px}.label{margin:0 auto 10px}}
  @media print{body{background:#fff;padding:0}.label:last-child{break-after:auto;page-break-after:auto}}
</style></head><body>
${Array.from({ length: copies }, () => label).join("\n")}
${imprimir ? `<script>window.onload=function(){window.print()}</script>` : ""}
</body></html>`;
}
