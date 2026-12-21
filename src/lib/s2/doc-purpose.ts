/** Explicações padrão sobre a finalidade e obrigatoriedade legal dos documentos. */
const KNOWN_PURPOSES: { match: RegExp; purpose: string }[] = [
  {
    match: /avcb|auto de vistoria|bombeir/i,
    purpose:
      "Auto de Vistoria do Corpo de Bombeiros: atesta que a edificação atende às exigências de prevenção e combate a incêndio. É obrigatório por lei estadual; sem ele a empresa pode ser interditada, multada e ter o seguro negado em caso de sinistro. Renovação periódica com nova vistoria.",
  },
  {
    match: /clcb/i,
    purpose:
      "Certificado de Licença do Corpo de Bombeiros, exigido para edificações de menor risco. Comprova a regularidade das medidas de segurança contra incêndio e evita interdição e multas.",
  },
  {
    match: /rapp/i,
    purpose:
      "Relatório Anual de Atividades Potencialmente Poluidoras (IBAMA). Declaração anual obrigatória para empresas inscritas no Cadastro Técnico Federal; a ausência de entrega gera multa e impede a emissão do Certificado de Regularidade Ambiental.",
  },
  {
    match: /dedetiza|control[ea] de prag|desinsetiza|desratiza/i,
    purpose:
      "Certificado de Controle de Pragas (dedetização/desratização). Exigido pela Vigilância Sanitária para ambientes de produção, armazenagem e manipulação. Comprova o controle sanitário e é verificado em auditorias e fiscalizações.",
  },
  {
    match: /limpeza de caixa|caixa d'?[áa]gua|potabilidade/i,
    purpose:
      "Comprovante de limpeza da caixa d'água e/ou laudo de potabilidade. Obrigatório pela Vigilância Sanitária (geralmente semestral) para garantir a qualidade da água consumida pelos colaboradores.",
  },
  {
    match: /alvar[áa]/i,
    purpose:
      "Alvará de Funcionamento emitido pela prefeitura. Autoriza legalmente a operação da empresa no endereço; a falta ou vencimento pode gerar multas e fechamento administrativo.",
  },
  {
    match: /licen[çc]a ambiental|LO|LP|LI\b/i,
    purpose:
      "Licença Ambiental emitida pelo órgão estadual. Autoriza a operação de atividades potencialmente poluidoras dentro das condicionantes ambientais; operar sem licença válida é infração ambiental.",
  },
  {
    match: /pgr|ppra/i,
    purpose:
      "Programa de Gerenciamento de Riscos (NR-01). Documento obrigatório de segurança do trabalho que identifica riscos ocupacionais e define o plano de ação. Fiscalizado pelo Ministério do Trabalho.",
  },
  {
    match: /pcmso|aso/i,
    purpose:
      "Programa de Controle Médico de Saúde Ocupacional (NR-07). Obrigatório para todas as empresas com empregados; comprova o acompanhamento médico ocupacional dos colaboradores.",
  },
  {
    match: /spda|p[áa]ra-?raio|aterramento/i,
    purpose:
      "Laudo de SPDA (proteção contra descargas atmosféricas). Exigido em vistorias do Corpo de Bombeiros e do seguro predial; deve ser renovado periodicamente por profissional habilitado.",
  },
  {
    match: /extintor|hidrante|mangueira/i,
    purpose:
      "Certificado de recarga/inspeção de extintores e hidrantes. Item obrigatório do sistema de combate a incêndio, verificado nas vistorias do Corpo de Bombeiros.",
  },
  {
    match: /sanit[áa]ri|vigil[âa]ncia/i,
    purpose:
      "Licença Sanitária emitida pela Vigilância Sanitária. Autoriza atividades sujeitas a controle sanitário e é exigida em fiscalizações e por clientes em auditorias.",
  },
];

export function defaultPurpose(name: string, category?: string): string {
  const found = KNOWN_PURPOSES.find((p) => p.match.test(name));
  if (found) return found.purpose;
  return `Documento da categoria ${category ?? "corporativa"} necessário para manter a regularidade legal da empresa. Mantenha a renovação em dia para evitar multas, interdições e não conformidades em auditorias.`;
}

export function docPurpose(doc: { name: string; category: string; purpose?: string | null }) {
  return doc.purpose?.trim() ? doc.purpose : defaultPurpose(doc.name, doc.category);
}
