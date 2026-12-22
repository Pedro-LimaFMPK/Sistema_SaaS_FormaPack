import { TelaInsumos } from "@/components/cadastros/TelaInsumos";
import { Pagina } from "@/components/layout/Pagina";
import type { PropsTela } from "@/telas/registro";

/** Insumos em Compras: a mesma lista de Cadastros › Insumos. */
export default function TelaInsumosCompras({ modulo, secao }: PropsTela) {
  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao={secao.descricao}
    >
      <TelaInsumos />
    </Pagina>
  );
}
