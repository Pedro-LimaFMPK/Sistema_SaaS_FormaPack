import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import {
  nomesInsumos,
  semAcento,
  useFornecedoresCompras,
  type FornecedorCompras,
} from "@/lib/cadastros/insumos";
import type { PropsTela } from "@/telas/registro";

/**
 * Fornecedores em Compras: só contato e insumos oferecidos, para achar quem vende
 * o quê. O cadastro completo fica em Cadastros › Fornecedores.
 */
export default function TelaFornecedoresCompras({ modulo, secao }: PropsTela) {
  const q = useFornecedoresCompras();

  const colunas: Coluna<FornecedorCompras>[] = [
    {
      chave: "nome",
      titulo: "Fornecedor",
      valor: (f) => <span className="text-foreground">{f.nome}</span>,
    },
    { chave: "tel", titulo: "Telefone", valor: (f) => f.telefone_comercial },
    {
      chave: "email",
      titulo: "E-mail",
      valor: (f) => (f.emails_comercial ?? []).join(", ") || null,
    },
    {
      chave: "insumos",
      titulo: "Insumos oferecidos",
      valor: (f) => (
        <div className="flex flex-wrap gap-1">
          {nomesInsumos(f).map((n) => (
            <Selo key={n}>{n}</Selo>
          ))}
        </div>
      ),
    },
  ];

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao={secao.descricao}
    >
      <DataTable
        colunas={colunas}
        linhas={q.data ?? []}
        carregando={q.isLoading}
        erro={q.error ? "Não foi possível carregar os fornecedores." : null}
        chaveLinha={(f) => f.id}
        placeholderBusca="Buscar por fornecedor ou insumo"
        filtro={(f, t) => {
          const n = semAcento(t);
          return (
            semAcento(f.nome).includes(n) || nomesInsumos(f).some((i) => semAcento(i).includes(n))
          );
        }}
        unidade="fornecedores"
        limite={300}
      />
    </Pagina>
  );
}
