import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Calculator } from "lucide-react";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { brl } from "@/lib/s1/orcamento-calc";
import { cn } from "@/lib/utils";
import type { PropsTela } from "@/telas/registro";
import { linhasOrcamentos, type LinhaOrcamento } from "./carteira";
import {
  formatarData,
  mensagemDe,
  nomeCliente,
  useOrcamentosSalvos,
  useSolicitacoes,
} from "./comum";

/**
 * Lista de orçamentos: um por item de S.O.D. com ficha técnica. No S1 o
 * orçamento só era aberto pela S.O.D.; aqui ele também fica listado, com o
 * preço salvo (o S1 não salvava o cálculo).
 */
type Filtro = "todos" | "salvos" | "pendentes";

const FILTROS: { id: Filtro; rotulo: string }[] = [
  { id: "todos", rotulo: "Todos" },
  { id: "pendentes", rotulo: "Sem orçamento salvo" },
  { id: "salvos", rotulo: "Com orçamento salvo" },
];

export default function TelaOrcamentos({ modulo, secao }: PropsTela) {
  const qReq = useSolicitacoes();
  const qOrc = useOrcamentosSalvos();
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const linhas = useMemo(
    () => linhasOrcamentos(qReq.data ?? [], qOrc.data ?? []),
    [qReq.data, qOrc.data],
  );
  const contagem: Record<Filtro, number> = {
    todos: linhas.length,
    salvos: linhas.filter((l) => l.salvo).length,
    pendentes: linhas.filter((l) => !l.salvo).length,
  };
  const visiveis =
    filtro === "todos" ? linhas : linhas.filter((l) => (filtro === "salvos" ? l.salvo : !l.salvo));

  const colunas: Coluna<LinhaOrcamento>[] = [
    {
      chave: "sod",
      titulo: "S.O.D.",
      codigo: true,
      busca: (l) => l.request.id,
      valor: (l) => (
        <Link
          to="/$modulo/$secao/$id"
          params={{ modulo: "comercial", secao: "sod", id: l.request.id }}
          className="hover:underline"
        >
          {l.request.id}
        </Link>
      ),
    },
    {
      chave: "cliente",
      titulo: "Cliente",
      busca: (l) => `${l.request.client?.name ?? ""} ${nomeCliente(l.request)}`,
      valor: (l) => nomeCliente(l.request),
    },
    {
      chave: "produto",
      titulo: "Produto",
      busca: (l) => `${l.produto} ${l.item.codigoItem ?? ""}`,
      valor: (l) => l.produto,
    },
    {
      chave: "status",
      titulo: "Status da S.O.D.",
      busca: (l) => l.request.status,
      valor: (l) => <Selo>{l.request.status}</Selo>,
    },
    {
      chave: "orcamento",
      titulo: "Orçamento",
      valor: (l) =>
        l.salvo ? (
          <Selo tom="verde">Salvo em {formatarData(l.salvo.atualizadoEm)}</Selo>
        ) : (
          <Selo tom="laranja">Não salvo</Selo>
        ),
    },
    {
      chave: "qtd",
      titulo: "Tiragens",
      numero: true,
      valor: (l) =>
        l.salvo?.quantidades.length
          ? l.salvo.quantidades.map((q) => q.toLocaleString("pt-BR")).join(" / ")
          : "—",
    },
    {
      chave: "preco",
      titulo: "Preço unit. (1ª tiragem)",
      numero: true,
      valor: (l) => (l.salvo?.precoUnitario != null ? brl(l.salvo.precoUnitario) : "—"),
    },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (l) => (
        <Link
          to="/$modulo/$secao/$id"
          params={{ modulo: "comercial", secao: "orcamentos", id: l.request.id }}
          search={{ item: l.item.itemId } as never}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 texto-small hover:bg-muted fluido"
        >
          <Calculator aria-hidden className="size-icone-sm" />
          Abrir orçamento
        </Link>
      ),
    },
  ];

  const erro = qReq.isError
    ? mensagemDe(qReq.error, "Falha ao carregar as S.O.D.")
    : qOrc.isError
      ? mensagemDe(qOrc.error, "Falha ao carregar os orçamentos salvos.")
      : null;

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao="Orçamentos por item de S.O.D. com ficha técnica: motor de cálculo, alocação de máquinas e PDFs."
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar orçamentos">
        {FILTROS.map((f) => {
          const ativo = filtro === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={ativo}
              onClick={() => setFiltro(f.id)}
              className={cn(
                "inline-flex min-h-8 items-center gap-2 rounded-full border px-3 texto-small fluido",
                ativo
                  ? "border-primary bg-secondary text-secondary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {f.rotulo}
              <span className="rounded-full bg-muted px-1.5 num text-foreground">
                {contagem[f.id]}
              </span>
            </button>
          );
        })}
      </div>
      <DataTable
        colunas={colunas}
        linhas={visiveis}
        chaveLinha={(l) => l.chave}
        carregando={qReq.isLoading || qOrc.isLoading}
        erro={erro}
        vazio="Nenhum item com ficha técnica para orçar"
        placeholderBusca="Buscar por S.O.D., cliente ou produto"
        unidade="orçamento(s)"
      />
    </Pagina>
  );
}
