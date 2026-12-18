import { Suspense } from "react";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { Construction, Database } from "lucide-react";
import { Card, CardDescricao, CardTitulo } from "@/components/ds/Card";
import { Faixas } from "@/components/ds/Faixas";
import { ExigeModulo } from "@/components/layout/ExigeModulo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { CarregandoConteudo } from "@/components/layout/CarregandoConteudo";
import { ROTULO_ORIGEM, acharModulo, acharSecao } from "@/lib/modulos";
import { telaDaSecao } from "@/telas/registro";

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
  component: TelaOuFrame,
});

/** Tela portada, se houver no registro (`src/telas`); senão, o frame da etapa 3. */
function TelaOuFrame() {
  const { modulo, secao } = Route.useLoaderData();
  const Tela = telaDaSecao(modulo.slug, secao.slug);
  if (!Tela) return <FrameSecao />;
  return (
    <ExigeModulo modulo={modulo.slug}>
      <Suspense fallback={<CarregandoConteudo />}>
        <Tela modulo={modulo} secao={secao} />
      </Suspense>
    </ExigeModulo>
  );
}

/** Frame da seção: wireframe sem regras de negócio (etapa 3). */
function FrameSecao() {
  const { modulo, secao } = Route.useLoaderData();
  const cadastro = CADASTRO_LIGADO[`${modulo.slug}/${secao.slug}`];

  return (
    <ExigeModulo modulo={modulo.slug}>
      <Pagina
        modulo={modulo}
        sobretitulo={modulo.nome}
        titulo={secao.nome}
        descricao={secao.descricao}
      >
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="gap-0 overflow-hidden p-0 lg:col-span-2">
            <div className="flex items-center gap-4 border-b border-border px-6 py-5">
              <Faixas animado={false} tamanho="sm" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <CardTitulo className="flex items-center gap-2">
                  Em construção
                  <Construction aria-hidden className="size-icone-sm text-destaque" />
                </CardTitulo>
                <CardDescricao>
                  Wireframe da etapa 3. As funções desta tela entram nas próximas etapas.
                </CardDescricao>
              </div>
            </div>
            {/* Esboço da área de trabalho: barra de ferramentas e lista */}
            <div aria-hidden className="flex flex-col gap-4 bg-muted/40 p-6">
              <div className="flex items-center gap-3">
                <span className="h-9 w-64 rounded-md border border-border bg-card" />
                <span className="h-9 w-24 rounded-md border border-border bg-card" />
                <span className="ml-auto h-9 w-32 rounded-md bg-primary/15" />
              </div>
              <div className="overflow-hidden rounded-md border border-border bg-card">
                <div className="flex h-9 items-center gap-6 border-b border-border bg-muted px-4">
                  {[16, 28, 20, 12].map((w, i) => (
                    <span
                      key={i}
                      className="h-2 rounded-full bg-border"
                      style={{ width: `${w}%` }}
                    />
                  ))}
                </div>
                {[0, 1, 2, 3].map((r) => (
                  <div
                    key={r}
                    className="flex h-11 items-center gap-6 border-b border-border px-4 last:border-b-0"
                  >
                    {[16, 28, 20, 12].map((w, i) => (
                      <span
                        key={i}
                        className="h-2 rounded-full bg-muted"
                        style={{ width: `${w}%` }}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
            {cadastro ? (
              <div className="border-t border-border px-6 py-4">
                <Button asChild variant="outline" size="sm">
                  <Link to="/cadastros/$secao" params={{ secao: cadastro }}>
                    <Database aria-hidden />
                    Ver cadastro atual
                  </Link>
                </Button>
              </div>
            ) : null}
          </Card>
          <Card className="h-fit gap-4 p-6">
            <div className="flex flex-col gap-1">
              <span className="texto-rotulo text-muted-foreground">Origem</span>
              <p>{ROTULO_ORIGEM[secao.origem]}</p>
            </div>
            <div className="h-px bg-border" />
            <div className="flex flex-col gap-1">
              <span className="texto-rotulo text-muted-foreground">Módulo</span>
              <Link
                to="/$modulo"
                params={{ modulo: modulo.slug }}
                className="text-foreground no-underline fluido hover:text-primary"
              >
                {modulo.nome}
              </Link>
            </div>
            <div className="h-px bg-border" />
            <div className="flex flex-col gap-2">
              <span className="texto-rotulo text-muted-foreground">Outras seções</span>
              <ul className="flex flex-col gap-1">
                {modulo.secoes
                  .filter((s) => s.slug !== secao.slug)
                  .slice(0, 5)
                  .map((s) => (
                    <li key={s.slug}>
                      <Link
                        to="/$modulo/$secao"
                        params={{ modulo: modulo.slug, secao: s.slug }}
                        className="texto-small text-muted-foreground no-underline fluido hover:text-foreground"
                      >
                        {s.nome}
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          </Card>
        </div>
      </Pagina>
    </ExigeModulo>
  );
}
