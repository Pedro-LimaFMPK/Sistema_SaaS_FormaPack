/**
 * Catálogo de substratos do antigo orçamento do S1. Fica só para mostrar o nome do
 * substrato em S.O.D. antigas que guardam o id (ex.: "triplex-300"). Saiu de
 * orcamento-calc.ts, retirado em 22/12/2026 para entrar o novo sistema de orçamentos.
 */
export interface SubstrateSpec {
  id: string;
  label: string;
  /** Ausente nas variações de fornecedor: vem da ficha técnica, nunca de um padrão da marca. */
  gramatura?: number; // g/m²
  valorKg: number; // Valor por kg ou por folha, conforme unidadeCobranca
  folhaLarguraMm?: number; // refile de compra (fração)
  folhaAlturaMm?: number;
  unidadeCobranca?: "kg" | "folha";
  prazoEntregaDias?: number;
  group: "Triplex" | "Duplex" | "Couché" | "Kraft" | "Paraná" | "Especial" | "PP" | "PET" | "EVA";
}

export const BUDGET_SUBSTRATES: SubstrateSpec[] = [
  // Triplex — 1/4 folha 565×385mm
  { id: "triplex-220", label: "Triplex 220g", gramatura: 220, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-225", label: "Triplex 225g", gramatura: 225, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-250", label: "Triplex 250g", gramatura: 250, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-275", label: "Triplex 275g", gramatura: 275, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-300", label: "Triplex 300g", gramatura: 300, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-310", label: "Triplex 310g", gramatura: 310, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-325", label: "Triplex 325g", gramatura: 325, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-350", label: "Triplex 350g", gramatura: 350, valorKg: 9.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  // Variações de fornecedor/preço: gramatura e formato vêm da SOD/F8 de cada componente.
  { id: "triplex-ningbo", label: "Triplex Ningbo", valorKg: 8.78, prazoEntregaDias: 3, group: "Triplex" },
  { id: "triplex-vitabianco", label: "Triplex Vitabianco", valorKg: 11, prazoEntregaDias: 3, group: "Triplex" },
  { id: "triplex-supera-white", label: "Triplex Supera White", valorKg: 11.14, prazoEntregaDias: 3, group: "Triplex" },
  // Duplex — 1/4 folha 565×385mm
  { id: "duplex-205", label: "Duplex 205g", gramatura: 205, valorKg: 8.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Duplex" },
  { id: "duplex-250", label: "Duplex 250g", gramatura: 250, valorKg: 8.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Duplex" },
  { id: "duplex-276", label: "Duplex 276g", gramatura: 276, valorKg: 8.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Duplex" },
  // Couché — 1/4 folha 560×380mm
  { id: "couche-120", label: "Couché 120g", gramatura: 120, valorKg: 11, folhaLarguraMm: 560, folhaAlturaMm: 380, group: "Couché" },
  { id: "couche-150", label: "Couché 150g", gramatura: 150, valorKg: 11, folhaLarguraMm: 560, folhaAlturaMm: 380, group: "Couché" },
  { id: "couche-170", label: "Couché 170g", gramatura: 170, valorKg: 11, folhaLarguraMm: 560, folhaAlturaMm: 380, group: "Couché" },
  { id: "couche-210", label: "Couché 210g", gramatura: 210, valorKg: 11, folhaLarguraMm: 560, folhaAlturaMm: 380, group: "Couché" },
  { id: "couche-250", label: "Couché 250g", gramatura: 250, valorKg: 8.2, folhaLarguraMm: 560, folhaAlturaMm: 380, group: "Couché" },
  { id: "couche-nevia-suzano-fosco", label: "Couchê Nevia / Suzano Fosco", valorKg: 9.2, prazoEntregaDias: 4, group: "Couché" },
  // Offset — 1/4 folha 565×385mm (família triplex p/ cálculo)
  { id: "offset-120", label: "Offset 120g", gramatura: 120, valorKg: 6.8, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "offset-150", label: "Offset 150g", gramatura: 150, valorKg: 7.0, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "offset-180", label: "Offset 180g", gramatura: 180, valorKg: 7.2, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "offset-240", label: "Offset 240g", gramatura: 240, valorKg: 7.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "offset-chambril", label: "Offset Chambril", valorKg: 10.14, prazoEntregaDias: 4, group: "Triplex" },
  // Offset + Papel Filtro (tags de cheirinho — composto 450g/m²)
  { id: "offset-150-filtro", label: "Offset 150g + Papel Filtro", gramatura: 450, valorKg: 14.0, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  // Triplex laminados metalizados (premium)
  { id: "triplex-300-prata", label: "Triplex 300g Laminado Prata", gramatura: 300, valorKg: 18.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  { id: "triplex-300-ouro", label: "Triplex 300g Laminado Ouro", gramatura: 300, valorKg: 18.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Triplex" },
  // Kraft
  { id: "kraft-276", label: "Kraft 276g", gramatura: 276, valorKg: 7.5, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Kraft" },
  { id: "kraft-klaliner", label: "Kraft Klaliner", valorKg: 8.5, group: "Kraft" },
  { id: "kraft-eukaliner", label: "Kraft Eukaliner", valorKg: 8.15, group: "Kraft" },
  // Paraná — espessura nominal mapeada para gramatura equivalente (R$ 5,20/kg)
  { id: "parana-0-8mm", label: "Paraná 0.8mm", gramatura: 560, valorKg: 5.2, folhaLarguraMm: 800, folhaAlturaMm: 500, group: "Paraná" },
  { id: "parana-1-2mm", label: "Paraná 1.2mm", gramatura: 840, valorKg: 5.2, folhaLarguraMm: 800, folhaAlturaMm: 500, group: "Paraná" },
  { id: "parana-1-6mm", label: "Paraná 1.6mm", gramatura: 1120, valorKg: 4.74, folhaLarguraMm: 800, folhaAlturaMm: 1000, unidadeCobranca: "folha", prazoEntregaDias: 15, group: "Paraná" },
  { id: "parana-1-6mm-face-branca", label: "Paraná 1.6mm Face Branca", gramatura: 1120, valorKg: 5.23, folhaLarguraMm: 800, folhaAlturaMm: 1000, unidadeCobranca: "folha", prazoEntregaDias: 15, group: "Paraná" },
  { id: "parana-1-9mm", label: "Paraná 1.9mm", gramatura: 1330, valorKg: 5.2, folhaLarguraMm: 800, folhaAlturaMm: 500, group: "Paraná" },
  { id: "parana-2-0mm", label: "Paraná 2.0mm", gramatura: 1400, valorKg: 5.2, folhaLarguraMm: 800, folhaAlturaMm: 500, group: "Paraná" },
  { id: "parana-3-0mm", label: "Paraná 3.0", gramatura: 2100, valorKg: 5.2, folhaLarguraMm: 800, folhaAlturaMm: 500, group: "Paraná" },
  // O id legado é preservado; a gramatura deixou de ser fixada pela marca Klafold.
  { id: "klafold-276", label: "Klafold", valorKg: 8.65, group: "Triplex" },
  { id: "microondulado", label: "Microondulado", gramatura: 480, valorKg: 6.4, folhaLarguraMm: 800, folhaAlturaMm: 500, group: "Especial" },
  // Papel especial
  { id: "papel-especial-300", label: "Papel Especial 300g", gramatura: 300, valorKg: 18, folhaLarguraMm: 565, folhaAlturaMm: 385, group: "Especial" },
  // EVA — espuma (densidade aprox. 0,1 g/cm³); preço estimado
  { id: "eva-10mm", label: "EVA 10mm", gramatura: 1000, valorKg: 30, folhaLarguraMm: 1000, folhaAlturaMm: 1000, group: "EVA" },
  { id: "eva-15mm", label: "EVA 15mm", gramatura: 1500, valorKg: 30, folhaLarguraMm: 1000, folhaAlturaMm: 1000, group: "EVA" },
  // PP (Polipropileno) — substrato plástico para tags/cartelas/embalagens especiais
  { id: "pp-polipropileno", label: "PP (Polipropileno)", gramatura: 400, valorKg: 22, folhaLarguraMm: 700, folhaAlturaMm: 500, group: "PP" },
  // PET — filmes rígidos (densidade 1,4 g/cm³)
  { id: "pet-018", label: "PET 0,18", gramatura: 252, valorKg: 24, folhaLarguraMm: 700, folhaAlturaMm: 500, group: "PET" },
  { id: "pet-025", label: "PET 0,25", gramatura: 350, valorKg: 24, folhaLarguraMm: 700, folhaAlturaMm: 500, group: "PET" },
  { id: "pet-030", label: "PET 0,30", gramatura: 420, valorKg: 24, folhaLarguraMm: 700, folhaAlturaMm: 500, group: "PET" },
];
