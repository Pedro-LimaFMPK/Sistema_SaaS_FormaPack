import TelaDetalheSod from "./TelaDetalheSod";
import TelaNovaSod from "./TelaNovaSod";
import type { PropsDetalhe } from "@/telas/registro";

/** /comercial/sod/nova abre o formulário de nova S.O.D.; qualquer outro id abre a S.O.D. */
export default function TelaSodAberta(props: PropsDetalhe) {
  if (props.id === "nova") return <TelaNovaSod modulo={props.modulo} secao={props.secao} />;
  return <TelaDetalheSod {...props} />;
}
