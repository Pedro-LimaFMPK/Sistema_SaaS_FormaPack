import { Suspense, type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { TelaAcabamentos } from "@/components/cadastros/TelaAcabamentos";
import { TelaClientes } from "@/components/cadastros/TelaClientes";
import { TelaEquipamentos } from "@/components/cadastros/TelaEquipamentos";
import { TelaFornecedores } from "@/components/cadastros/TelaFornecedores";
import { TelaInsumos } from "@/components/cadastros/TelaInsumos";
import { TelaImportarClientes } from "@/components/cadastros/TelaImportarClientes";
import { TelaRepresentantes } from "@/components/cadastros/TelaRepresentantes";
import { TelaSubstratos } from "@/components/cadastros/TelaSubstratos";
import { TelaCadastroOrcamento } from "@/components/orcamento/TelaCadastroOrcamento";
import { DataTable } from "@/components/ds/DataTable";
import { ExigeModulo } from "@/components/layout/ExigeModulo";
import { Pagina } from "@/components/layout/Pagina";
import { CADASTROS, carregarCadastro } from "@/lib/cadastros";
import { CarregandoConteudo } from "@/components/layout/CarregandoConteudo";
import { MODULOS, acharModulo, acharSecao } from "@/lib/modulos";
import { telaDaSecao } from "@/telas/registro";

/** Telas com edição (porte do S1). As demais seções são listas somente leitura. */
const TELAS: Record<string, ComponentType> = {
  clientes: TelaClientes,
  representantes: TelaRepresentantes,
  fornecedores: TelaFornecedores,
  insumos: TelaInsumos,
  substratos: TelaSubstratos,
  acabamentos: TelaAcabamentos,
  equipamentos: TelaEquipamentos,
  orcamentos: TelaCadastroOrcamento,
  "importar-clientes": TelaImportarClientes,
};

export const Route = createFileRoute("/_app/cadastros/$secao")({
  loader: ({ params }) => {
    const modulo = acharModulo("cadastros");
    const secao = modulo && acharSecao(modulo, params.secao);
    const registrada = !!telaDaSecao("cadastros", params.secao);
    if (!modulo || !secao || (!TELAS[params.secao] && !CADASTROS[params.secao] && !registrada))
      throw notFound();
    return { modulo, secao, chave: params.secao };
  },
  component: TelaCadastro,
});

function TelaCadastro() {
  const { modulo, secao, chave } = Route.useLoaderData();
  const Tela = TELAS[chave];
  // Telas de outras frentes registradas em src/telas/cadastros (desenham a própria página).
  const Registrada = telaDaSecao("cadastros", chave);
  if (Registrada && !Tela) {
    return (
      <ExigeModulo modulo="cadastros">
        <Suspense fallback={<CarregandoConteudo />}>
          <Registrada modulo={modulo} secao={secao} />
        </Suspense>
      </ExigeModulo>
    );
  }
  return (
    <ExigeModulo modulo="cadastros">
      <Pagina
        modulo={MODULOS.find((m) => m.slug === "cadastros")}
        sobretitulo="Cadastros"
        titulo={secao.nome}
        descricao={secao.descricao}
      >
        {Tela ? <Tela /> : <ListaSomenteLeitura chave={chave} />}
      </Pagina>
    </ExigeModulo>
  );
}

function ListaSomenteLeitura({ chave }: { chave: string }) {
  const def = CADASTROS[chave]!;
  const q = useQuery({ queryKey: ["cadastro", chave], queryFn: () => carregarCadastro(def) });
  return (
    <DataTable
      colunas={def.colunas}
      linhas={q.data ?? []}
      carregando={q.isLoading}
      erro={q.error ? "Não foi possível carregar o cadastro." : null}
      chaveLinha={(l) => String(l["id"] ?? l["slug"])}
    />
  );
}
