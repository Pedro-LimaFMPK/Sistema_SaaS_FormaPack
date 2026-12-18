// =============================================================================
// FORMAPACK — Modelos, substratos, acabamentos e regras de dependência.
// (Lógica de preço removida — o app agora foca em solicitação técnica.)
// =============================================================================

export type CategoryId = "caixa-rigida" | "cartucho" | "food-box" | "sacolas" | "outros";

export type ModelId =
  | "rigida-tampa-base"
  | "rigida-estojo-ima"
  | "rigida-luva-gaveta"
  | "rigida-outros-especiais"
  | "cartucho-simples"
  | "cartucho-tampa-acoplada"
  | "cartucho-tampa-base"
  | "cartucho-luva-gaveta"
  | "cartucho-com-berco"
  | "cartucho-display"
  | "cartucho-fundo-semi-automatico"
  | "cartucho-fundo-automatico"
  | "food-click"
  | "food-selavel"
  | "food-tampa-acoplada"
  | "food-luva-gaveta"
  | "food-hexagonal"
  | "food-especiais"
  | "sacola-padrao"
  | "outros-tags"
  | "outros-cartelas"
  | "outros-envelope"
  | "outros-flyer";


export interface PackagingModel {
  id: ModelId;
  name: string;
  description: string;
  category: CategoryId;
}

export const CATEGORIES: { id: CategoryId; label: string; sub: string }[] = [
  { id: "caixa-rigida", label: "Caixa Rígida", sub: "Construção cartonada premium" },
  { id: "cartucho", label: "Cartucho", sub: "Cartonagens dobráveis e coladas" },
  { id: "food-box", label: "Food Box", sub: "Embalagens para alimentos" },
  { id: "sacolas", label: "Sacolas", sub: "Sacolas de papel personalizadas" },
  { id: "outros", label: "Outros", sub: "Tags, cartelas, envelopes e flyers" },
];

export const MODELS: PackagingModel[] = [
  {
    id: "rigida-tampa-base",
    name: "Tampa e Base",
    description: "Caixa rígida em duas peças.",
    category: "caixa-rigida",
  },
  {
    id: "rigida-estojo-ima",
    name: "Estojo com Imã",
    description: "Estojo rígido com fechamento magnético.",
    category: "caixa-rigida",
  },
  {
    id: "rigida-luva-gaveta",
    name: "Luva e Gaveta",
    description: "Construção rígida cinta + gaveta.",
    category: "caixa-rigida",
  },
  {
    id: "rigida-outros-especiais",
    name: "Outros formatos (especiais)",
    description: "Construções rígidas especiais sob medida.",
    category: "caixa-rigida",
  },


  {
    id: "cartucho-simples",
    name: "Simples",
    description: "Cartucho de aba reta padrão.",
    category: "cartucho",
  },
  {
    id: "cartucho-fundo-automatico",
    name: "Cartucho Fundo Automático",
    description: "Cartucho com fundo automático (crash-lock).",
    category: "cartucho",
  },
  {
    id: "cartucho-fundo-semi-automatico",
    name: "Cartucho Fundo Semi-Automático",
    description: "Cartucho com fundo de montagem semi-automática (4 cantos colados).",
    category: "cartucho",
  },
  {
    id: "cartucho-display",
    name: "Cartucho Display",
    description: "Cartucho com abertura para exposição no PDV.",
    category: "cartucho",
  },
  {
    id: "cartucho-tampa-acoplada",
    name: "Tampa Acoplada",
    description: "Cartucho com tampa integrada.",
    category: "cartucho",
  },
  {
    id: "cartucho-tampa-base",
    name: "Tampa e Base",
    description: "Cartucho em duas peças.",
    category: "cartucho",
  },
  {
    id: "cartucho-luva-gaveta",
    name: "Luva e Gaveta",
    description: "Cartucho deslizante.",
    category: "cartucho",
  },
  {
    id: "cartucho-com-berco",
    name: "Com Berço",
    description: "Cartucho com berço interno.",
    category: "cartucho",
  },

  {
    id: "food-click",
    name: "Click",
    description: "Food box com fechamento click-lock.",
    category: "food-box",
  },
  {
    id: "food-selavel",
    name: "Selável",
    description: "Food box com aba para selagem térmica.",
    category: "food-box",
  },
  {
    id: "food-tampa-acoplada",
    name: "Tampa Acoplada",
    description: "Food box com tampa integrada.",
    category: "food-box",
  },
  {
    id: "food-luva-gaveta",
    name: "Luva e Gaveta",
    description: "Food box deslizante.",
    category: "food-box",
  },
  {
    id: "food-hexagonal",
    name: "Hexagonal",
    description: "Food box hexagonal especial.",
    category: "food-box",
  },
  {
    id: "food-especiais",
    name: "Especiais",
    description: "Construções especiais sob demanda.",
    category: "food-box",
  },

  {
    id: "sacola-padrao",
    name: "Sacola de Papel",
    description: "Sacola personalizada com alça.",
    category: "sacolas",
  },

  { id: "outros-tags", name: "Tags", description: "Etiquetas pendentes.", category: "outros" },
  {
    id: "outros-cartelas",
    name: "Cartelas",
    description: "Cartelas de blister/papel.",
    category: "outros",
  },
  {
    id: "outros-envelope",
    name: "Envelope",
    description: "Envelopes personalizados.",
    category: "outros",
  },
  {
    id: "outros-flyer",
    name: "Flyer",
    description: "Flyers e folhetos impressos.",
    category: "outros",
  },
];

// =============================================================================
// SUBSTRATOS
// =============================================================================
export interface Material {
  id: string;
  label: string;
  categories: CategoryId[];
}

export const MATERIALS: Material[] = [
  { id: "couche-150-rigida", label: "Couché 150g", categories: ["caixa-rigida"] },
  { id: "papel-especial-rigida", label: "Papel Especial", categories: ["caixa-rigida"] },
  { id: "parana-0-8mm-rigida", label: "Paraná 0.8mm", categories: ["caixa-rigida"] },
  { id: "parana-1-9mm-rigida", label: "Paraná 1.9mm", categories: ["caixa-rigida"] },
  { id: "microondulado", label: "Microondulado", categories: ["caixa-rigida", "cartucho"] },
  { id: "triplex-220", label: "Triplex 220g", categories: ["cartucho"] },
  { id: "triplex-225", label: "Triplex 225g", categories: ["cartucho", "food-box"] },
  { id: "triplex-250", label: "Triplex 250g", categories: ["cartucho", "food-box"] },
  { id: "triplex-275", label: "Triplex 275g", categories: ["cartucho", "food-box"] },
  { id: "triplex-300", label: "Triplex 300g", categories: ["cartucho", "food-box"] },
  { id: "triplex-310", label: "Triplex 310g", categories: ["cartucho", "food-box"] },
  { id: "triplex-325", label: "Triplex 325g", categories: ["cartucho"] },
  { id: "triplex-350", label: "Triplex 350g", categories: ["cartucho", "food-box"] },
  { id: "duplex-205", label: "Duplex 205g", categories: ["cartucho"] },
  { id: "duplex-250", label: "Duplex 250g", categories: ["cartucho", "food-box"] },
  { id: "duplex-276", label: "Duplex 276g", categories: ["cartucho", "food-box"] },
  { id: "kraft-276", label: "Kraft 276g", categories: ["cartucho", "food-box"] },
  { id: "papel-especial-cartucho", label: "Papel Especial", categories: ["cartucho"] },
  { id: "couche-120-sacola", label: "Couché 120g", categories: ["sacolas"] },
  { id: "couche-150-sacola", label: "Couché 150g", categories: ["sacolas"] },
  { id: "couche-170-sacola", label: "Couché 170g", categories: ["sacolas"] },
  { id: "couche-210-sacola", label: "Couché 210g", categories: ["sacolas"] },
  { id: "couche-250-sacola", label: "Couché 250g", categories: ["sacolas"] },
  { id: "triplex-225-sacola", label: "Triplex 225g", categories: ["sacolas"] },
  { id: "triplex-250-sacola", label: "Triplex 250g", categories: ["sacolas"] },
  { id: "triplex-275-sacola", label: "Triplex 275g", categories: ["sacolas"] },
  { id: "triplex-310-sacola", label: "Triplex 310g", categories: ["sacolas"] },
  { id: "offset-120-sacola", label: "Offset 120g", categories: ["sacolas"] },
  { id: "offset-150-sacola", label: "Offset 150g", categories: ["sacolas"] },
  { id: "offset-180-sacola", label: "Offset 180g", categories: ["sacolas"] },
  { id: "offset-240-sacola", label: "Offset 240g", categories: ["sacolas"] },
  { id: "triplex-300-prata-sacola", label: "Triplex 300g Laminado Prata", categories: ["sacolas"] },
  { id: "triplex-300-ouro-sacola", label: "Triplex 300g Laminado Ouro", categories: ["sacolas"] },
  { id: "papel-especial-sacola", label: "Papel Especial", categories: ["sacolas"] },
  { id: "couche-120-outros", label: "Couché 120g", categories: ["outros"] },
  { id: "couche-150-outros", label: "Couché 150g", categories: ["outros"] },
  { id: "couche-170-outros", label: "Couché 170g", categories: ["outros"] },
  { id: "couche-210-outros", label: "Couché 210g", categories: ["outros"] },
  { id: "couche-250-outros", label: "Couché 250g", categories: ["outros"] },
  { id: "triplex-225-outros", label: "Triplex 225g", categories: ["outros"] },
  { id: "triplex-250-outros", label: "Triplex 250g", categories: ["outros"] },
  { id: "triplex-275-outros", label: "Triplex 275g", categories: ["outros"] },
  { id: "triplex-300-outros", label: "Triplex 300g", categories: ["outros"] },
  { id: "triplex-310-outros", label: "Triplex 310g", categories: ["outros"] },
  { id: "triplex-350-outros", label: "Triplex 350g", categories: ["outros"] },
  { id: "offset-120-outros", label: "Offset 120g", categories: ["outros"] },
  { id: "offset-150-outros", label: "Offset 150g", categories: ["outros"] },
  { id: "offset-180-outros", label: "Offset 180g", categories: ["outros"] },
  { id: "offset-240-outros", label: "Offset 240g", categories: ["outros"] },
  { id: "triplex-300-prata-outros", label: "Triplex 300g Laminado Prata", categories: ["outros"] },
  { id: "triplex-300-ouro-outros", label: "Triplex 300g Laminado Ouro", categories: ["outros"] },
  { id: "offset-150-filtro-outros", label: "Offset 150g + Papel Filtro", categories: ["outros"] },
  { id: "pp-outros", label: "PP (Polipropileno)", categories: ["outros"] },
  { id: "papel-especial-outros", label: "Papel Especial", categories: ["outros"] },
  { id: "triplex-300-prata-cartucho", label: "Triplex 300g Laminado Prata", categories: ["cartucho"] },
  { id: "triplex-300-ouro-cartucho", label: "Triplex 300g Laminado Ouro", categories: ["cartucho"] },
  // PET — disponível em todas as categorias
  {
    id: "pet-018",
    label: "PET 0,18",
    categories: ["caixa-rigida", "cartucho", "food-box", "sacolas", "outros"],
  },
  {
    id: "pet-025",
    label: "PET 0,25",
    categories: ["caixa-rigida", "cartucho", "food-box", "sacolas", "outros"],
  },
  {
    id: "pet-030",
    label: "PET 0,30",
    categories: ["caixa-rigida", "cartucho", "food-box", "sacolas", "outros"],
  },
  // Paraná 3.0 — disponível em todas as categorias
  {
    id: "parana-3-0mm",
    label: "Paraná 3.0",
    categories: ["caixa-rigida", "cartucho", "food-box", "sacolas", "outros"],
  },
  // Klafold 276g — todas as categorias exceto caixa rígida
  {
    id: "klafold-276",
    label: "Klafold 276g",
    categories: ["cartucho", "food-box", "sacolas", "outros"],
  },
];

export function materialsForCategory(cat: CategoryId): Material[] {
  return MATERIALS.filter((m) => m.categories.includes(cat));
}

export function isPapelEspecial(materialId: string): boolean {
  return materialId.startsWith("papel-especial");
}
export function isKraft(materialId: string): boolean {
  return materialId.startsWith("kraft");
}

export const LAMINATION_IDS: FinishingId[] = [
  "lam-bopp-fosco",
  "lam-bopp-brilho",
  "lam-soft-touch",
  "lam-pe-brilho",
  "lam-pe-interna",
];

export const ACOPLAMENTO_OPTIONS = ["1.2mm", "1.6mm", "2.0mm"] as const;
export type AcoplamentoOption = (typeof ACOPLAMENTO_OPTIONS)[number];

// =============================================================================
// ACABAMENTOS — Fluxograma Formapack
// =============================================================================

export type FinishingId =
  | "print-4x0"
  | "print-4x4"
  | "verniz-offset-brilho"
  | "verniz-offset-fosco"
  | "verniz-uv"
  | "verniz-soft-touch"
  | "verniz-uv-total"
  | "verniz-blister"
  | "forro-interno-impresso"
  | "lam-bopp-fosco"
  | "lam-bopp-brilho"
  | "lam-soft-touch"
  | "lam-pe-brilho"
  | "lam-pe-interna"
  | "lam-holografica"
  | "hot-dourado"
  | "hot-prata"
  | "hot-outros"
  | "gofragem"
  | "relevo"
  | "alto-relevo"
  | "baixo-relevo"
  | "ilhos"
  | "alca"
  | "gorgurao"
  | "cetim"
  | "cordao-outros"
  | "reforco-fundo"
  | "reforco-boca"
  | "janela-pet-018"
  | "janela-pet-025"
  | "janela-pet-030"
  | "berco-cartao"
  | "berco-parana"
  | "berco-eva"
  /** Acabamento dinâmico vindo da tabela 'acabamentos' (sem código legado): novo:<grupo>:<nome codificado>. */
  | `novo:${string}`;


export type FinishingGroup = "printing" | "varnish" | "lamination" | "hotstamping" | "structural";

export interface FinishingOption {
  id: FinishingId;
  label: string;
  group: FinishingGroup;
  exclusiveGroup?: string;
  categories?: CategoryId[];
}

export const FINISHINGS: FinishingOption[] = [
  {
    id: "print-4x0",
    label: "Impressão 4x0 (Externa)",
    group: "printing",
    exclusiveGroup: "print-sides",
  },
  {
    id: "print-4x4",
    label: "Impressão 4x4 (Frente e Verso)",
    group: "printing",
    exclusiveGroup: "print-sides",
  },

  {
    id: "verniz-offset-brilho",
    label: "Verniz Offset Brilho",
    group: "varnish",
    exclusiveGroup: "varnish-offset",
  },
  {
    id: "verniz-offset-fosco",
    label: "Verniz Offset Fosco",
    group: "varnish",
    exclusiveGroup: "varnish-offset",
  },
  { id: "verniz-uv", label: "Verniz U.V (Localizado)", group: "varnish" },
  { id: "verniz-soft-touch", label: "Verniz Soft Touch", group: "varnish" },
  { id: "verniz-uv-total", label: "Verniz UV Total", group: "varnish" },
  { id: "verniz-blister", label: "Verniz Blister", group: "varnish" },

  {
    id: "lam-bopp-fosco",
    label: "Laminação BOPP Fosco",
    group: "lamination",
    exclusiveGroup: "lamination-outer",
  },
  {
    id: "lam-bopp-brilho",
    label: "Laminação BOPP Brilho",
    group: "lamination",
    exclusiveGroup: "lamination-outer",
  },
  {
    id: "lam-soft-touch",
    label: "Laminação Soft Touch",
    group: "lamination",
    exclusiveGroup: "lamination-outer",
  },
  {
    id: "lam-pe-brilho",
    label: "Laminação P.E. Brilho",
    group: "lamination",
    exclusiveGroup: "lamination-outer",
    categories: ["food-box", "sacolas"],
  },
  {
    id: "lam-pe-interna",
    label: "Laminação P.E. Interna (Barreira)",
    group: "lamination",
    categories: ["food-box"],
  },
  {
    id: "lam-holografica",
    label: "Laminação Holográfica",
    group: "lamination",
    exclusiveGroup: "lamination-outer",
  },

  {
    id: "hot-dourado",
    label: "Hotstamping Dourado",
    group: "hotstamping",
    categories: ["caixa-rigida", "cartucho", "food-box", "sacolas", "outros"],
  },
  {
    id: "hot-prata",
    label: "Hotstamping Prata",
    group: "hotstamping",
    categories: ["caixa-rigida", "cartucho", "food-box", "sacolas", "outros"],
  },
  {
    id: "hot-outros",
    label: "Hotstamping Outras Cores",
    group: "hotstamping",
    categories: ["caixa-rigida", "cartucho", "food-box", "sacolas", "outros"],
  },


  {
    id: "alto-relevo",
    label: "Alto Relevo",
    group: "structural",
    categories: ["caixa-rigida", "cartucho", "sacolas", "outros"],
  },
  {
    id: "baixo-relevo",
    label: "Baixo Relevo",
    group: "structural",
    categories: ["caixa-rigida", "cartucho", "sacolas", "outros"],
  },
  {
    id: "gofragem",
    label: "Gofragem",
    group: "structural",
    categories: ["caixa-rigida", "cartucho", "sacolas", "outros"],
  },
  {
    id: "ilhos",
    label: "Ilhós",
    group: "structural",
    categories: ["caixa-rigida", "cartucho", "sacolas"],
  },
  {
    id: "alca",
    label: "Alça",
    group: "structural",
    categories: ["caixa-rigida", "cartucho", "sacolas"],
  },
  {
    id: "gorgurao",
    label: "Cordão Gorgurão",
    group: "structural",
    categories: ["caixa-rigida", "cartucho", "sacolas"],
  },
  {
    id: "cetim",
    label: "Cordão Cetim",
    group: "structural",
    categories: ["caixa-rigida", "cartucho", "sacolas"],
  },
  {
    id: "forro-interno-impresso",
    label: "Forro Interno Impresso",
    group: "structural",
    categories: ["caixa-rigida"],
  },
  { id: "reforco-fundo", label: "Reforço de Fundo", group: "structural", categories: ["sacolas"] },
  { id: "reforco-boca", label: "Reforço de Boca", group: "structural", categories: ["sacolas"] },
  { id: "cordao-outros", label: "Cordão (outros)", group: "structural", categories: ["caixa-rigida", "cartucho", "sacolas"] },
  {
    id: "janela-pet-018",
    label: "Janela PET 0,18 mm",
    group: "structural",
    categories: ["caixa-rigida", "cartucho", "food-box", "outros"],
  },
  {
    id: "janela-pet-025",
    label: "Janela PET 0,25 mm",
    group: "structural",
    categories: ["caixa-rigida", "cartucho", "food-box", "outros"],
  },
  {
    id: "janela-pet-030",
    label: "Janela PET 0,30 mm",
    group: "structural",
    categories: ["caixa-rigida", "cartucho", "food-box", "outros"],
  },
  { id: "berco-cartao", label: "Berço em Cartão", group: "structural", categories: ["caixa-rigida", "cartucho", "food-box", "sacolas", "outros"] },
  { id: "berco-parana", label: "Berço em Paraná", group: "structural", categories: ["caixa-rigida", "cartucho", "food-box", "sacolas", "outros"] },
  { id: "berco-eva", label: "Berço em EVA", group: "structural", categories: ["caixa-rigida", "cartucho", "food-box", "sacolas", "outros"] },
];

export function finishingsForCategory(cat: CategoryId): FinishingOption[] {
  return FINISHINGS.filter((f) => !f.categories || f.categories.includes(cat));
}

// =============================================================================
// REGRAS DE DEPENDÊNCIA
// =============================================================================
export const BOPP_IDS: FinishingId[] = ["lam-bopp-fosco", "lam-bopp-brilho", "lam-soft-touch"];
export const VARNISH_OFFSET_IDS: FinishingId[] = ["verniz-offset-brilho", "verniz-offset-fosco"];

export interface RuleNotice {
  field: "finishings";
  message: string;
  kind: "auto" | "blocked";
}

export function isFoodSealedModel(modelId: ModelId): boolean {
  return modelId === "food-click" || modelId === "food-selavel";
}

export function applyRules(
  cfg: Config,
  opts?: { allowedFinishingIds?: Iterable<string> },
): { config: Config; notices: RuleNotice[] } {
  const notices: RuleNotice[] = [];
  const model = MODELS.find((m) => m.id === cfg.modelId) ?? MODELS[0];

  // A permissão por categoria vem do cadastro dinâmico (acabamentos.aplicacoes). Quando a UI
  // informa o catálogo da linha, ele é a única fonte; sem catálogo, nada é removido por categoria.
  const allowed = opts?.allowedFinishingIds ? new Set(opts.allowedFinishingIds) : null;
  let next = allowed ? cfg.finishings.filter((id) => allowed.has(id)) : [...cfg.finishings];

  const seenGroups = new Set<string>();
  next = [...next]
    .reverse()
    .filter((id) => {
      const f = FINISHINGS.find((x) => x.id === id);
      if (!f?.exclusiveGroup) return true;
      if (seenGroups.has(f.exclusiveGroup)) return false;
      seenGroups.add(f.exclusiveGroup);
      return true;
    })
    .reverse();

  const foodSealed = isFoodSealedModel(model.id);
  const papelEspecial = isPapelEspecial(cfg.material);
  const kraft = isKraft(cfg.material);

  // Papel especial: bloqueia QUALQUER laminação
  if (papelEspecial) {
    const removed = next.filter((id) => LAMINATION_IDS.includes(id));
    if (removed.length) {
      notices.push({
        field: "finishings",
        kind: "blocked",
        message: "Papéis especiais não permitem laminação.",
      });
    }
    next = next.filter((id) => !LAMINATION_IDS.includes(id));
  }

  const isFood = model.category === "food-box";

  // Food + Kraft → trava EXCLUSIVAMENTE em Laminação PE Brilho (Interno e Externo)
  if (isFood && kraft) {
    const allowedForFoodKraft: FinishingId[] = ["lam-pe-interna", "lam-pe-brilho"];
    const removed = next.filter((id) => !allowedForFoodKraft.includes(id));
    if (removed.length) {
      notices.push({
        field: "finishings",
        kind: "blocked",
        message: "Food + Kraft: somente Laminação PE Brilho (Interno e Externo) é permitida.",
      });
    }
    next = allowedForFoodKraft.slice();
  } else if (foodSealed) {
    // Bloqueia BOPP (cola dos cantos), mas permite PE
    const blockedExternal: FinishingId[] = ["lam-bopp-fosco", "lam-bopp-brilho", "lam-soft-touch"];
    const removed = next.filter((id) => blockedExternal.includes(id));
    if (removed.length) {
      notices.push({
        field: "finishings",
        kind: "blocked",
        message: "BOPP bloqueado em Food Box selável (interfere na colagem dos cantos).",
      });
    }
    next = next.filter((id) => !blockedExternal.includes(id));

    if (!papelEspecial) {
      if (!next.includes("lam-pe-interna")) {
        next.push("lam-pe-interna");
        notices.push({
          field: "finishings",
          kind: "auto",
          message: "Laminação P.E. Interna ativada (barreira de gordura).",
        });
      }
      if (!next.some((id) => VARNISH_OFFSET_IDS.includes(id))) {
        next.push("verniz-offset-fosco");
        notices.push({
          field: "finishings",
          kind: "auto",
          message: "Verniz Offset Fosco ativado (necessário para selagem).",
        });
      }
    }
  } else {
    const versoSet = new Set(cfg.finishingsVerso ?? []);
    const boppIds = next.filter((id) => BOPP_IDS.includes(id));
    const varnishIds = next.filter((id) => VARNISH_OFFSET_IDS.includes(id));
    if (boppIds.length && varnishIds.length) {
      // Face-aware: só avisa se ambos estiverem na MESMA face (ex.: ambos na frente).
      const boppFrente = boppIds.some((id) => !versoSet.has(id));
      const boppVerso = boppIds.some((id) => versoSet.has(id));
      const varnishFrente = varnishIds.some((id) => !versoSet.has(id));
      const varnishVerso = varnishIds.some((id) => versoSet.has(id));
      const mesmaFace = (boppFrente && varnishFrente) || (boppVerso && varnishVerso);
      if (mesmaFace) {
        notices.push({
          field: "finishings",
          kind: "blocked",
          message:
            "Laminação e Verniz Offset não podem ser aplicados na mesma face. Marque um deles como 'Verso / Interno'.",
        });
      }
    }
  }


  // Caixa Rígida → Verniz Offset bloqueado por padrão
  if (model.category === "caixa-rigida") {
    const removed = next.filter((id) => VARNISH_OFFSET_IDS.includes(id));
    if (removed.length) {
      notices.push({
        field: "finishings",
        kind: "blocked",
        message: "Verniz Offset indisponível para Caixa Rígida.",
      });
    }
    next = next.filter((id) => !VARNISH_OFFSET_IDS.includes(id));
  }

  // Caixa Rígida → default de acoplamento 1.6mm
  let acoplamento = cfg.acoplamento;
  if (model.category === "caixa-rigida" && !acoplamento) acoplamento = "1.6mm";
  if (model.category !== "caixa-rigida") acoplamento = undefined;

  // Detalhe de papel especial só faz sentido quando o substrato é especial
  const papelEspecialDetalhe = papelEspecial ? cfg.papelEspecialDetalhe : undefined;

  // Limpa campos descritivos quando o acabamento correspondente não está selecionado
  const hotSelected = next.some(
    (id) => ["hot-dourado", "hot-prata", "hot-outros"].includes(id) || id.startsWith("novo:hotstamping:"),
  );
  const relevoSelected = next.some(
    (id) => ["relevo", "alto-relevo", "baixo-relevo"].includes(id) || id.startsWith("novo:relevos:"),
  );
  const cordaoOutrosSelected = next.includes("cordao-outros");
  const hotstampingCor = hotSelected ? cfg.hotstampingCor : undefined;
  const hotRelevoFormato = hotSelected || relevoSelected ? cfg.hotRelevoFormato : undefined;
  const cordaoOutrosDetalhe = cordaoOutrosSelected ? cfg.cordaoOutrosDetalhe : undefined;

  const nextSet = new Set(next);
  const finishingsVerso = (cfg.finishingsVerso ?? []).filter((id) => nextSet.has(id));

  return {
    config: {
      ...cfg,
      finishings: next,
      finishingsVerso: finishingsVerso.length ? finishingsVerso : undefined,
      acoplamento,
      papelEspecialDetalhe,
      hotstampingCor,
      hotRelevoFormato,
      cordaoOutrosDetalhe,
    },

    notices,
  };
}



export function getDisabledFinishings(cfg: Config): Record<FinishingId, string | undefined> {
  const out = {} as Record<FinishingId, string | undefined>;
  const model = MODELS.find((m) => m.id === cfg.modelId) ?? MODELS[0];
  const foodSealed = isFoodSealedModel(model.id);
  const isFood = model.category === "food-box";
  const papelEspecial = isPapelEspecial(cfg.material);
  const kraft = isKraft(cfg.material);



  if (papelEspecial) {
    LAMINATION_IDS.forEach((id) => {
      out[id] = "Papéis especiais não permitem laminação";
    });
  }

  // Caixa Rígida: Verniz Offset desabilitado por padrão
  if (model.category === "caixa-rigida") {
    VARNISH_OFFSET_IDS.forEach((id) => {
      out[id] = "Verniz Offset indisponível para Caixa Rígida";
    });
  }

  // Food + Kraft: bloqueia tudo, exceto PE Brilho e PE Interna
  if (isFood && kraft) {
    FINISHINGS.forEach((f) => {
      if (f.id !== "lam-pe-brilho" && f.id !== "lam-pe-interna") {
        out[f.id] = "Food + Kraft: somente Laminação PE Brilho permitida";
      }
    });
    return out;
  }

  // Food + Kraft (mesmo sem ser sealed) — Verniz Offset bloqueado
  if (isFood && kraft) {
    VARNISH_OFFSET_IDS.forEach((id) => {
      out[id] = "Indisponível para Food Box em papel Kraft";
    });
  }

  if (foodSealed) {
    BOPP_IDS.forEach((id) => {
      out[id] = "Bloqueado para Food Box Click/Selável";
    });
    if (!papelEspecial && !kraft) {
      out["lam-pe-brilho"] = "Use P.E. Interna (selagem)";
    }
  } else {
    // BOPP + Verniz Offset: sem bloqueio rígido — a validação de face é feita em applyRules
    // (aviso apenas se ambos estiverem na mesma face).
  }
  return out;
}


export function getLockedFinishings(cfg: Config): Set<FinishingId> {
  const locked = new Set<FinishingId>();
  const model = MODELS.find((m) => m.id === cfg.modelId) ?? MODELS[0];

  // Food + Kraft → trava PE Brilho (Interna + Externa)
  if (model.category === "food-box" && isKraft(cfg.material)) {
    locked.add("lam-pe-interna");
    locked.add("lam-pe-brilho");
    return locked;
  }

  if (isFoodSealedModel(cfg.modelId)) {
    locked.add("lam-pe-interna");
    cfg.finishings.forEach((id) => {
      if (VARNISH_OFFSET_IDS.includes(id)) locked.add(id);
    });
  }
  return locked;
}


// =============================================================================
// CONFIG (especificação técnica de UMA embalagem)
// =============================================================================
export type AttachmentClassification =
  | "Arte / Referência Visual"
  | "Faca Técnica / Desenho Estrutural";

export interface Attachment {
  id: string;
  name: string;
  size: number;
  mime: string;
  url: string;
  path: string;
  classification: AttachmentClassification;
  uploadedAt: string;
}

export interface Config {
  modelId: ModelId;
  nomeProduto: string;
  length: number;
  width: number;
  height: number;
  material: string;
  gramatura: string;
  cores: string;
  /** Texto livre (pode ser "500" ou "1.000 / 2.000 / 3.000"). */
  quantity: string;
  /** Quantidade efetivamente confirmada no pedido; não deriva das tiragens da SOD. */
  quantidadeConfirmada?: number;
  finishings: FinishingId[];
  /** Acabamentos cuja aplicação é no verso/interno (ex.: verniz no verso enquanto laminação vai na frente). */
  finishingsVerso?: FinishingId[];
  observations: string;
  attachments: Attachment[];
  acoplamento?: AcoplamentoOption;
  aproveitamento?: string;
  designerResponsavel?: string;
  papelEspecialDetalhe?: string;
  hotstampingCor?: string;
  hotRelevoFormato?: string;
  cordaoOutrosDetalhe?: string;
  /** Campos comerciais do pedido confirmado. */
  codigoItem?: string;
  valorUnitario?: number;
  ipiPercent?: number;
  /** Sinaliza que o cliente precisa de um mockup em branco antes da produção. */
  necessitaMockup?: boolean;
}


export const HOT_IDS: FinishingId[] = ["hot-dourado", "hot-prata", "hot-outros"];
export function hasHotstamping(cfg: Config): boolean {
  return cfg.finishings.some((id) => HOT_IDS.includes(id) || id.startsWith("novo:hotstamping:"));
}
export function hasRelevo(cfg: Config): boolean {
  return cfg.finishings.some(
    (id) => ["relevo", "alto-relevo", "baixo-relevo"].includes(id) || id.startsWith("novo:relevos:"),
  );
}

/** Rótulo de exibição de um acabamento, incluindo os dinâmicos ("novo:<grupo>:<nome>"). */
export function finishingLabel(id: string): string {
  const legacy = FINISHINGS.find((f) => f.id === id)?.label;
  if (legacy) return legacy;
  if (id.startsWith("novo:")) {
    const nome = id.split(":").slice(2).join(":");
    try {
      return decodeURIComponent(nome) || id;
    } catch {
      return nome || id;
    }
  }
  return id;
}
export function hasCordaoOutros(cfg: Config): boolean {
  return cfg.finishings.includes("cordao-outros");
}

