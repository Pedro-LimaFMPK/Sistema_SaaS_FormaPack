import { useMemo, useState } from "react";
import { Card, CardKpi, CardTitulo } from "@/components/ds/Card";
import { Pagina } from "@/components/layout/Pagina";
import { SelectNativo } from "@/components/ui/select-nativo";
import { useTabela } from "@/lib/cadastros/dados";
import { brl } from "@/lib/s1/orcamento-calc";
import { STATUSES } from "@/lib/s1/requests";
import type { PropsTela } from "@/telas/registro";
import { calcularMetricas, montarCarteira, type ClienteCarteira } from "./carteira";
import { Aviso, mensagemDe, useOrcamentosSalvos, useSolicitacoes } from "./comum";

/**
 * Métricas comerciais (novo: o S1 não tinha a tela). Indicadores de S.O.D.,
 * orçamentos e pedidos calculados das mesmas leituras das outras telas.
 */
const PERIODOS = [
  { id: "30", rotulo: "Últimos 30 dias" },
  { id: "90", rotulo: "Últimos 90 dias" },
  { id: "ano", rotulo: "Este ano" },
  { id: "tudo", rotulo: "Todo o histórico" },
] as const;
type Periodo = (typeof PERIODOS)[number]["id"];

function inicioDo(p: Periodo, hoje = new Date()): string | null {
  if (p === "tudo") return null;
  if (p === "ano") return `${hoje.getFullYear()}-01-01`;
  const d = new Date(hoje);
  d.setDate(d.getDate() - Number(p));
  return d.toISOString().slice(0, 10);
}

const NOME_MES = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric" });
const rotuloMes = (mes: string) => NOME_MES.format(new Date(`${mes}-15T12:00:00`));
const pct = (n: number | null) =>
  n == null ? "—" : n.toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: 1 });

export default function TelaMetricas({ modulo, secao }: PropsTela) {
  const qReq = useSolicitacoes();
  const qOrc = useOrcamentosSalvos();
  const qCli = useTabela<ClienteCarteira>("clientes", {
    ordem: ["nome_fantasia"],
    select:
      "id, codigo, razao_social, nome_fantasia, documento, empresa, representante, vendedor, arquivado",
  });
  const [periodo, setPeriodo] = useState<Periodo>("90");
  const desde = inicioDo(periodo);

  const m = useMemo(
    () => calcularMetricas(qReq.data ?? [], qOrc.data ?? [], desde, STATUSES),
    [qReq.data, qOrc.data, desde],
  );
  const porVendedor = useMemo(() => {
    const doPeriodo = (qReq.data ?? []).filter(
      (r) => !desde || (r.pedido?.dataEntrada || r.createdAt || "").slice(0, 10) >= desde,
    );
    return montarCarteira(qCli.data ?? [], doPeriodo, "vendedor").filter(
      (g) => g.sods > 0 || g.pedidos > 0,
    );
  }, [qCli.data, qReq.data, desde]);

  const maiorMes = Math.max(1, ...m.porMes.map((x) => x.valor));
  const maiorStatus = Math.max(1, ...m.porStatus.map((x) => x.total));
  const carregando = qReq.isLoading || qOrc.isLoading;
  const erro = qReq.isError
    ? mensagemDe(qReq.error, "Falha ao carregar as S.O.D.")
    : qOrc.isError
      ? mensagemDe(qOrc.error, "Falha ao carregar os orçamentos.")
      : null;

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao="S.O.D., orçamentos e pedidos do período: conversão, valor vendido e ticket médio."
      acoes={
        <label className="flex items-center gap-2 texto-small">
          Período
          <SelectNativo value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)}>
            {PERIODOS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.rotulo}
              </option>
            ))}
          </SelectNativo>
        </label>
      }
    >
      {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
      {carregando ? (
        <p className="texto-small text-muted-foreground">Calculando os indicadores…</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <CardKpi rotulo="S.O.D. abertas no período" valor={m.sods.toLocaleString("pt-BR")} />
            <CardKpi
              rotulo="Conversão em pedido"
              valor={pct(m.conversao)}
              apoio="Pedidos ÷ S.O.D. encerradas (pedido, sem retorno ou cancelada)"
            />
            <CardKpi
              rotulo="Valor vendido (com IPI)"
              valor={brl(m.valorPedidos)}
              apoio={`${m.pedidos} pedido(s), cancelados fora`}
            />
            <CardKpi rotulo="Ticket médio" valor={brl(m.ticketMedio)} />
            <CardKpi
              rotulo="Orçamentos salvos"
              valor={m.orcamentosSalvos.toLocaleString("pt-BR")}
              apoio={`${m.itensSemOrcamento} item(ns) com ficha técnica sem orçamento salvo`}
            />
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <CardTitulo>S.O.D. por status</CardTitulo>
              <ul className="flex flex-col gap-2">
                {m.porStatus.map((s) => (
                  <Barra
                    key={s.status}
                    rotulo={s.status}
                    valor={s.total.toLocaleString("pt-BR")}
                    fracao={s.total / maiorStatus}
                  />
                ))}
              </ul>
            </Card>
            <Card>
              <CardTitulo>Pedidos por mês de entrada</CardTitulo>
              {m.porMes.length === 0 ? (
                <p className="texto-small text-muted-foreground">Nenhum pedido no período.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {m.porMes.map((x) => (
                    <Barra
                      key={x.mes}
                      rotulo={`${rotuloMes(x.mes)} · ${x.pedidos} pedido(s)`}
                      valor={brl(x.valor)}
                      fracao={x.valor / maiorMes}
                    />
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card>
            <CardTitulo>Por vendedor</CardTitulo>
            {qCli.isError ? (
              <Aviso tom="erro">{mensagemDe(qCli.error, "Falha ao carregar os clientes.")}</Aviso>
            ) : porVendedor.length === 0 ? (
              <p className="texto-small text-muted-foreground">
                Nenhuma S.O.D. ligada a cliente do cadastro no período.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full texto-small">
                  <thead className="text-muted-foreground">
                    <tr>
                      <th className="py-2 text-left texto-rotulo">Vendedor</th>
                      <th className="py-2 text-right texto-rotulo">Clientes com movimento</th>
                      <th className="py-2 text-right texto-rotulo">S.O.D.</th>
                      <th className="py-2 text-right texto-rotulo">Pedidos</th>
                      <th className="py-2 text-right texto-rotulo">Vendido</th>
                    </tr>
                  </thead>
                  <tbody>
                    {porVendedor.map((g) => (
                      <tr key={g.responsavel} className="border-t border-border">
                        <td className="py-2">{g.responsavel}</td>
                        <td className="py-2 text-right num">{g.clientesAtivos}</td>
                        <td className="py-2 text-right num">{g.sods}</td>
                        <td className="py-2 text-right num">{g.pedidos}</td>
                        <td className="py-2 text-right num">{brl(g.valorPedidos)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </Pagina>
  );
}

function Barra({ rotulo, valor, fracao }: { rotulo: string; valor: string; fracao: number }) {
  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 texto-small">
        <span>{rotulo}</span>
        <span className="num peso-titulo">{valor}</span>
      </div>
      <div className="h-2 rounded-full bg-muted" aria-hidden>
        <div
          className="h-2 rounded-full bg-primary"
          style={{ width: `${Math.round(Math.max(0, Math.min(1, fracao)) * 100)}%` }}
        />
      </div>
    </li>
  );
}
