import { useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Plus, Wrench } from "lucide-react";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { SelectNativo } from "@/components/ui/select-nativo";
import { semAcento } from "@/lib/cadastros/insumos";
import { usePermissoesCompras, useSolicitacoes } from "@/lib/compras/dados";
import {
  ORDEM_STATUS,
  ROTULO_STATUS,
  ROTULO_TIPO,
  dataHora,
  dataSimples,
  encerrada,
  moeda,
  nomeProduto,
  textoQuantidade,
  type Solicitacao,
} from "@/lib/compras/solicitacoes";
import type { PropsTela } from "@/telas/registro";
import { SeloPrioridade, SeloStatus } from "./componentes";

const ABERTAS = "abertas";
const TODAS = "todas";

/**
 * Solicitações de compra (D-031). Cada um vê as suas; gestor, administrador e
 * Compras veem todas (o banco filtra). Clique no número ou no produto para abrir.
 */
export default function TelaSolicitacoes({ modulo, secao }: PropsTela) {
  const q = useSolicitacoes();
  const perm = usePermissoesCompras();
  const [filtro, setFiltro] = useState(TODAS);
  const navigate = useNavigate();

  const linhas = useMemo(() => {
    const todas = q.data ?? [];
    if (filtro === ABERTAS) return todas.filter((s) => !encerrada(s.status));
    if (filtro === TODAS) return todas;
    return todas.filter((s) => s.status === filtro);
  }, [q.data, filtro]);

  const abrir = (s: Solicitacao, conteudo: React.ReactNode) => (
    <Link
      to="/$modulo/$secao/$id"
      params={{ modulo: modulo.slug, secao: secao.slug, id: s.id }}
      className="text-foreground underline-offset-4 hover:underline"
      onClick={(e) => e.stopPropagation()}
    >
      {conteudo}
    </Link>
  );

  const colunas: Coluna<Solicitacao>[] = [
    {
      chave: "numero",
      titulo: "Nº",
      numero: true,
      valor: (s) => abrir(s, s.numero),
    },
    {
      chave: "produto",
      titulo: "Produto",
      valor: (s) => (
        <span className="flex flex-col">
          {abrir(s, nomeProduto(s))}
          <span className="texto-small text-muted-foreground">
            {ROTULO_TIPO[s.tipo]} · {textoQuantidade(s.quantidade, s.unidade, s.medida)}
          </span>
        </span>
      ),
    },
    {
      chave: "os",
      titulo: "O.S.",
      codigo: true,
      valor: (s) => (s.tem_os ? s.numero_os : "Sem O.S."),
    },
    {
      chave: "prio",
      titulo: "Prioridade",
      valor: (s) => <SeloPrioridade prioridade={s.prioridade} />,
    },
    { chave: "status", titulo: "Status", valor: (s) => <SeloStatus status={s.status} /> },
    ...(perm.data?.ver_todas
      ? [{ chave: "quem", titulo: "Solicitante", valor: (s: Solicitacao) => s.solicitante_nome }]
      : []),
    ...(perm.data?.ver_valores
      ? [
          {
            chave: "valor",
            titulo: "Valor",
            numero: true,
            valor: (s: Solicitacao) => moeda(s.valor_total),
          },
        ]
      : []),
    { chave: "aberta", titulo: "Aberta em", valor: (s) => dataHora(s.created_at) },
    { chave: "ideal", titulo: "Data ideal", valor: (s) => dataSimples(s.data_ideal) },
  ];

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao={
        perm.data?.ver_todas
          ? "Todas as solicitações de compra."
          : "As solicitações de compra que você abriu."
      }
      acoes={
        <>
          <Button asChild variant="destaque">
            <Link to="/$modulo/$secao" params={{ modulo: modulo.slug, secao: "substratos" }}>
              <Plus aria-hidden />
              Solicitar para produção
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/$modulo/$secao" params={{ modulo: modulo.slug, secao: "facilities" }}>
              <Wrench aria-hidden />
              Solicitar manutenção
            </Link>
          </Button>
        </>
      }
    >
      <DataTable
        colunas={colunas}
        linhas={linhas}
        carregando={q.isLoading}
        erro={q.error ? "Não foi possível carregar as solicitações." : null}
        chaveLinha={(s) => s.id}
        vazio="Nenhuma solicitação neste filtro."
        placeholderBusca="Buscar por número, O.S., produto ou solicitante"
        filtro={(s, t) => {
          const n = semAcento(t);
          return (
            String(s.numero) === t.trim() ||
            semAcento(nomeProduto(s)).includes(n) ||
            semAcento(s.solicitante_nome ?? "").includes(n) ||
            semAcento(s.numero_os ?? "").includes(n)
          );
        }}
        unidade="solicitações"
        cabecalhoEscuro
        aoAbrirLinha={(s) =>
          void navigate({
            to: "/$modulo/$secao/$id",
            params: { modulo: modulo.slug, secao: secao.slug, id: s.id },
          })
        }
        barra={
          <SelectNativo
            aria-label="Filtrar por status"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            className="w-56"
          >
            <option value={TODAS}>Todas</option>
            <option value={ABERTAS}>Em aberto</option>
            {[...ORDEM_STATUS, "cancelado" as const].map((s) => (
              <option key={s} value={s}>
                {ROTULO_STATUS[s]}
              </option>
            ))}
          </SelectNativo>
        }
      />
    </Pagina>
  );
}
