import { useMemo, useState } from "react";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { Selo } from "@/components/ds/Selo";
import { SelectNativo } from "@/components/ui/select-nativo";
import {
  caminhoGrupo,
  idsDoGrupo,
  nomesFornecedores,
  semAcento,
  useGruposInsumo,
  useInsumos,
  type Insumo,
} from "@/lib/cadastros/insumos";

/**
 * Insumos por grupo, com os fornecedores de cada um (D-030). Somente leitura por
 * enquanto: o cadastro e a edição das ligações entram numa próxima etapa.
 */
export function TelaInsumos() {
  const grupos = useGruposInsumo();
  const insumos = useInsumos();
  const [grupo, setGrupo] = useState("");

  const lista = useMemo(() => grupos.data ?? [], [grupos.data]);
  const principais = lista.filter((g) => !g.grupo_pai_id);

  const linhas = useMemo(() => {
    const todas = insumos.data ?? [];
    if (!grupo) return todas;
    const ids = idsDoGrupo(lista, grupo);
    return todas.filter((i) => i.grupo_id && ids.has(i.grupo_id));
  }, [insumos.data, lista, grupo]);

  const colunas: Coluna<Insumo>[] = [
    {
      chave: "nome",
      titulo: "Insumo",
      valor: (i) => <span className="text-foreground">{i.nome ?? "Sem nome"}</span>,
    },
    {
      chave: "grupo",
      titulo: "Grupo",
      valor: (i) => caminhoGrupo(lista, i.grupo_id) ?? "Sem grupo",
    },
    {
      chave: "fornecedores",
      titulo: "Fornecedores",
      valor: (i) => (
        <div className="flex flex-wrap gap-1">
          {nomesFornecedores(i).map((n) => (
            <Selo key={n}>{n}</Selo>
          ))}
        </div>
      ),
    },
  ];

  return (
    <DataTable
      colunas={colunas}
      linhas={linhas}
      carregando={insumos.isLoading || grupos.isLoading}
      erro={insumos.error || grupos.error ? "Não foi possível carregar os insumos." : null}
      chaveLinha={(i) => i.id}
      placeholderBusca="Buscar por insumo ou fornecedor"
      filtro={(i, t) => {
        const n = semAcento(t);
        return (
          semAcento(i.nome ?? "").includes(n) ||
          nomesFornecedores(i).some((f) => semAcento(f).includes(n))
        );
      }}
      unidade="insumos"
      limite={500}
      barra={
        <SelectNativo
          aria-label="Filtrar por grupo"
          value={grupo}
          onChange={(e) => setGrupo(e.target.value)}
          className="w-56"
        >
          <option value="">Todos os grupos</option>
          {principais.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nome}
            </option>
          ))}
        </SelectNativo>
      }
    />
  );
}
