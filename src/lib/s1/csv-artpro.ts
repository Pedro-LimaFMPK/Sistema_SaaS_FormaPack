import { FINISHINGS, MATERIALS, MODELS, type Config } from "./pricing";
import type { PackagingRequest, RequestItem } from "./requests";

/** Quebra "Triplex 300g" em { paper: "Triplex", weight: "300g" }. */
function splitMaterial(materialId: string): { paper: string; weight: string } {
  const mat = MATERIALS.find((m) => m.id === materialId);
  const label = mat?.label ?? materialId;
  const m = label.match(/^(.*?)\s+(\d+\s*g.*)$/i);
  if (m) return { paper: m[1].trim(), weight: m[2].trim() };
  return { paper: label, weight: "" };
}

function modelLabel(modelId: string): string {
  return MODELS.find((m) => m.id === modelId)?.name ?? modelId;
}

function finLabel(id: string): string {
  return FINISHINGS.find((f) => f.id === id)?.label ?? id;
}

function joinFin(item: Config, ids: string[]): string {
  return item.finishings
    .filter((f) => ids.includes(f))
    .map(finLabel)
    .join(" + ");
}

function csvEscape(v: string): string {
  // Protege quebras, aspas e ponto-e-vírgula
  if (/[;"\r\n]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

const LAMINATION_IDS = [
  "lam-bopp-fosco",
  "lam-bopp-brilho",
  "lam-soft-touch",
  "lam-pe-brilho",
  "lam-pe-interna",
];
const VARNISH_OFFSET_IDS = ["verniz-offset-brilho", "verniz-offset-fosco"];
const VARNISH_UV_IDS = ["verniz-uv"];
const HOT_IDS = ["hot-dourado", "hot-prata", "hot-outros"];
const RELEVO_IDS = ["relevo", "alto-relevo", "baixo-relevo"];
const GOFRAGEM_IDS = ["gofragem"];
const ACOPLAMENTO_LABEL: Record<string, string> = {
  "1.2mm": "Paraná 1.2mm",
  "1.6mm": "Paraná 1.6mm",
  "2.0mm": "Paraná 2.0mm",
};

export function buildArtProCsv(req: PackagingRequest, item: RequestItem): string {
  const { paper, weight } = splitMaterial(item.material);
  const dataStr = new Date(req.createdAt).toLocaleDateString("pt-BR");
  const dims = `${item.height}x${item.width}x${item.length}`;

  const rows: [string, string][] = [
    ["Data", dataStr],
    ["Cliente", req.client.name],
    ["Informe o CNPJ", req.client.cnpj],
    ["Endereco Fiscal", req.client.address],
    ["Representante", req.client.representante],
    ["Faturamento", req.client.faturamento],
    ["Modelo da Embalagem", modelLabel(item.modelId)],
    ["Condicoes de Pagamento", req.client.condicaoPagamento],
    ["Quantidades", String(item.quantity ?? "")],
    ["Nome do Produto", item.nomeProduto?.trim() || modelLabel(item.modelId)],
    ["Substrato", item.papelEspecialDetalhe?.trim() ? `${paper} — ${item.papelEspecialDetalhe.trim()}` : paper],
    ["Gramatura", weight],
    ["Aproveitamento", item.aproveitamento ?? ""],
    ["Formato Fechado altXLargXprof", dims],
    ["Cores", item.cores],
    ["Laminacão", joinFin(item, LAMINATION_IDS)],
    ["Verniz Offset", joinFin(item, VARNISH_OFFSET_IDS)],
    ["Verniz U.V.", joinFin(item, VARNISH_UV_IDS)],
    ["Hotstamping", joinFin(item, HOT_IDS)],
    ["Cor do Hotstamping", item.hotstampingCor ?? ""],
    ["Formato Hotstamping/Relevo", item.hotRelevoFormato ?? ""],
    [
      "Acoplamento",
      item.acoplamento ? (ACOPLAMENTO_LABEL[item.acoplamento] ?? item.acoplamento) : "",
    ],
    ["Relevo", joinFin(item, RELEVO_IDS)],
    ["Gofragem", joinFin(item, GOFRAGEM_IDS)],
    ["Cordao (outros)", item.cordaoOutrosDetalhe ?? ""],
    ["Observacoes Gerais", item.observations],
  ];


  const lines = ["Name;Incoming form answer"];
  for (const [k, v] of rows) {
    lines.push(`${csvEscape(k)};${csvEscape(v ?? "")}`);
  }
  return lines.join("\r\n");
}

export function downloadArtProCsv(req: PackagingRequest) {
  // Gera 1 CSV por embalagem. Se >1 item, baixa em sequência.
  req.items.forEach((item, idx) => {
    const csv = buildArtProCsv(req, item);
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safe = (req.client.name || req.id).replace(/[^a-zA-Z0-9_-]+/g, "_");
    const suffix = req.items.length > 1 ? `-item${idx + 1}` : "";
    a.download = `artpro-${req.id}-${safe}${suffix}.csv`;
    document.body.appendChild(a);
    setTimeout(() => {
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, idx * 250);
  });
}
