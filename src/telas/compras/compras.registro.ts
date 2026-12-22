import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/**
 * Compras (D-031): solicitações de compra. Substratos abre solicitação de insumo para a
 * produção; Facilities, de manutenção. Fornecedores e insumos ficam em Cadastros (D-030).
 */
const nova = () => import("./solicitacoes/TelaNovaSolicitacao");

export default {
  secoes: {
    solicitacoes: lazy(() => import("./solicitacoes/TelaSolicitacoes")),
    pagamentos: lazy(() => import("./solicitacoes/TelaPagamentos")),
    substratos: lazy(() => nova().then((m) => ({ default: m.TelaSolicitarSubstratos }))),
    facilities: lazy(() => nova().then((m) => ({ default: m.TelaSolicitarFacilities }))),
  },
  detalhes: {
    solicitacoes: lazy(() => import("./solicitacoes/TelaSolicitacao")),
  },
} satisfies RegistroModulo;
