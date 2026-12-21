import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, Plus, Search } from "lucide-react";
import { TelaClientes } from "@/components/cadastros/TelaClientes";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { formatCNPJ } from "@/lib/s1/client-mapping";
import { brl } from "@/lib/s1/orcamento-calc";
import { formatSodId, type RequestStatus } from "@/lib/s1/requests";
import type { PropsDetalhe } from "@/telas/registro";
import { Aviso, SeloStatusPedido } from "../orcamentos-pedidos/comum";
import { StatusSod } from "../sod/StatusSod";
import {
  ListaRadar,
  ListaRepiques,
  PERIODOS,
  PainelFunil,
  ResumoFaturamento,
  TabelaPrecoCusto,
  inicioDo,
  type Periodo,
} from "./blocos";
import {
  contaMovimentos,
  contaSkus,
  countSkus,
  filterSkus,
  montarRadar,
  montarRepiques,
  type Conta,
  type Movimento,
} from "./contas";
import { ContatosMarca } from "./ContatosMarca";
import { useDadosContas } from "./dados";
import { Abas, AbrirRegistro, Bloco, Kpi, SemDados, formatarData } from "./ui";
import type { PedidoStatus } from "@/lib/s1/requests";

/**
 * Dossiê da conta (visão 360° da marca): porte da página /hub-comercial/$marca
 * do MVP do S1, com razões sociais e regras fiscais, contatos por função,
 * catálogo de SKUs e facas, funil, pendências e financeiro da marca.
 */
type Aba = "funil" | "catalogo" | "razoes" | "financeiro";
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "funil", rotulo: "Funil e movimentações" },
  { id: "catalogo", rotulo: "Catálogo de SKUs e facas" },
  { id: "razoes", rotulo: "Razões sociais e contatos" },
  { id: "financeiro", rotulo: "Financeiro" },
];

export default function TelaConta({ modulo, secao, id }: PropsDetalhe) {
  const d = useDadosContas();
  const chave = decodeURIComponent(id);
  const conta = useMemo(() => d.contas.find((b) => b.key === chave), [d.contas, chave]);
  const [aba, setAba] = useState<Aba>("funil");

  const voltar = (
    <Button asChild variant="ghost" size="sm">
      <Link to="/$modulo/$secao" params={{ modulo: modulo.slug, secao: secao.slug }}>
        <ArrowLeft aria-hidden />
        Gerenciamento de contas
      </Link>
    </Button>
  );

  if (!conta) {
    return (
      <Pagina modulo={modulo} sobretitulo={secao.nome} titulo={chave} acoes={voltar}>
        {d.erros.length ? (
          <Aviso tom="erro">Não foi possível carregar {d.erros.join(", ")}.</Aviso>
        ) : d.carregando || d.carregandoRegistros ? (
          <p className="texto-small text-muted-foreground">Carregando o dossiê da marca…</p>
        ) : (
          <EstadoVazio
            titulo="Marca não encontrada na carteira"
            texto="Ela pode ter sido renomeada no cadastro de clientes. Volte e busque pelo nome."
          />
        )}
      </Pagina>
    );
  }

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={secao.nome}
      titulo={conta.name}
      descricao={`Representante: ${conta.representante || "não informado"} · ${conta.clientes.length} razão(ões) social(is)`}
      acoes={
        <div className="flex flex-wrap gap-2">
          {voltar}
          <Button asChild variant="destaque">
            <Link to="/$modulo/$secao" params={{ modulo: "comercial", secao: "sod" }}>
              <Plus aria-hidden />
              Nova S.O.D.
            </Link>
          </Button>
        </div>
      }
    >
      {d.erros.length ? (
        <Aviso tom="erro">Não foi possível carregar {d.erros.join(", ")}.</Aviso>
      ) : d.carregandoRegistros ? (
        <Aviso tom="info">Carregando S.O.D., fichas F8 e pedidos da marca…</Aviso>
      ) : null}

      {conta.alertas.length ? (
        <Aviso tom="atencao">
          <span className="flex items-start gap-2">
            <AlertTriangle aria-hidden className="mt-0.5 size-icone-sm shrink-0" />
            <span>
              <strong>Alerta operacional:</strong> {conta.alertas.join(" · ")}
            </span>
          </span>
        </Aviso>
      ) : null}

      <Cabecalho conta={conta} />

      <Abas rotulo="Dossiê da marca" abas={ABAS} valor={aba} aoMudar={setAba} />

      {aba === "funil" ? <AbaFunil conta={conta} d={d} /> : null}
      {aba === "catalogo" ? <AbaCatalogo conta={conta} /> : null}
      {aba === "razoes" ? (
        <>
          <RazoesSociais conta={conta} />
          <ContatosMarca marca={conta.key} clientes={conta.clientes} />
        </>
      ) : null}
      {aba === "financeiro" ? <AbaFinanceiro conta={conta} d={d} /> : null}
    </Pagina>
  );
}

function Cabecalho({ conta: b }: { conta: Conta }) {
  const skus = useMemo(() => countSkus(contaSkus(b)), [b]);
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kpi
        icone={null}
        rotulo="Total em pedidos (sem IPI)"
        valor={brl(b.subtotalSemIpi)}
        apoio={`${brl(b.totalComIpi)} com IPI`}
      />
      <Kpi icone={null} rotulo="S.O.D. em orçamento" valor={String(b.sodsAbertas)} />
      <Kpi
        icone={null}
        rotulo="F8 pendentes"
        valor={String(b.f8Pendentes)}
        atencao={b.f8Pendentes > 0}
      />
      <Kpi icone={null} rotulo="SKUs registrados" valor={String(skus)} />
    </div>
  );
}

type Dados = ReturnType<typeof useDadosContas>;

const LIMITE_MOV = 25;
function AbaFunil({ conta, d }: { conta: Conta; d: Dados }) {
  const movs = useMemo(() => contaMovimentos(conta), [conta]);
  const radar = useMemo(
    () => montarRadar([conta], d.aprovacoes, { orcamentos: d.orcamentos, prazos: d.prazos }),
    [conta, d.aprovacoes, d.orcamentos, d.prazos],
  );
  const repiques = useMemo(() => montarRepiques([conta]), [conta]);
  const [limite, setLimite] = useState(LIMITE_MOV);
  return (
    <>
      <PainelFunil
        requests={conta.requests}
        aprovacoes={d.aprovacoes}
        orcamentos={d.orcamentos}
        porRepresentante={false}
      />
      <Bloco titulo="Pendências da marca" descricao="Radar de ação imediata só desta conta.">
        <ListaRadar itens={radar} limite={6} />
      </Bloco>
      <Bloco titulo="Repique" descricao="SKUs da marca sem novo pedido há mais de 60 ou 90 dias.">
        <ListaRepiques itens={repiques} mostrarMarca={false} />
      </Bloco>
      <Bloco titulo="Movimentações recentes">
        {movs.length === 0 ? (
          <SemDados>Esta marca ainda não tem S.O.D., fichas F8 ou pedidos.</SemDados>
        ) : (
          <div className="flex flex-col gap-2">
            <ul className="flex flex-col divide-y divide-border">
              {movs.slice(0, limite).map((m) => (
                <li
                  key={`${m.tipo}-${m.requestId}`}
                  className="flex flex-wrap items-center gap-3 py-2"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Selo
                        tom={m.tipo === "Pedido" ? "verde" : m.tipo === "F8" ? "marinho" : "neutro"}
                      >
                        {m.tipo === "SOD" ? "S.O.D." : m.tipo}
                      </Selo>
                      <span className="texto-codigo">
                        {m.tipo === "Pedido" ? m.codigo : formatSodId(m.codigo) || m.codigo}
                      </span>
                      <StatusMov m={m} />
                    </div>
                    <span className="truncate texto-small text-muted-foreground">
                      {m.titulo} · {formatarData(m.data)}
                      {m.valor ? ` · ${brl(m.valor)} sem IPI` : ""}
                    </span>
                  </div>
                  <AbrirRegistro tipo={m.tipo} id={m.requestId} />
                </li>
              ))}
            </ul>
            {movs.length > limite ? (
              <Button
                variant="ghost"
                size="sm"
                className="self-center"
                onClick={() => setLimite((l) => l + LIMITE_MOV)}
              >
                Mostrar mais ({movs.length - limite} restantes)
              </Button>
            ) : null}
          </div>
        )}
      </Bloco>
    </>
  );
}

function StatusMov({ m }: { m: Movimento }) {
  if (m.tipo === "SOD") return <StatusSod status={m.status as RequestStatus} />;
  if (m.tipo === "Pedido") return <SeloStatusPedido status={m.status as PedidoStatus} />;
  return <Selo>{m.status}</Selo>;
}

function AbaCatalogo({ conta }: { conta: Conta }) {
  const todos = useMemo(() => contaSkus(conta), [conta]);
  const [q, setQ] = useState("");
  const linhas = useMemo(() => filterSkus(todos, q), [todos, q]);
  return (
    <Bloco
      titulo={`Catálogo de SKUs e banco de facas (${linhas.length})`}
      descricao="Produtos já cotados ou produzidos para a marca, com a faca, o substrato e a última revisão da F8."
      acoes={
        <label className="relative block w-full sm:w-72">
          <span className="sr-only">Buscar produto ou faca</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
          />
          <Input
            className="pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Produto ou código de faca"
          />
        </label>
      }
    >
      <div className="flex flex-col gap-3">
        <SemDados>
          Clichês ainda não são registrados no sistema, e o cadastro de facas está em revisão pela
          equipe (D-011): o código da faca vem da engenharia da S.O.D. e da ficha F8.
        </SemDados>
        {linhas.length === 0 ? (
          <p className="texto-small text-muted-foreground">
            {todos.length
              ? "Nenhum produto encontrado para esta busca."
              : "Nenhum produto registrado nas S.O.D. e fichas F8 desta marca."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full texto-small">
              <thead className="text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="py-2 pr-3 text-left texto-rotulo">Produto (SKU)</th>
                  <th className="py-2 pr-3 text-left texto-rotulo">Categoria</th>
                  <th className="py-2 pr-3 text-left texto-rotulo">Dimensões (mm)</th>
                  <th className="py-2 pr-3 text-left texto-rotulo">Substrato</th>
                  <th className="py-2 pr-3 text-left texto-rotulo">Código da faca</th>
                  <th className="py-2 pr-3 text-left texto-rotulo">Última F8 / REV</th>
                  <th className="py-2 text-right texto-rotulo">Abrir</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((r) => (
                  <tr key={r.key} className="border-b border-border align-top last:border-b-0">
                    <td className="py-2 pr-3">
                      <span className="flex flex-col">
                        <span className="text-foreground">{r.produto}</span>
                        <span className="text-muted-foreground">
                          {[r.componente, formatSodId(r.requestId) || r.requestId]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                    </td>
                    <td className="py-2 pr-3">{r.categoria}</td>
                    <td className="py-2 pr-3 whitespace-nowrap num">{r.dimensoes}</td>
                    <td className="py-2 pr-3">{r.substrato}</td>
                    <td className="py-2 pr-3">
                      <span className="flex flex-wrap items-center gap-1.5">
                        {r.codigoFaca ? (
                          <span className="texto-codigo">{r.codigoFaca}</span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                        {r.facaExistente ? <Selo tom="verde">Faca existente</Selo> : null}
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      {r.temF8 ? (
                        <span className="flex flex-col gap-1">
                          <span className="peso-titulo">{r.revisao}</span>
                          <Selo>{r.f8Status}</Selo>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="py-2">
                      <span className="flex justify-end gap-1.5">
                        {!r.requestId.startsWith("F8-MAN") ? (
                          <AbrirRegistro tipo="SOD" id={r.requestId} rotulo="S.O.D." />
                        ) : null}
                        {r.temF8 ? <AbrirRegistro tipo="F8" id={r.requestId} rotulo="F8" /> : null}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Bloco>
  );
}

function RazoesSociais({ conta }: { conta: Conta }) {
  return (
    <Bloco
      titulo={`Mapa de razões sociais e regras fiscais (${conta.clientes.length})`}
      descricao="CNPJs e terceiristas da marca, com condição de pagamento, comissão, representante titular e alertas."
    >
      <div className="flex flex-col gap-4">
        {conta.clientes.length === 0 ? (
          <SemDados>
            Esta marca aparece em registros, mas não tem cliente no cadastro. Cadastre a razão
            social abaixo.
          </SemDados>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full texto-small">
              <thead className="text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="py-2 pr-3 text-left texto-rotulo">Razão social</th>
                  <th className="py-2 pr-3 text-left texto-rotulo">CNPJ</th>
                  <th className="py-2 pr-3 text-left texto-rotulo">Condição de pagamento</th>
                  <th className="py-2 pr-3 text-left texto-rotulo">% comissão</th>
                  <th className="py-2 pr-3 text-left texto-rotulo">Representante</th>
                  <th className="py-2 pr-3 text-left texto-rotulo">Faturamento</th>
                  <th className="py-2 text-left texto-rotulo">Alerta operacional</th>
                </tr>
              </thead>
              <tbody>
                {conta.clientes.map((c) => (
                  <tr
                    key={c.clienteId}
                    className="border-b border-border align-top last:border-b-0"
                  >
                    <td className="py-2 pr-3">
                      <span className="flex flex-col">
                        <span className="text-foreground">{c.name}</span>
                        {c.codigoCliente ? (
                          <span className="texto-codigo text-muted-foreground">
                            {c.codigoCliente}
                          </span>
                        ) : null}
                      </span>
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap texto-codigo">
                      {formatCNPJ(c.cnpj) || "—"}
                    </td>
                    <td className="py-2 pr-3">{c.condicaoPagamento || "—"}</td>
                    <td className="py-2 pr-3 num">
                      {Number(c.comissao) ? `${Number(c.comissao).toLocaleString("pt-BR")}%` : "—"}
                    </td>
                    <td className="py-2 pr-3">{c.representante || "—"}</td>
                    <td className="py-2 pr-3">
                      {[
                        c.faturamento,
                        c.estadoFaturamento && `UF ${c.estadoFaturamento}`,
                        c.inscricaoEstadual && `IE ${c.inscricaoEstadual}`,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </td>
                    <td className="py-2">
                      {c.alerta ? (
                        <span className="flex items-start gap-1.5 text-status-setup-fg">
                          <AlertTriangle aria-hidden className="mt-0.5 size-3 shrink-0" />
                          {c.alerta}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <details className="group rounded-md border border-border">
          <summary className="cursor-pointer px-4 py-3 texto-small peso-titulo">
            Editar ou cadastrar razão social desta marca
          </summary>
          <div className="border-t border-border p-4">
            <TelaClientes marca={conta.key} fantasiaPadrao={conta.name} />
          </div>
        </details>
      </div>
    </Bloco>
  );
}

function AbaFinanceiro({ conta, d }: { conta: Conta; d: Dados }) {
  const [periodo, setPeriodo] = useState<Periodo>("tudo");
  const desde = inicioDo(periodo);
  return (
    <>
      <div className="flex justify-end">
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
      </div>
      <ResumoFaturamento requests={conta.requests} desde={desde} />
      <Bloco
        titulo="Preço do último pedido × custo industrial"
        descricao="Custo unitário do orçamento salvo. Orçamento com mais de 90 dias: recalcule antes de fechar o repique."
      >
        <TabelaPrecoCusto contas={[conta]} orcamentos={d.orcamentos} mostrarMarca={false} />
      </Bloco>
    </>
  );
}
