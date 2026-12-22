import type { PackagingRequest } from "@/lib/s1/requests";

/**
 * S.O.D. fictícia, usada só no modo prévia (npm run dev sem banco) para mostrar a
 * tela de orçamento. Em produção este caminho não é usado.
 */
export const SOD_EXEMPLO = {
  id: "exemplo",
  createdAt: "2026-12-22T12:00:00Z",
  updatedAt: "2026-12-22T12:00:00Z",
  status: "Em orçamento",
  client: {
    name: "Cliente de exemplo Ltda.",
    nomeFantasia: "Cliente de exemplo",
    cnpj: "00.000.000/0001-00",
    address: "",
    representante: "Formapack",
    condicaoPagamento: "30 dias",
    faturamento: "",
    estadoFaturamento: "SP",
    comissao: "",
  },
  items: [
    {
      itemId: "item-1",
      modelId: "cartucho-fundo-automatico",
      nomeProduto: "Cartucho de exemplo",
      length: 120,
      width: 80,
      height: 200,
      material: "triplex",
      gramatura: "300",
      cores: "4x0",
      quantity: "10.000 / 20.000",
      finishings: ["print-4x0", "lam-bopp-fosco"],
      observations: "",
      attachments: [],
      engineering: {
        concluida: true,
        components: [
          {
            id: "comp-1",
            nome: "Cartucho",
            aproveitamento: "4 em 1/2 de 660x960mm",
            substrateId: "1b8028b7-1892-45ab-afe7-f7e95c61537e",
            substratoNome: "Triplex 300g",
            codigoFaca: "F-0000",
            faca_existente: false,
          },
        ],
      },
    },
  ],
} as unknown as PackagingRequest;
