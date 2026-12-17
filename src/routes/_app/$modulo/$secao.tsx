import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { Construction, Database } from "lucide-react";
import { Card, CardDescricao, CardTitulo } from "@/components/ds/Card";
import { ExigeModulo } from "@/components/layout/ExigeModulo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { ROTULO_ORIGEM, acharModulo, acharSecao } from "@/lib/modulos";
import { cn } from "@/lib/utils";

/** Cadastro mestre correspondente, quando a seção do módulo usa um. */
const CADASTRO_LIGADO: Record<string, string> = {
  "comercial/clientes": "clientes",
  "compras/fornecedores": "fornecedores",
  "compras/insumos": "insumos",
};

export const Route = createFileRoute("/_app/$modulo/$secao")({
  loader: ({ params }) => {
    const modulo = acharModulo(params.modulo);
    const secao = modulo && acharSecao(modulo, params.secao);
    if (!modulo || !secao) throw notFound();
    return { modulo, secao };
  },
  component: FrameSecao,
});

/** Frame da seção: wireframe sem regras de negócio (etapa 3). */
function FrameSecao() {
  const { modulo, secao } = Route.useLoaderData();
  const Icone = modulo.icone;
  const cadastro = CADASTRO_LIGADO[`${modulo.slug}/${secao.slug}`];

  return (
    <ExigeModulo modulo={modulo.slug}>
      <Pagina sobretitulo={modulo.nome} titulo={secao.nome} descricao={secao.descricao}>
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="items-start gap-4 p-8 lg:col-span-2">
            <span className={cn("grid size-12 place-items-center rounded-md", modulo.cor)}>
              <Icone aria-hidden className="size-6" />
            </span>
            <div className="flex flex-col gap-1">
              <CardTitulo className="flex items-center gap-2">
                <Construction aria-hidden className="size-icone-md text-destaque" />
                Em construção
              </CardTitulo>
              <CardDescricao>
                Esta tela faz parte do wireframe da etapa 3. As funções entram nas próximas etapas.
              </CardDescricao>
            </div>
            {cadastro ? (
              <Button asChild variant="outline">
                <Link to="/cadastros/$secao" params={{ secao: cadastro }}>
                  <Database aria-hidden />
                  Ver cadastro atual
                </Link>
              </Button>
            ) : null}
          </Card>
          <Card>
            <span className="texto-rotulo text-muted-foreground">Origem</span>
            <p>{ROTULO_ORIGEM[secao.origem]}</p>
            <span className="mt-2 texto-rotulo text-muted-foreground">Módulo</span>
            <p>{modulo.nome}</p>
          </Card>
        </div>
      </Pagina>
    </ExigeModulo>
  );
}
