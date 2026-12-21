import type { CSSProperties } from "react";
import {
  Boxes,
  Database,
  Factory,
  Handshake,
  Landmark,
  Settings,
  ShoppingCart,
  Truck,
  type LucideIcon,
} from "lucide-react";

/**
 * Mapa de módulos e seções (docs/06-mapa-modulos.md). Fonte única da navegação:
 * HUB, barra lateral e frames leem daqui. Os slugs dos módulos são os da tabela
 * `public.modulos` (migração de acesso).
 */

export type Origem = "S1" | "S2" | "S1+S2" | "novo" | "planilha";

export type Secao = {
  slug: string;
  nome: string;
  descricao: string;
  origem: Origem;
  grupo?: string;
};

export type ModuloSlug =
  | "comercial"
  | "compras"
  | "producao"
  | "estoque"
  | "expedicao"
  | "financeiro"
  | "cadastros"
  | "configuracoes";

export type Modulo = {
  slug: ModuloSlug;
  nome: string;
  descricao: string;
  icone: LucideIcon;
  /**
   * Cor provisória do módulo, na paleta azul-marinho, verde, branco e laranja
   * (decisão do Pedro em 17/12/2026, até a Daniela definir tokens próprios).
   * Só tokens existentes.
   */
  cor: string;
  secoes: Secao[];
};

export const MODULOS: Modulo[] = [
  {
    slug: "comercial",
    nome: "Comercial",
    descricao: "Contas, S.O.D., orçamentos e pedidos",
    icone: Handshake,
    cor: "bg-primary text-primary-foreground",
    secoes: [
      {
        slug: "contas",
        nome: "Gerenciamento de contas",
        descricao: "Carteira de clientes por vendedor e representante.",
        origem: "S1",
      },
      {
        slug: "clientes",
        nome: "Clientes",
        descricao: "Cadastro de clientes usado em S.O.D., orçamentos e pedidos.",
        origem: "S1",
      },
      {
        slug: "sod",
        nome: "S.O.D.",
        descricao: "Abertura da Solicitação de Desenvolvimento, enviada à Pré-Impressão.",
        origem: "S1",
      },
      {
        slug: "sod-nova",
        nome: "Nova S.O.D.",
        descricao: "Dados do cliente e as embalagens a desenvolver; envia ao Monday.",
        origem: "S1",
      },
      {
        slug: "repeticao",
        nome: "Item de repetição",
        descricao: "Pedido de embalagem recorrente, sem passar pela engenharia.",
        origem: "S1",
      },
      {
        slug: "orcamentos",
        nome: "Orçamentos",
        descricao: "Motor de cálculo, markup divisor e ficha de orçamento.",
        origem: "S1",
      },
      {
        slug: "pedidos",
        nome: "Pedidos",
        descricao: "Gestão de pedidos com Guia O.P. por item.",
        origem: "S1",
      },
      {
        slug: "metricas",
        nome: "Métricas comerciais",
        descricao: "Indicadores de orçamentos, conversão e vendas.",
        origem: "S1",
      },
      {
        slug: "previsao-entrega",
        nome: "Previsões de entrega",
        descricao: "Solicitações de entrega criadas pelo Comercial antes do faturamento.",
        origem: "S2",
      },
    ],
  },
  {
    slug: "compras",
    nome: "Compras",
    descricao: "Fornecedores, insumos, cotações e empenho",
    icone: ShoppingCart,
    cor: "bg-destaque text-destaque-foreground",
    secoes: [
      {
        slug: "fornecedores",
        nome: "Fornecedores",
        descricao: "Cadastro de fornecedores (planilha CADASTRO_FORNECEDORES).",
        origem: "planilha",
      },
      {
        slug: "insumos",
        nome: "Insumos",
        descricao: "Insumos por fornecedor, com prazo e condição de pagamento.",
        origem: "planilha",
      },
      {
        slug: "cotacoes",
        nome: "Cotações e avaliação",
        descricao: "Cotações e avaliação de fornecedores (confirmar reaproveitamento do S2).",
        origem: "S2",
      },
      {
        slug: "facilities",
        nome: "Facilities",
        descricao: "Compras e serviços de manutenção da empresa.",
        origem: "novo",
      },
      {
        slug: "substratos",
        nome: "Compras e empenho de substratos",
        descricao: "Compra de substratos e reserva para as O.S.",
        origem: "novo",
      },
    ],
  },
  {
    slug: "producao",
    nome: "Produção",
    descricao: "Pré-Impressão, PCP e setores produtivos",
    icone: Factory,
    cor: "bg-foreground text-background",
    secoes: [
      {
        slug: "pre-impressao",
        nome: "Pré-Impressão / Desenvolvimento",
        descricao:
          "Recebe as S.O.D.: prototipagem, ficha F8, catálogo de facas e aprovação de arte.",
        origem: "S1",
        grupo: "Planejamento e apoio",
      },
      {
        slug: "pcp",
        nome: "PCP",
        descricao: "Ordens, HUB O.S., programação (Gantt), métricas e painel de TV.",
        origem: "S1",
        grupo: "Planejamento e apoio",
      },
      {
        slug: "catalogo-facas",
        nome: "Catálogo de Facas",
        descricao: "Busca de facas por medidas, conjuntos e o assistente FormaFinder.",
        origem: "S1",
        grupo: "Planejamento e apoio",
      },
      {
        slug: "f8-producao",
        nome: "F8 Produção",
        descricao: "Fichas F8 liberadas para o chão de fábrica.",
        origem: "S1",
        grupo: "Planejamento e apoio",
      },
      {
        slug: "hub-os",
        nome: "HUB O.S.",
        descricao: "Central de ordens de serviço do PCP.",
        origem: "S1",
        grupo: "Planejamento e apoio",
      },
      {
        slug: "tv-pcp",
        nome: "TV do PCP",
        descricao: "Painel de entregas para a TV do chão de fábrica.",
        origem: "S1",
        grupo: "Planejamento e apoio",
      },
      {
        slug: "almoxarifado",
        nome: "Almoxarifado",
        descricao: "Retirada de material para a O.S. no chão de fábrica.",
        origem: "novo",
        grupo: "Planejamento e apoio",
      },
      {
        slug: "qualidade",
        nome: "Qualidade",
        descricao: "Inspeções e registros de qualidade.",
        origem: "novo",
        grupo: "Planejamento e apoio",
      },
      {
        slug: "corte-refile",
        nome: "Corte / Refile",
        descricao: "Apontamento das guilhotinas.",
        origem: "novo",
        grupo: "Setores produtivos",
      },
      {
        slug: "impressao-offset",
        nome: "Impressão Offset",
        descricao: "Apontamento das impressoras offset.",
        origem: "novo",
        grupo: "Setores produtivos",
      },
      {
        slug: "impressao-silk",
        nome: "Impressão Silk",
        descricao: "Serigrafia, incluindo a máquina de verniz (D-010).",
        origem: "novo",
        grupo: "Setores produtivos",
      },
      {
        slug: "laminacao",
        nome: "Laminação",
        descricao: "Aplicação de filme sobre o impresso.",
        origem: "novo",
        grupo: "Setores produtivos",
      },
      {
        slug: "corte-vinco",
        nome: "Corte e Vinco",
        descricao: "Corte da embalagem com faca.",
        origem: "novo",
        grupo: "Setores produtivos",
      },
      {
        slug: "hotstamping",
        nome: "Hotstamping",
        descricao: "Película metalizada por calor e pressão.",
        origem: "novo",
        grupo: "Setores produtivos",
      },
      {
        slug: "fresa",
        nome: "Fresa",
        descricao: "Fresagem de cartão Paraná (D-010).",
        origem: "novo",
        grupo: "Setores produtivos",
      },
      {
        slug: "colagem-automatica",
        nome: "Colagem Automática",
        descricao: "Coladeiras.",
        origem: "novo",
        grupo: "Setores produtivos",
      },
      {
        slug: "montagem-caixa-rigida",
        nome: "Montagem de Caixa Rígida",
        descricao: "Capa dura, pistão e acoplamento base + capa (D-010).",
        origem: "novo",
        grupo: "Setores produtivos",
      },
      {
        slug: "acabamento",
        nome: "Acabamento",
        descricao: "Etapas finais de acabamento gráfico.",
        origem: "novo",
        grupo: "Setores produtivos",
      },
    ],
  },
  {
    slug: "estoque",
    nome: "Estoque",
    descricao: "Entradas, retiradas e itens",
    icone: Boxes,
    cor: "bg-secondary text-secondary-foreground",
    secoes: [
      {
        slug: "controle",
        nome: "Controle de estoque",
        descricao: "Entrada e retirada de materiais.",
        origem: "S1",
      },
      {
        slug: "itens",
        nome: "Itens ativos e inativos",
        descricao: "Produtos e histórico de movimentação.",
        origem: "S2",
      },
    ],
  },
  {
    slug: "expedicao",
    nome: "Expedição",
    descricao: "Entregas, rotas, motoristas e veículos",
    icone: Truck,
    cor: "bg-accent text-accent-foreground",
    secoes: [
      {
        slug: "entregas",
        nome: "Solicitações e entregas",
        descricao: "Solicitações e controle de entregas.",
        origem: "S2",
      },
      {
        slug: "rotas",
        nome: "Rotas, motoristas e veículos",
        descricao: "Planejamento de rotas e frota.",
        origem: "S2",
      },
      {
        slug: "motorista",
        nome: "Motorista",
        descricao: "Entregas em rota e foto do canhoto assinado (celular).",
        origem: "S2",
      },
      {
        slug: "assinados",
        nome: "Notas e romaneios assinados",
        descricao: "Arquivo dos comprovantes de entrega.",
        origem: "S2",
      },
    ],
  },
  {
    slug: "financeiro",
    nome: "Financeiro/Administrativo",
    descricao: "Faturamento, documentos, pagamentos e RH",
    icone: Landmark,
    cor: "border border-foreground bg-card text-foreground",
    secoes: [
      {
        slug: "faturamento",
        nome: "Faturamento",
        descricao: "Notas recebidas da integração, bancos e remessa.",
        origem: "S2",
      },
      {
        slug: "etiquetas-romaneios",
        nome: "Etiquetas e romaneios",
        descricao: "Geração e consulta de etiquetas e romaneios (local final em aberto).",
        origem: "S2",
      },
      {
        slug: "documentos",
        nome: "Documentos e vencimentos",
        descricao: "Documentos, controle fiscal e vencimentos.",
        origem: "S2",
      },
      {
        slug: "vencimentos",
        nome: "Planner de vencimentos",
        descricao: "Calendário dos vencimentos de documentos e subelementos, com alertas.",
        origem: "S2",
      },
      {
        slug: "nfe",
        nome: "Emissão de NF-e",
        descricao: "Exige emissor integrado e certificado digital.",
        origem: "novo",
      },
      {
        slug: "pagamentos",
        nome: "Pagamentos",
        descricao: "Contas a pagar.",
        origem: "novo",
      },
      {
        slug: "dho-rh",
        nome: "DHO/RH",
        descricao: "Registro de funcionários. Dados pessoais: acesso restrito e auditado (LGPD).",
        origem: "novo",
      },
    ],
  },
  {
    slug: "cadastros",
    nome: "Cadastros",
    descricao: "Cadastros mestres compartilhados",
    icone: Database,
    cor: "bg-muted text-foreground",
    secoes: [
      {
        slug: "clientes",
        nome: "Clientes",
        descricao: "262 clientes do S1, tratados.",
        origem: "S1",
      },
      {
        slug: "fornecedores",
        nome: "Fornecedores",
        descricao: "Fornecedores da planilha CADASTRO_FORNECEDORES.",
        origem: "planilha",
      },
      {
        slug: "insumos",
        nome: "Insumos",
        descricao: "Insumos por fornecedor.",
        origem: "planilha",
      },
      {
        slug: "substratos",
        nome: "Substratos",
        descricao: "Papéis, cartões e demais materiais base.",
        origem: "S1",
      },
      {
        slug: "acabamentos",
        nome: "Acabamentos",
        descricao: "Processos e insumos de acabamento.",
        origem: "S1",
      },
      {
        slug: "equipamentos",
        nome: "Equipamentos",
        descricao: "Máquinas por setor produtivo.",
        origem: "S1",
      },
      {
        slug: "setores-produtivos",
        nome: "Setores produtivos",
        descricao: "Os 14 setores de Produção.",
        origem: "novo",
      },
      {
        slug: "importar-clientes",
        nome: "Importar clientes",
        descricao: "Carga em lote de clientes por planilha .csv ou .xlsx (Metrics).",
        origem: "S1",
      },
      {
        slug: "categorias",
        nome: "Categorias de produto",
        descricao: "Caixa Rígida, Cartucho, Sacola, Food Box…",
        origem: "novo",
      },
      {
        slug: "manutencao-anexos",
        nome: "Manutenção de anexos",
        descricao: "Verifica os anexos das S.O.D. e F8 e reconecta os arquivos perdidos.",
        origem: "S1",
      },
    ],
  },
  {
    slug: "configuracoes",
    nome: "Configurações",
    descricao: "Usuários, setores, acessos e auditoria",
    icone: Settings,
    cor: "bg-muted text-foreground",
    secoes: [
      {
        slug: "usuarios",
        nome: "Usuários",
        descricao: "Usuários, papéis e módulos liberados.",
        origem: "S2",
      },
      {
        slug: "setores",
        nome: "Setores e acessos",
        descricao: "Setores da empresa e os módulos padrão de cada um.",
        origem: "S2",
      },
      {
        slug: "auditoria",
        nome: "Auditoria",
        descricao: "Registro das ações no sistema.",
        origem: "S2",
      },
    ],
  },
];

export const ROTULO_ORIGEM: Record<Origem, string> = {
  S1: "Aproveitar do S1 (formapackorc)",
  S2: "Aproveitar do S2 (controledevigencias)",
  "S1+S2": "Aproveitar do S1 e do S2",
  novo: "Construir do zero",
  planilha: "Dados da planilha de fornecedores",
};

export function acharModulo(slug: string): Modulo | undefined {
  return MODULOS.find((m) => m.slug === slug);
}

export function acharSecao(modulo: Modulo, slug: string): Secao | undefined {
  return modulo.secoes.find((s) => s.slug === slug);
}

/** Seções agrupadas na ordem em que aparecem (Produção tem dois grupos). */
export function gruposDe(modulo: Modulo): { grupo: string | null; secoes: Secao[] }[] {
  const grupos: { grupo: string | null; secoes: Secao[] }[] = [];
  for (const s of modulo.secoes) {
    const g = s.grupo ?? null;
    const atual = grupos.at(-1);
    if (atual && atual.grupo === g) atual.secoes.push(s);
    else grupos.push({ grupo: g, secoes: [s] });
  }
  return grupos;
}

/**
 * Nome da View Transition que liga o ícone do módulo no HUB ao ícone do
 * cabeçalho da tela: na troca, o ícone "voa" de um lugar para o outro.
 */
export const vtModulo = (slug: string) =>
  ({ viewTransitionName: `modulo-${slug}` }) as CSSProperties;
