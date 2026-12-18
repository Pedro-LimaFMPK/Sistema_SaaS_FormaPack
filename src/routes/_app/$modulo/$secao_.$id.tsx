import { Suspense } from "react";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { CarregandoConteudo } from "@/components/layout/CarregandoConteudo";
import { ExigeModulo } from "@/components/layout/ExigeModulo";
import { acharModulo, acharSecao } from "@/lib/modulos";
import { telaDeDetalhe } from "@/telas/registro";

/** Registro aberto de uma seção (ex.: /comercial/sod/<id>). Telas em `src/telas`. */
export const Route = createFileRoute("/_app/$modulo/$secao_/$id")({
  loader: ({ params }) => {
    const modulo = acharModulo(params.modulo);
    const secao = modulo && acharSecao(modulo, params.secao);
    if (!modulo || !secao || !telaDeDetalhe(modulo.slug, secao.slug)) throw notFound();
    return { modulo, secao };
  },
  component: Detalhe,
});

function Detalhe() {
  const { modulo, secao } = Route.useLoaderData();
  const { id } = Route.useParams();
  const Tela = telaDeDetalhe(modulo.slug, secao.slug)!;
  return (
    <ExigeModulo modulo={modulo.slug}>
      <Suspense fallback={<CarregandoConteudo />}>
        <Tela modulo={modulo} secao={secao} id={id} />
      </Suspense>
    </ExigeModulo>
  );
}
