import { Faixas } from "@/components/ds/Faixas";

/** Espera dentro da área de conteúdo (barra lateral e topo continuam na tela). */
export function CarregandoConteudo() {
  return (
    <div className="flex min-h-96 items-center justify-center">
      <Faixas tamanho="sm" />
    </div>
  );
}
