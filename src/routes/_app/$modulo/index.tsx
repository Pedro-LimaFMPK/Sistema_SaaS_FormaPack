import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { acharModulo } from "@/lib/modulos";

/** /comercial → primeira seção do módulo. */
export const Route = createFileRoute("/_app/$modulo/")({
  beforeLoad: ({ params }) => {
    const modulo = acharModulo(params.modulo);
    const primeira = modulo?.secoes[0];
    if (!modulo || !primeira) throw notFound();
    throw redirect({
      to: "/$modulo/$secao",
      params: { modulo: modulo.slug, secao: primeira.slug },
      replace: true,
    });
  },
});
