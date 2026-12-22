import { useMemo } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Calculator, Settings2 } from "lucide-react";
import { Card, CardDescricao, CardTitulo } from "@/components/ds/Card";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { fmt } from "@/components/orcamento/CampoNumero";
import { Button } from "@/components/ui/button";
import {
  listarOrcamentos,
  ROTULO_SITUACAO,
  type LinhaLista,
  type Situacao,
} from "@/lib/orcamento/salvo";
import { MODO_PREVIA } from "@/lib/previa";
import { listRequestsFn } from "@/lib/s1/requests.functions";
import type { PackagingRequest } from "@/lib/s1/requests";
import type { PropsTela } from "@/telas/registro";
import { itensElegiveis, nomeDoItem } from "./carteira";
import { SOD_EXEMPLO } from "./orcamento-exemplo";

const TOM: Record<Situacao, "neutro" | "laranja" | "verde" | "marinho"> = {
  rascunho: "neutro",
  enviado: "laranja",
  aprovado: "verde",
  perdido: "marinho",
};

interface Linha extends LinhaLista {
  cliente: string;
  item: string;
}
interface Pendente {
  chave: string;
  requestId: string;
  itemId: string;
  cliente: string;
  item: string;
  quantidades: string;
  criadoEm: string;
}

/** Comercial › Orçamentos (D-035): orçamentos salvos e itens de S.O.D. prontos para orçar. */
export default function TelaOrcamentos({ modulo, secao }: PropsTela) {
  const navegar = useNavigate();
  const orc = useQuery({ queryKey: ["orcamentos-lista"], queryFn: listarOrcamentos });
  const sods = useQuery({
    queryKey: ["requests"],
    queryFn: async (): Promise<PackagingRequest[]> =>
      MODO_PREVIA ? [SOD_EXEMPLO] : ((await listRequestsFn()) as PackagingRequest[]),
  });
  const porId = useMemo(() => new Map((sods.data ?? []).map((r) => [r.id, r])), [sods.data]);
  const nomeCliente = (r?: PackagingRequest) => r?.client?.nomeFantasia || r?.client?.name || "—";

  const linhas: Linha[] = (orc.data ?? []).map((o) => {
    const r = porId.get(o.request_id);
    const it = r?.items.find((x) => x.itemId === o.item_id);
    return { ...o, cliente: nomeCliente(r), item: it ? nomeDoItem(it) : "Item removido da S.O.D." };
  });
  const comOrcamento = new Set(linhas.map((l) => `${l.request_id}:${l.item_id}`));
  const pendentes: Pendente[] = (sods.data ?? [])
    .filter((r) => r.status !== "Cancelado")
    .flatMap((r) =>
      itensElegiveis(r)
        .filter((it) => !comOrcamento.has(`${r.id}:${it.itemId}`))
        .map((it) => ({
          chave: `${r.id}:${it.itemId}`,
          requestId: r.id,
          itemId: it.itemId,
          cliente: nomeCliente(r),
          item: nomeDoItem(it),
          quantidades: it.quantity ?? "",
          criadoEm: r.createdAt,
        })),
    );

  const abrir = (requestId: string, itemId: string) =>
    navegar({
      to: "/$modulo/$secao/$id",
      params: { modulo: "comercial", secao: "orcamentos", id: requestId },
      search: { item: itemId } as never,
    });

  const colunas: Coluna<Linha>[] = [
    { chave: "numero", titulo: "Nº", codigo: true, valor: (l) => l.numero },
    {
      chave: "cliente",
      titulo: "Cliente",
      valor: (l) => <span className="text-foreground">{l.cliente}</span>,
    },
    { chave: "item", titulo: "Item", valor: (l) => l.item },
    {
      chave: "situacao",
      titulo: "Situação",
      valor: (l) => <Selo tom={TOM[l.situacao]}>{ROTULO_SITUACAO[l.situacao]}</Selo>,
    },
    {
      chave: "qtd",
      titulo: "Quantidade",
      numero: true,
      valor: (l) => (l.quantidades?.[0] ? fmt(l.quantidades[0], 0) : "—"),
    },
    {
      chave: "unit",
      titulo: "Unitário (R$)",
      numero: true,
      valor: (l) => (l.preco_unitario == null ? "—" : fmt(l.preco_unitario, 4)),
    },
    {
      chave: "total",
      titulo: "Total (R$)",
      numero: true,
      valor: (l) => (l.preco_total == null ? "—" : fmt(l.preco_total)),
    },
    {
      chave: "data",
      titulo: "Atualizado",
      valor: (l) => new Date(l.updated_at).toLocaleDateString("pt-BR"),
    },
  ];
  const colunasPend: Coluna<Pendente>[] = [
    { chave: "sod", titulo: "S.O.D.", codigo: true, valor: (p) => p.requestId },
    {
      chave: "cliente",
      titulo: "Cliente",
      valor: (p) => <span className="text-foreground">{p.cliente}</span>,
    },
    { chave: "item", titulo: "Item", valor: (p) => p.item },
    { chave: "qtd", titulo: "Quantidades", valor: (p) => p.quantidades || "—" },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (p) => (
        <div className="flex justify-end">
          <Button size="sm" variant="secondary" onClick={() => abrir(p.requestId, p.itemId)}>
            <Calculator aria-hidden />
            Orçar
          </Button>
        </div>
      ),
    },
  ];

  return (
    <Pagina
      modulo={modulo}
      sobretitulo="Comercial"
      titulo={secao.nome}
      descricao="Orçamento de cada item da S.O.D., com o cálculo do sistema da gráfica e os preços de Cadastros › Orçamentos."
      acoes={
        <Button asChild variant="outline">
          <Link to="/cadastros/$secao" params={{ secao: "orcamentos" }}>
            <Settings2 aria-hidden />
            Preços do orçamento
          </Link>
        </Button>
      }
    >
      <Card className="gap-3">
        <CardTitulo>Itens prontos para orçar</CardTitulo>
        <CardDescricao>
          Itens com ficha técnica concluída ou com componentes, ainda sem orçamento.
        </CardDescricao>
        <DataTable
          colunas={colunasPend}
          linhas={pendentes}
          chaveLinha={(p) => p.chave}
          carregando={sods.isLoading}
          erro={sods.error ? "Não foi possível carregar as S.O.D." : null}
          vazio="Nenhum item esperando orçamento."
          placeholderBusca="Buscar por S.O.D., cliente ou item"
          filtro={(p, t) =>
            `${p.requestId} ${p.cliente} ${p.item}`.toLowerCase().includes(t.toLowerCase())
          }
          aoAbrirLinha={(p) => abrir(p.requestId, p.itemId)}
          limite={20}
        />
      </Card>
      <DataTable
        colunas={colunas}
        linhas={linhas}
        chaveLinha={(l) => l.id}
        carregando={orc.isLoading || sods.isLoading}
        erro={orc.error ? "Não foi possível carregar os orçamentos." : null}
        vazio="Nenhum orçamento salvo ainda."
        placeholderBusca="Buscar por número, cliente ou item"
        filtro={(l, t) =>
          `${l.numero} ${l.cliente} ${l.item}`.toLowerCase().includes(t.toLowerCase())
        }
        aoAbrirLinha={(l) => abrir(l.request_id, l.item_id)}
        cabecalhoEscuro
      />
    </Pagina>
  );
}
