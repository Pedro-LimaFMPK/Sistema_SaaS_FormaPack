import { useQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { DataTable } from "@/components/ds/DataTable";
import { ExigeModulo } from "@/components/layout/ExigeModulo";
import { Pagina } from "@/components/layout/Pagina";
import { CADASTROS, carregarCadastro } from "@/lib/cadastros";
import { MODULOS, acharModulo, acharSecao } from "@/lib/modulos";

export const Route = createFileRoute("/_app/cadastros/$secao")({
  loader: ({ params }) => {
    const modulo = acharModulo("cadastros");
    const secao = modulo && acharSecao(modulo, params.secao);
    const def = CADASTROS[params.secao];
    if (!secao || !def) throw notFound();
    return { secao, chave: params.secao };
  },
  component: TelaCadastro,
});

/** Cadastro mestre, somente leitura nesta etapa. */
function TelaCadastro() {
  const { secao, chave } = Route.useLoaderData();
  const def = CADASTROS[chave]!;
  const q = useQuery({ queryKey: ["cadastro", chave], queryFn: () => carregarCadastro(def) });

  return (
    <ExigeModulo modulo="cadastros">
      <Pagina
        modulo={MODULOS.find((m) => m.slug === "cadastros")}
        sobretitulo="Cadastros"
        titulo={secao.nome}
        descricao={`${secao.descricao} Somente leitura nesta etapa.`}
      >
        {q.error ? (
          <p role="alert" className="text-destructive">
            Não foi possível carregar o cadastro. Recarregue a página; se continuar, avise o
            administrador.
          </p>
        ) : (
          <DataTable
            colunas={def.colunas}
            linhas={q.data ?? []}
            carregando={q.isLoading}
            chaveLinha={(l) => String(l["id"] ?? l["slug"])}
          />
        )}
      </Pagina>
    </ExigeModulo>
  );
}
