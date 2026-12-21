import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Building2,
  FileText,
  Palette,
  Plus,
  Search,
  Wallet,
  Zap,
} from "lucide-react";
import { TelaClientes } from "@/components/cadastros/TelaClientes";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { brl } from "@/lib/s1/orcamento-calc";
import type { PropsTela } from "@/telas/registro";
import { Aviso } from "../orcamentos-pedidos/comum";
import {
  ListaRadar,
  ListaRepiques,
  PERIODOS,
  PainelFunil,
  PainelMetricas,
  ResumoFaturamento,
  TabelaAbc,
  TabelaCarteira,
  TabelaPrecoCusto,
  inicioDo,
  type Periodo,
} from "./blocos";
import {
  PROPOSTA_PARADA_DIAS,
  SEM_REPRESENTANTE,
  contaKpis,
  filtrarContas,
  listarRepresentantes,
  montarRadar,
  montarRepiques,
  type Conta,
} from "./contas";
import { useDadosContas } from "./dados";
import { Abas, Bloco, Kpi, formatarData } from "./ui";

/**
 * Gerenciamento de Contas (D-028): área principal do Comercial. Overview no
 * estilo do MVP Hub Comercial do S1 (21/12/2026) — carteira por marca, KPIs,
 * radar de ação imediata, busca e filtro por representante — com funil,
 * faturamento, comissões, clientes e métricas em abas.
 */
type Aba = "geral" | "funil" | "financeiro" | "clientes" | "metricas";
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "geral", rotulo: "Visão geral" },
  { id: "funil", rotulo: "Funil e conversão" },
  { id: "financeiro", rotulo: "Faturamento e comissões" },
  { id: "clientes", rotulo: "Clientes" },
  { id: "metricas", rotulo: "Métricas" },
];
const PAGINA = 30;
const DIAS_PROPOSTA = [3, 5, 7, 15, 30];

/** Estado guardado na sessão do navegador (volta igual ao sair do dossiê). */
function useSessao<T>(chave: string, inicial: T) {
  const [v, setV] = useState<T>(() => {
    if (typeof window === "undefined") return inicial;
    try {
      const s = sessionStorage.getItem(`contas:${chave}`);
      return s ? (JSON.parse(s) as T) : inicial;
    } catch {
      return inicial;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(`contas:${chave}`, JSON.stringify(v));
    } catch {
      /* sessão indisponível */
    }
  }, [chave, v]);
  return [v, setV] as const;
}

export default function TelaContas({ modulo, secao }: PropsTela) {
  const d = useDadosContas();
  const [aba, setAba] = useSessao<Aba>("aba", "geral");
  const [termo, setTermo] = useSessao("termo", "");
  const [rep, setRep] = useSessao("rep", "");
  const [periodo, setPeriodo] = useSessao<Periodo>("periodo", "ano");
  const [diasProposta, setDiasProposta] = useSessao("diasProposta", PROPOSTA_PARADA_DIAS);
  const [limite, setLimite] = useState(PAGINA);
  const desde = inicioDo(periodo);

  const reps = useMemo(
    () => listarRepresentantes(d.contas, d.representantes),
    [d.contas, d.representantes],
  );
  const filtradas = useMemo(() => filtrarContas(d.contas, termo, rep), [d.contas, termo, rep]);
  const requests = useMemo(() => filtradas.flatMap((c) => c.requests), [filtradas]);
  const kpis = useMemo(() => contaKpis(filtradas), [filtradas]);
  const radar = useMemo(
    () =>
      montarRadar(filtradas, d.aprovacoes, {
        orcamentos: d.orcamentos,
        diasProposta,
        prazos: d.prazos,
      }),
    [filtradas, d.aprovacoes, d.orcamentos, diasProposta, d.prazos],
  );
  const repiques = useMemo(() => montarRepiques(filtradas), [filtradas]);
  useEffect(() => setLimite(PAGINA), [termo, rep]);

  const seletorPeriodo = (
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
  );

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao="Carteira por marca: solicitações, artes, pedidos, pendências, faturamento e comissões em um só lugar."
      acoes={
        <Button asChild variant="destaque">
          <Link to="/$modulo/$secao" params={{ modulo: "comercial", secao: "sod" }}>
            <Plus aria-hidden />
            Nova S.O.D.
          </Link>
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_16rem]">
        <label className="relative block">
          <span className="sr-only">Buscar na carteira</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
          />
          <Input
            className="pl-9"
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Buscar por nome fantasia, razão social, CNPJ, produto ou código de faca"
          />
        </label>
        <SelectNativo
          aria-label="Representante"
          value={rep}
          onChange={(e) => setRep(e.target.value)}
        >
          <option value="">Todos os representantes</option>
          {reps.map((r) => (
            <option key={r.key} value={r.key}>
              {r.label}
            </option>
          ))}
          <option value={SEM_REPRESENTANTE}>Sem representante</option>
        </SelectNativo>
      </div>

      {d.erros.length ? (
        <Aviso tom="erro">
          Não foi possível carregar {d.erros.join(", ")}. Recarregue a página.
        </Aviso>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          icone={<Building2 aria-hidden className="size-icone-sm" />}
          rotulo="Contas / marcas"
          valor={d.carregando ? "…" : kpis.marcas.toLocaleString("pt-BR")}
        />
        <Kpi
          icone={<FileText aria-hidden className="size-icone-sm" />}
          rotulo="S.O.D. em orçamento"
          valor={d.carregandoRegistros ? "…" : kpis.sodsEmOrcamento.toLocaleString("pt-BR")}
        />
        <Kpi
          icone={<Palette aria-hidden className="size-icone-sm" />}
          rotulo="Artes pendentes (F8)"
          valor={d.carregandoRegistros ? "…" : kpis.f8Pendentes.toLocaleString("pt-BR")}
          atencao={kpis.f8Pendentes > 0}
        />
        <Kpi
          icone={<Wallet aria-hidden className="size-icone-sm" />}
          rotulo="Volume em pedidos"
          valor={d.carregandoRegistros ? "…" : brl(kpis.subtotalSemIpi)}
          apoio={d.carregandoRegistros ? undefined : `sem IPI · ${brl(kpis.totalComIpi)} com IPI`}
        />
      </div>

      <Abas
        rotulo="Áreas do gerenciamento de contas"
        abas={ABAS.map((a) => (a.id === "geral" ? { ...a, contador: radar.length } : a))}
        valor={aba}
        aoMudar={setAba}
      />

      {aba === "geral" ? (
        <>
          <Bloco
            titulo="Radar de ação imediata"
            descricao="Artes sem resposta há mais de 48 h, propostas e orçamentos parados e insumos de compra demorada."
            acoes={
              <label className="flex items-center gap-2 texto-small">
                <Zap aria-hidden className="size-icone-sm text-destaque" />
                Parado há mais de
                <SelectNativo
                  value={String(diasProposta)}
                  onChange={(e) => setDiasProposta(Number(e.target.value))}
                >
                  {DIAS_PROPOSTA.map((n) => (
                    <option key={n} value={n}>
                      {n} dias
                    </option>
                  ))}
                </SelectNativo>
              </label>
            }
          >
            {d.carregandoRegistros ? (
              <p className="texto-small text-muted-foreground">Carregando pendências…</p>
            ) : (
              <ListaRadar itens={radar} />
            )}
          </Bloco>

          <Bloco
            titulo="Alerta de repique"
            descricao="SKUs sem novo pedido há mais de 60 ou 90 dias: aborde o cliente antes de o estoque dele acabar."
          >
            <ListaRepiques itens={repiques.slice(0, 20)} />
          </Bloco>

          <section className="flex flex-col gap-3">
            <h2 className="texto-h3">
              Carteira por marca ({filtradas.length.toLocaleString("pt-BR")})
            </h2>
            {d.carregando ? (
              <p className="texto-small text-muted-foreground">Carregando a carteira…</p>
            ) : filtradas.length === 0 ? (
              <EstadoVazio
                titulo="Nenhuma marca encontrada"
                texto="Ajuste a busca ou o representante, ou cadastre um cliente na aba Clientes."
              />
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {filtradas.slice(0, limite).map((b) => (
                    <CartaoConta key={b.key} conta={b} />
                  ))}
                </div>
                {filtradas.length > limite ? (
                  <Button
                    variant="outline"
                    className="self-center"
                    onClick={() => setLimite((l) => l + PAGINA)}
                  >
                    Mostrar mais marcas ({filtradas.length - limite} restantes)
                  </Button>
                ) : null}
              </>
            )}
          </section>
        </>
      ) : null}

      {aba === "funil" ? (
        <PainelFunil requests={requests} aprovacoes={d.aprovacoes} orcamentos={d.orcamentos} />
      ) : null}

      {aba === "financeiro" ? (
        <>
          <div className="flex justify-end">{seletorPeriodo}</div>
          <ResumoFaturamento requests={requests} desde={desde} />
          <Bloco
            titulo="Curva ABC das contas"
            descricao="Classe A até 80% do faturamento sem IPI acumulado, B até 95%, C o restante."
          >
            <TabelaAbc contas={filtradas} desde={desde} />
          </Bloco>
          <Bloco
            titulo="Carteira e comissões por representante"
            descricao="Comissão prevista = subtotal sem IPI × % do cliente (ou a padrão do representante). Meta: vendas sem IPI do mês corrente."
          >
            <TabelaCarteira
              contas={filtradas}
              representantes={d.representantes}
              orcamentos={d.orcamentos}
              desde={desde}
            />
          </Bloco>
          <Bloco
            titulo="Preço do último pedido × custo industrial"
            descricao="Custo unitário do orçamento salvo do item (ou do mesmo produto). Orçamento com mais de 90 dias: recalcule antes do repique."
          >
            <TabelaPrecoCusto contas={filtradas} orcamentos={d.orcamentos} />
          </Bloco>
        </>
      ) : null}

      {aba === "clientes" ? (
        <Bloco
          titulo="Clientes"
          descricao="Mesmo cadastro de Cadastros › Clientes e das S.O.D. Novos clientes também podem ser criados na S.O.D."
        >
          <TelaClientes />
        </Bloco>
      ) : null}

      {aba === "metricas" ? (
        <>
          <div className="flex justify-end">{seletorPeriodo}</div>
          <PainelMetricas requests={requests} orcamentos={d.orcamentos} desde={desde} />
        </>
      ) : null}
    </Pagina>
  );
}

function CartaoConta({ conta: b }: { conta: Conta }) {
  const cnpjs = Math.max(b.clientes.length, b.cnpjDigits.length);
  return (
    <Link
      to="/$modulo/$secao/$id"
      params={{ modulo: "comercial", secao: "contas", id: b.key }}
      className="group flex min-w-0 flex-col gap-3 rounded-md border border-border bg-card p-4 text-foreground no-underline fluido hover:border-primary"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="truncate texto-h3 group-hover:text-primary">{b.name}</span>
          <span className="truncate texto-small text-muted-foreground">
            {b.representante ? `Rep. ${b.representante}` : "Sem representante"} · {cnpjs}{" "}
            {cnpjs === 1 ? "CNPJ" : "CNPJs"}
          </span>
        </div>
        {b.f8Pendentes > 0 ? (
          <Selo tom="laranja" className="shrink-0">
            <AlertTriangle aria-hidden className="mr-1 size-3" />
            Arte pendente
          </Selo>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Selo>{b.sods} S.O.D.</Selo>
        <Selo>
          {b.f8s} {b.f8s === 1 ? "F8" : "F8s"}
        </Selo>
        <Selo tom="verde">
          {b.pedidos} {b.pedidos === 1 ? "pedido" : "pedidos"}
        </Selo>
        {b.alertas.length ? <Selo tom="laranja">Alerta operacional</Selo> : null}
      </div>
      <span className="border-t border-border pt-2 texto-small text-muted-foreground">
        Última movimentação:{" "}
        <span className="text-foreground">
          {b.ultimaMov ? formatarData(b.ultimaMov) : "sem registros"}
        </span>
        {b.subtotalSemIpi > 0 ? ` · ${brl(b.subtotalSemIpi)} em pedidos` : ""}
      </span>
    </Link>
  );
}
