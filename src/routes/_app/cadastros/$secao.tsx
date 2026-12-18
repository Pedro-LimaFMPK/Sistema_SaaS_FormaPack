import type { ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { TelaAcabamentos } from "@/components/cadastros/TelaAcabamentos";
import { TelaClientes } from "@/components/cadastros/TelaClientes";
import { TelaEquipamentos } from "@/components/cadastros/TelaEquipamentos";
import { TelaFornecedores } from "@/components/cadastros/TelaFornecedores";
import { TelaImportarClientes } from "@/components/cadastros/TelaImportarClientes";
import { TelaSubstratos } from "@/components/cadastros/TelaSubstratos";
import { DataTable } from "@/components/ds/DataTable";
import { ExigeModulo } from "@/components/layout/ExigeModulo";
import { Pagina } from "@/components/layout/Pagina";
import { CADASTROS, carregarCadastro } from "@/lib/cadastros";
import { MODULOS, acharModulo, acharSecao } from "@/lib/modulos";

/** Telas com edição (porte do S1). As demais seções são listas somente leitura. */
const TELAS: Record<string, ComponentType> = {
  clientes: TelaClientes,
  fornecedores: TelaFornecedores,
  substratos: TelaSubstratos,
  acabamentos: TelaAcabamentos,
  equipamentos: TelaEquipamentos,
  "importar-clientes": TelaImportarClientes,
};

export const Route = createFileRoute("/_app/cadastros/$secao")({
  loader: ({ params }) => {
    const modulo = acharModulo("cadastros");
    const secao = modulo && acharSecao(modulo, params.secao);
    if (!secao || (!TELAS[params.secao] && !CADASTROS[params.secao])) throw notFound();
    return { secao, chave: params.secao };
  },
  component: TelaCadastro,
});

function TelaCadastro() {
  const { secao, chave } = Route.useLoaderData();
  const Tela = TELAS[chave];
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
