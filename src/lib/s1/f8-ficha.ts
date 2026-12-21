/**
 * Constantes e regras da ficha F8 (porte do topo de src/routes/_authenticated/ficha-f8.$id.tsx do S1).
 * Ficam em src/lib/s1/ porque guardam as cores das legendas técnicas (dado da
 * ficha impressa, não do tema) e são compartilhadas com o PDF.
 */
import { supabase } from "@/lib/supabase/client";
import { F8_STATUSES } from "./f8-status";
import { MODELS, MATERIALS, FINISHINGS, type FinishingId } from "./pricing";
import { resolveSwatch } from "./pantone";
import { nomeDeFinishingNovo, normAcabamento } from "./acabamentos";

export const MODELO_OPTIONS = [
  "Aba Avião",
  "Fundo Automático",
  "Fundo Semi-Automático",
  "Tampa e Base",
  "Luva e Gaveta",
  "Estojo com Imã",
  "Cartucho Simples",
  "Tampa Acoplada",
  "Com Berço",
  "Com Lombada",
  "Food Click-Lock",
  "Food Selável",
  "Hexagonal",
  "Sacola",
  "Sacola de Papel",
  "Tag",
  "Cartela",
  "Envelope",
  "Flyer",
  "Outros",
];

export const FECHAMENTO_OPTIONS = [
  "Aba Avião",
  "Fundo Automático",
  "Fundo Semi-Automático",
  "Click-Lock",
  "Selagem Térmica",
  "Cola Lateral",
  "Imã",
  "Encaixe",
  "Sacola",
  "Sem fechamento",
];

export const IMPRESSAO_OPTIONS = ["Offset", "Silk", "Sem impressão"];

export const REFERENCIA_COR_OPTIONS = [
  "Sem Referência (seguir arquivo)",
  "Seguir Pantone",
  "Amostra Física",
  "Aprovação em Máquina",
] as const;

/** Mesmas opções de lados/cores usadas na SOD. */
export const LADOS_OPTIONS = ["Frente", "Frente e Verso", "Sem Impressão"];

export function normalizeLados(cores: string): string {
  if (!cores) return "";
  if (/sem\s*impress/i.test(cores)) return "Sem Impressão";
  if (/frente\s*e\s*verso/i.test(cores)) return "Frente e Verso";
  const m = cores.match(/(\d)\s*[xX]\s*(\d)/);
  if (m) {
    const a = Number(m[1]), b = Number(m[2]);
    if (a === 0 && b === 0) return "Sem Impressão";
    return b > 0 ? "Frente e Verso" : "Frente";
  }
  if (/frente|1\s*lado/i.test(cores)) return "Frente";
  return "";
}

/** Acabamento específico de estrutura rígida (com seletor de espessura). */
export const ACOPLAMENTO_PARANA = "Acoplamento em Papel Paraná";

export const ACOPLAMENTO_ESPESSURAS = ["1.6mm", "1.9mm", "2.0mm", "Outra espessura"] as const;

/** Mesma lista de acabamentos disponível na SOD, agrupada. */
export const ACABAMENTO_GROUPS: { label: string; options: string[] }[] = [
  {
    label: "Vernizes",
    options: [
      "Verniz Offset Brilho",
      "Verniz Offset Fosco",
      "Verniz UV Total",
      "Verniz UV Localizado (Reserva)",
      "Verniz Soft Touch",
      "Verniz Blister",
    ],
  },
  {
    label: "Laminações",
    options: [
      "Laminação BOPP Fosco",
      "Laminação BOPP Brilho",
      "Laminação Soft Touch",
      "Laminação Holográfica",
      "Laminação P.E. Brilho",
      "Laminação P.E. Interna (Barreira)",
    ],
  },
  {
    label: "Hotstamping",
    options: ["Hotstamping Dourado", "Hotstamping Prata", "Hotstamping Outras Cores"],
  },
  {
    label: "Estruturais & Acessórios",
    options: [
      "Alto Relevo",
      "Baixo Relevo",
      "Gofragem",
      "Ilhós",
      "Alça",
      "Cordão Gorgurão",
      "Cordão Cetim",
      "Cordão (outros)",
      "Reforço de Fundo",
      "Reforço de Boca / Alça",
      "Forro Interno Impresso",
      "Janela PET 0,18 mm",
      "Janela PET 0,25 mm",
      "Janela PET 0,30 mm",
      "Janela PVC",
      ACOPLAMENTO_PARANA,
    ],
  },
];

/** Acabamentos que ativam o detalhamento de cores do hotstamping. */
export const HOT_OPTIONS = ["Hotstamping Dourado", "Hotstamping Prata", "Hotstamping Outras Cores"];
/** Acabamentos que ativam a especificação do cordão/alça. */
export const CORDAO_OPTIONS = ["Alça", "Cordão Gorgurão", "Cordão Cetim", "Cordão (outros)", "Reforço de Boca / Alça"];



export const HOTSTAMPING_COR_OPTIONS = [
  "Dourado",
  "Prata",
  "Cobre / Rose",
  "Holográfico",
  "Vermelho",
  "Azul",
  "Verde",
  "Preto",
  "Branco",
  "Outro",
];

/** Slots de arquivos de arte suportados pela F8. */
export type ArtSlot = "frente" | "verso" | "suporte" | "desenho" | "ferramental";

/** Item de legenda do quadro de ferramentais (PG 02). */
export interface F8Legenda {
  cor: string;
  label: string;
}

/** Legendas padrão do quadro de ferramentais. */
export const LEGENDAS_PADRAO: F8Legenda[] = [
  { cor: "#7C3AED", label: "Verniz Localizado" },
  { cor: "#DC2626", label: "Vinco (Crease)" },
  { cor: "#111827", label: "Corte (Cut)" },
  { cor: "#EAB308", label: "Hotstamping" },
  { cor: "#2563EB", label: "Relevo Seco" },
];

/** Acabamentos que exigem máscara técnica (habilitam a PG 02). */
export function temAcabamentoEspecial(acabamentos: string[]): boolean {
  return acabamentos.some((a) => /hotstamping|uv localizado|relevo/i.test(a));
}


export interface F8ColorState {
  cromia: boolean;
  cmyk: { c: boolean; m: boolean; y: boolean; k: boolean };
  pantoneAtivo: boolean;
  pantoneList: string[];
  tintaEspecialAtiva: boolean;
  tintaBrancaSilk: boolean;
  tintaEspecialOutra: string;
  /** HEX manual por código de cor (fallback quando não está no dicionário). */
  swatchHex?: Record<string, string>;
}

export interface F8FormState {
  maquinaImpressao?: string;
  // Bloco 1 — Informações do Produto
  produto: string;
  representante: string;
  modeloEmbalagem: string;
  fechamento: string;
  // Bloco 2 — Substrato, Corte e Aproveitamento
  substratoReal: string;
  formatoAbertoX: string;
  formatoAbertoY: string;
  formatoFechadoX: string;
  formatoFechadoY: string;
  formatoFechadoZ: string;
  facaFormatoLargura: string;
  facaFormatoAltura: string;
  aproveitamento: string;
  codigoFaca: string;
  faca_existente?: boolean;
  facaRefileLargura: string;
  facaRefileAltura: string;
  // Bloco 3 — Impressão
  tipoImpressao: string;
  ladosImpressao: string;
  referenciaCor: string;
  frente: F8ColorState;
  verso: F8ColorState;
  // Bloco 4 — Acabamentos
  acabamentos: string[];
  /** Vernizes/laminações aplicados no Verso / Interno. */
  acabamentosVerso?: string[];
  hotstampingCores: string[];
  hotstampingOutro: string;
  /** Cor do hotstamping herdada da SOD (ex.: "Café 990"). */
  corHotstamping?: string;
  /** Formato do clichê (ex.: "87x27,5mm"). */
  formatoHotRelevo?: string;
  /** Especificação detalhada do cordão/alça. */
  especificacaoCordao?: string;
  acoplamentoParanaEspessura: string;
  acoplamentoParanaOutra: string;
  acabamentosObs: string;
  // Bloco 5 — Observações Gerais
  observacoesGerais: string;
  // Pré-Impressão / Arte
  artproLink: string;
  artAssetPath: string;
  artVersoPath: string;
  /** Arte do componente conjugado / suporte (opcional). */
  artSuportePath: string;
  /** Esquema de montagem / imposição na chapa (opcional). */
  desenhoTecnicoPath: string;
  /** Arquivo técnico / ferramentais (máscaras) — habilita a PG 02. */
  ferramentalPath: string;
  /** Legendas configuráveis do quadro de ferramentais. */
  legendas?: F8Legenda[];
  statusProducao: string;
  // Histórico de Revisões
  revisoes: F8Revisao[];
}


export interface F8Revisao {
  data: string;
  num: string;
  descricao: string;
}

/** Um produto/embalagem da SOD com seus componentes técnicos. */
export interface F8Produto {
  itemId: string;
  nome: string;
  comps: string[];
}

export const DEFAULT_ITEM_ID = "produto-1";

/** Chave única do formulário: produto::componente. */
export function keyOf(itemId: string, comp: string): string {
  return `${itemId}::${comp}`;
}
export function produtoIdOf(key: string): string {
  return key.split("::")[0] ?? "";
}
export function compName(key: string): string {
  const parts = String(key ?? "").split("::");
  return (parts.length > 1 ? parts[parts.length - 1]! : parts[0]!).trim();
}
/** Remove qualquer contaminação de ID interno digitada/colada no nome. */
export function sanitizeCompName(raw: string): string {
  return String(raw ?? "")
    .split("::")
    .pop()!
    .replace(/^item-[a-z0-9]+-[a-z0-9]+\s*/i, "")
    .trim();
}





export const STATUS_PRODUCAO_OPTIONS: readonly string[] = F8_STATUSES;

export const EMPTY_COLOR: F8ColorState = {
  cromia: false,
  cmyk: { c: true, m: true, y: true, k: true },
  pantoneAtivo: false,
  pantoneList: [],
  tintaEspecialAtiva: false,
  tintaBrancaSilk: false,
  tintaEspecialOutra: "",
  swatchHex: {},
};

export const EMPTY_F8: F8FormState = {
  produto: "",
  representante: "",
  modeloEmbalagem: "",
  fechamento: "",
  substratoReal: "",
  formatoAbertoX: "",
  formatoAbertoY: "",
  formatoFechadoX: "",
  formatoFechadoY: "",
  formatoFechadoZ: "",
  facaFormatoLargura: "",
  facaFormatoAltura: "",
  aproveitamento: "",
  codigoFaca: "",
  faca_existente: false,
  facaRefileLargura: "",
  facaRefileAltura: "",
  tipoImpressao: "Offset",
  ladosImpressao: "",
  referenciaCor: "",
  frente: EMPTY_COLOR,
  verso: EMPTY_COLOR,
  acabamentos: [],
  hotstampingCores: [],
  hotstampingOutro: "",
  acoplamentoParanaEspessura: "",
  acoplamentoParanaOutra: "",
  acabamentosObs: "",
  observacoesGerais: "",
  artproLink: "",
  artAssetPath: "",
  artVersoPath: "",
  artSuportePath: "",
  desenhoTecnicoPath: "",
  ferramentalPath: "",
  legendas: LEGENDAS_PADRAO,
  revisoes: [],

  statusProducao: "Aguardando Fechamento",
};

/** Remove acentos/caracteres inválidos para chaves do Supabase Storage. */
export function slugifyKey(s: string): string {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .toLowerCase();
}

/** Sanitiza o nome do arquivo preservando a extensão. */
export function sanitizeFileName(name: string): string {
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? slugifyKey(name.slice(dot + 1)) : "";
  const safeBase = slugifyKey(base) || "arquivo";
  return ext ? `${safeBase}.${ext}` : safeBase;
}


/** "4x4", "2x1" → frente e verso. "4x0" → somente frente. */
export function isDuplex(lados: string): boolean {
  return normalizeLados(lados) === "Frente e Verso";
}

/** Mapa código -> HEX resolvido (dicionário Pantone + override manual). */
export function buildSwatches(spec: F8ColorState): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of spec.pantoneAtivo ? spec.pantoneList : []) {
    const hex = resolveSwatch(p, spec.swatchHex);
    if (hex) out[p] = hex;
  }
  for (const t of tintasList(spec)) {
    const hex = resolveSwatch(t, spec.swatchHex);
    if (hex) out[t] = hex;
  }
  return out;
}

export function tintasList(spec: F8ColorState): string[] {
  if (!spec.tintaEspecialAtiva) return [];
  return [spec.tintaBrancaSilk ? "Branca (Silk)" : "", spec.tintaEspecialOutra].filter(
    Boolean,
  ) as string[];
}





export function modelLabel(id?: string): string {
  if (!id) return "";
  return MODELS.find((m) => m.id === id)?.name ?? id;
}
export function materialLabel(id?: string): string {
  if (!id) return "";
  return MATERIALS.find((m) => m.id === id)?.label ?? id;
}

export const FINISHING_ID_TO_F8: Partial<Record<FinishingId, string>> = {
  "verniz-offset-brilho": "Verniz Offset Brilho",
  "verniz-offset-fosco": "Verniz Offset Fosco",
  "verniz-uv": "Verniz UV Localizado (Reserva)",
  "verniz-uv-total": "Verniz UV Total",
  "verniz-soft-touch": "Verniz Soft Touch",
  "verniz-blister": "Verniz Blister",
  "lam-bopp-fosco": "Laminação BOPP Fosco",
  "lam-bopp-brilho": "Laminação BOPP Brilho",
  "lam-soft-touch": "Laminação Soft Touch",
  "lam-holografica": "Laminação Holográfica",
  "lam-pe-brilho": "Laminação P.E. Brilho",
  "lam-pe-interna": "Laminação P.E. Interna (Barreira)",
  "hot-dourado": "Hotstamping Dourado",
  "hot-prata": "Hotstamping Prata",
  "hot-outros": "Hotstamping Outras Cores",
  relevo: "Alto Relevo",
  "alto-relevo": "Alto Relevo",
  "baixo-relevo": "Baixo Relevo",
  gofragem: "Gofragem",
  ilhos: "Ilhós",
  alca: "Alça",
  gorgurao: "Cordão Gorgurão",
  cetim: "Cordão Cetim",
  "cordao-outros": "Cordão (outros)",
  "reforco-fundo": "Reforço de Fundo",
  "reforco-boca": "Reforço de Boca / Alça",
  "forro-interno-impresso": "Forro Interno Impresso",
  "janela-pet-018": "Janela PET 0,18 mm",
  "janela-pet-025": "Janela PET 0,25 mm",
  "janela-pet-030": "Janela PET 0,30 mm",
  "berco-cartao": "Berço em Cartão",
  "berco-parana": "Berço em Paraná",
  "berco-eva": "Berço em EVA",
};

/** Tags legadas substituídas por opções atuais (nunca renderizadas na F8). */
export const LEGACY_ACABAMENTO: Record<string, string> = {
  "Relevo Seco / Embossing": "Alto Relevo",
  "Relevo Seco": "Alto Relevo",
  "Reforço de Boca": "Reforço de Boca / Alça",
};

/** Vernizes e laminações aceitam "Aplicar no Verso / Interno". */
export function isFaceAcabamento(a: string): boolean {
  return /^(verniz|laminação)/i.test(a);
}

/** Rótulos para o PDF com indicação de face interna. */
export function withVersoSuffix(list: string[], verso?: string[]): string[] {
  const set = new Set(verso ?? []);
  return list.map((a) => (set.has(a) ? `${a} (Verso / Interno)` : a));
}

/** Instrução de produção para acabamentos no Verso / Interno, sem duplicar. */
export function appendVersoLine(obs: string, verso: string[]): string {
  if (!verso.length) return obs;
  const linha = `Aplicar no Verso / Interno: ${verso.join(", ")}`;
  if ((obs ?? "").includes(linha)) return obs;
  return [(obs ?? "").trim(), linha].filter(Boolean).join("\n");
}

export function sanitizeAcabamentos(list: string[]): string[] {
  return Array.from(new Set(list.map((a) => LEGACY_ACABAMENTO[a.trim()] ?? a)));
}

export interface SodExtras {
  corHot: string;
  formatoHot: string;
  cordao: string;
}

/** Lê especificações de hotstamping / cordão da SOD (camelCase ou snake_case). */
export function readSodExtras(item: unknown): SodExtras {
  const o = (item ?? {}) as Record<string, unknown>;
  const pick = (...keys: string[]) => {
    for (const k of keys) {
      const v = o[k];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
    return "";
  };
  return {
    corHot: pick("hotstampingCor", "cor_hotstamping", "corHotstamping"),
    formatoHot: pick("hotRelevoFormato", "formato_hot_relevo", "formatoHotRelevo"),
    cordao: pick(
      "especificacaoCordaoAlca",
      "especificacao_cordao_alca",
      "cordaoOutrosDetalhe",
      "cordao_outros_detalhe",
    ),
  };
}

/** Concatena as especificações da SOD nas Observações Gerais sem duplicar linhas. */
export function appendSodLines(obs: string, x: SodExtras): string {
  const lines: string[] = [];
  if (x.corHot)
    lines.push(`Hotstamping: ${x.corHot}${x.formatoHot ? ` — Formato ${x.formatoHot}` : ""}`);
  else if (x.formatoHot) lines.push(`Formato do Clichê: ${x.formatoHot}`);
  if (x.cordao) lines.push(`Cordão/Alça: ${x.cordao}`);
  const atual = obs ?? "";
  const novas = lines.filter((l) => {
    if (atual.includes(l)) return false;
    // Não duplica quando a mesma linha já foi salva com um rótulo anterior (ex.: "Formato Hot/Relevo: 69x133 mm").
    const i = l.indexOf(": ");
    const valor = i >= 0 ? l.slice(i + 2).trim() : "";
    return !(valor && atual.includes(valor));
  });
  if (!novas.length) return atual;
  return [atual.trim(), ...novas].filter(Boolean).join("\n");
}

export function hotstampingBadgeLabel(cores: string[], corNome: string | undefined, fallback: string): string {
  if (cores.includes("Outro") && corNome?.trim()) return `Hotstamping (${corNome.trim()})`;
  if (cores.includes("Dourado") && !cores.includes("Prata")) return "Hotstamping Dourado";
  if (cores.includes("Prata") && !cores.includes("Dourado")) return "Hotstamping Prata";
  return fallback;
}

export function mapFinishings(
  ids: FinishingId[] = [],
  corHot = "",
): { acabamentos: string[]; hotCores: string[] } {
  const acabamentos: string[] = [];
  for (const id of ids) {
    const mapped = FINISHING_ID_TO_F8[id] ?? nomeDeFinishingNovo(String(id)) ?? undefined;
    if (mapped && !acabamentos.some((a) => normAcabamento(a) === normAcabamento(mapped)))
      acabamentos.push(mapped);
  }
  // Mapeamento estrito da cor do hotstamping (nada vem marcado por padrão).
  let hotCores: string[] = [];
  if (ids.includes("hot-outros" as FinishingId) || corHot.trim()) hotCores = ["Outro"];
  else if (ids.includes("hot-dourado" as FinishingId)) hotCores = ["Dourado"];
  else if (ids.includes("hot-prata" as FinishingId)) hotCores = ["Prata"];
  return { acabamentos: sanitizeAcabamentos(acabamentos), hotCores };
}

export function deriveImpressao(ids: FinishingId[] = []): string {
  if (ids.includes("print-4x0") || ids.includes("print-4x4")) return "Offset";
  return "";
}

export function deriveLados(ids: FinishingId[] = []): string {
  if (ids.includes("print-4x4")) return "Frente e Verso";
  if (ids.includes("print-4x0")) return "Frente";
  return "";
}

export function deriveFechamento(modelId?: string): string {
  if (!modelId) return "";
  if (modelId.includes("fundo-automatico")) return "Fundo Automático";
  if (modelId.includes("fundo-semi-automatico")) return "Fundo Semi-Automático";
  if (modelId.includes("estojo-ima")) return "Imã";
  if (modelId.includes("food-click")) return "Click-Lock";
  if (modelId.includes("food-selavel")) return "Selagem Térmica";
  if (modelId.includes("luva-gaveta")) return "Encaixe";
  if (modelId.includes("sacola")) return "Sacola";
  return "";
}

export function deriveModeloOption(modelId?: string): string {
  if (!modelId) return "";
  const name = modelLabel(modelId);
  const hit = MODELO_OPTIONS.find((o) => o.toLowerCase() === name.toLowerCase());
  return hit ?? "Outros";
}

/**
 * Gera URL assinada (12h) para um arquivo da F8 (bucket system-assets) ou
 * herdado da engenharia da SOD (bucket request-files).
 */
export async function signAsset(path: string): Promise<string | null> {
  const bucket = path.startsWith("engineering/") ? "request-files" : "system-assets";
  const { data } = await supabase().storage.from(bucket).createSignedUrl(path, 60 * 60 * 12);
  return data?.signedUrl ?? null;
}

/** Cor sugerida para uma legenda técnica nova (dado da ficha impressa). */
export const NOVA_LEGENDA_COR = "#0F766E";
/** Tom do seletor de cor quando o Pantone não tem amostra conhecida. */
export const SWATCH_PADRAO = "#cccccc";
