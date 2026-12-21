import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Plus,
  ScanLine,
  Search,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { DialogoConfirmar, DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Field } from "@/components/ds/Field";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { useAcesso } from "@/lib/acesso";
import { exigirBanco, mensagemErro, textoErro } from "@/lib/gravacao";
import { logAudit } from "@/lib/s2/auditoria";
import {
  useMotoristas,
  useRecarregarS2,
  useSolicitacoesEntrega,
  useVeiculos,
} from "@/lib/s2/dados";
import {
  MESES,
  STATUS_EM_ROTA,
  WEEKDAYS,
  acharPorNf,
  cidadeUf,
  diasDoCalendario,
  filtrarMontagem,
  formatDate,
  hojeZero,
  noPeriodo,
  nomeMes,
  porDia,
  rotuloVeiculo,
  selLabel,
  statusLabel,
  toIso,
  type DateSel,
  type SolicitacaoEntrega,
} from "@/lib/s2/logistica";
import type { PropsTela } from "@/telas/registro";
import { cn } from "@/lib/utils";
import { CartaoEntrega, Info, SeloStatusEntrega } from "./comum";

/**
 * Porte de S2 /logistica (index): painel das NFs liberadas para a Logística,
 * próximos dias ou calendário mensal, bipe de NF para colocar em rota,
 * detalhes, edição e exclusão.
 */
export default function TelaLogistica({ modulo, secao }: PropsTela) {
  const { data: solicitacoes = [], isLoading } = useSolicitacoesEntrega();
  const { data: motoristas = [] } = useMotoristas();
  const { data: veiculos = [] } = useVeiculos();
  const { eAdmin } = useAcesso();
  const recarregar = useRecarregarS2();
  const navigate = useNavigate();

  const [busca, setBusca] = useState("");
  const [view, setView] = useState<"proximos" | "calendario">("proximos");
  const [dateSel, setDateSel] = useState<DateSel>({ kind: "next7" });
  const [datasAbertas, setDatasAbertas] = useState(false);
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [cursor, setCursor] = useState(() => {
    const d = hojeZero();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(null);
  const [detalhe, setDetalhe] = useState<SolicitacaoEntrega | null>(null);
  const [excluindo, setExcluindo] = useState<SolicitacaoEntrega | null>(null);
  const [bip, setBip] = useState("");
  const [rota, setRota] = useState<SolicitacaoEntrega | null>(null);
  const [motorista, setMotorista] = useState("");
  const [veiculo, setVeiculo] = useState("");
  const [salvandoRota, setSalvandoRota] = useState(false);

  const filtradas = useMemo(() => filtrarMontagem(solicitacoes, busca), [solicitacoes, busca]);
  const proximos = useMemo(() => noPeriodo(filtradas, dateSel), [filtradas, dateSel]);
  const mapaDias = useMemo(() => porDia(filtradas), [filtradas]);
  const dias = useMemo(() => diasDoCalendario(cursor), [cursor]);
  const hojeIso = toIso(hojeZero());

  function escolher(sel: DateSel) {
    setDateSel(sel);
    setView("proximos");
    setDatasAbertas(false);
  }

  function editar(s: SolicitacaoEntrega) {
    void navigate({
      to: "/$modulo/$secao/$id",
      params: { modulo: "expedicao", secao: "entregas", id: s.id },
    });
  }

  /** Localiza a NF bipada/digitada e abre a atribuição de motorista e veículo. */
  function biparNf() {
    const nf = bip.trim();
    if (!nf) return;
    const achado = acharPorNf(solicitacoes, nf);
    if (!achado) return void toast.error(`Nenhuma entrega encontrada para a NF ${nf}.`);
    setMotorista(achado.driver_name ?? "");
    setVeiculo(achado.vehicle_name ?? "");
    setRota(achado);
    setBip("");
  }

  async function colocarEmRota() {
    if (!rota) return;
    if (!motorista || !veiculo) return void toast.error("Selecione o motorista e o veículo.");
    setSalvandoRota(true);
    try {
      const { error } = await exigirBanco()
        .from("delivery_requests")
        .update({
          driver_name: motorista,
          vehicle_name: veiculo,
          status: STATUS_EM_ROTA,
          route_created_at: new Date().toISOString(),
        })
        .eq("id", rota.id);
      if (error) return void toast.error(mensagemErro(error));
      await logAudit(
        "EDITOU",
        `Entrega: ${rota.client_name}`,
        `Em rota · NF ${rota.invoice_number ?? "—"} · ${veiculo} · ${motorista}`,
      );
      await recarregar();
      toast.success("Entrega colocada em rota.");
      setRota(null);
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvandoRota(false);
    }
  }

  async function excluir() {
    const s = excluindo;
    setExcluindo(null);
    if (!s) return;
    try {
      const { error } = await exigirBanco().from("delivery_requests").delete().eq("id", s.id);
      if (error) return void toast.error(mensagemErro(error));
      await recarregar();
      await logAudit(
        "EXCLUIU",
        `Entrega: ${s.client_name}`,
        [s.order_code && `Pedido ${s.order_code}`, s.invoice_number && `NF ${s.invoice_number}`]
          .filter(Boolean)
          .join(" · ") || "Solicitação de entrega removida.",
      );
      toast.success("Solicitação excluída.");
    } catch (e) {
      toast.error(textoErro(e));
    }
  }

  const propsCartao = {
    podeEditar: true,
    podeExcluir: eAdmin,
    onVer: setDetalhe,
    onEditar: editar,
    onExcluir: setExcluindo,
  };

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo="Logística"
      descricao="Gestão e agendamento de solicitações de entrega de materiais"
      acoes={
        <>
          <Button
            variant="outline"
            onClick={() =>
              void navigate({
                to: "/$modulo/$secao/$id",
                params: { modulo: "expedicao", secao: secao.slug, id: "nova" },
              })
            }
          >
            <Plus aria-hidden /> Nova solicitação
          </Button>
          <Button
            variant="destaque"
            onClick={() =>
              void navigate({
                to: "/$modulo/$secao",
                params: { modulo: "expedicao", secao: "rotas" },
              })
            }
          >
            <Truck aria-hidden /> Fazer rota de entrega
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-border bg-card p-1">
            <AbaPilula
              ativo={view === "proximos"}
              onClick={() => {
                setView("proximos");
                setDatasAbertas((v) => !v);
              }}
            >
              <ListChecks aria-hidden className="size-icone-sm" /> Selecionar datas
            </AbaPilula>
            <AbaPilula ativo={view === "calendario"} onClick={() => setView("calendario")}>
              <CalendarDays aria-hidden className="size-icone-sm" /> Calendário mensal
            </AbaPilula>
          </div>
          <span className="rounded-full bg-primary px-3 py-1 texto-small text-primary-foreground">
            Liberado para Logística
          </span>
        </div>

        {datasAbertas ? (
          <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4">
            <p className="texto-rotulo text-muted-foreground">Atalhos rápidos</p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { kind: "next7", label: "Próximos 7 dias" },
                  { kind: "today", label: "Hoje" },
                  { kind: "tomorrow", label: "Amanhã" },
                ] as const
              ).map((o) => (
                <AbaPilula
                  key={o.kind}
                  pequena
                  ativo={dateSel.kind === o.kind}
                  onClick={() => escolher({ kind: o.kind })}
                >
                  {o.label}
                </AbaPilula>
              ))}
            </div>
            <p className="texto-rotulo text-muted-foreground">Dias da semana</p>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((w) => (
                <AbaPilula
                  key={w.idx}
                  pequena
                  ativo={dateSel.kind === "weekday" && dateSel.idx === w.idx}
                  onClick={() => escolher({ kind: "weekday", idx: w.idx })}
                >
                  {w.label}
                </AbaPilula>
              ))}
            </div>
            <p className="texto-rotulo text-muted-foreground">Dia ou período específico</p>
            <div className="flex flex-wrap items-end gap-2">
              <Field id="log-de" rotulo="De">
                <Input type="date" value={de} onChange={(e) => setDe(e.target.value)} />
              </Field>
              <Field id="log-ate" rotulo="Até">
                <Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
              </Field>
              <Button
                variant="outline"
                disabled={!de}
                onClick={() => escolher({ kind: "range", from: de, to: ate || de })}
              >
                Aplicar período
              </Button>
            </div>
          </div>
        ) : null}

        <label className="relative w-full lg:max-w-2xl">
          <span className="sr-only">Buscar</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
          />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por Cliente, pedido, NF, Nome fantasia ou Cidade"
            className="pl-9"
          />
        </label>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            biparNf();
          }}
          className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-3"
        >
          <ScanLine aria-hidden className="size-icone-sm text-muted-foreground" />
          <label className="w-full sm:w-96">
            <span className="sr-only">Número da NF</span>
            <Input
              value={bip}
              onChange={(e) => setBip(e.target.value)}
              placeholder="Bipe ou digite o número da NF para colocar em rota"
            />
          </label>
          <Button type="submit">Localizar NF</Button>
        </form>

        {view === "proximos" ? (
          <>
            <p className="texto-small text-muted-foreground">
              {dateSel.kind === "next7"
                ? "Exibindo entregas agendadas para os próximos 7 dias"
                : `Exibindo entregas de ${selLabel(dateSel)}`}
            </p>
            {isLoading ? (
              <p className="texto-small text-muted-foreground">Carregando…</p>
            ) : proximos.length === 0 ? (
              <div className="rounded-md border border-border bg-card">
                <EstadoVazio
                  titulo={`Nenhuma entrega agendada para ${dateSel.kind === "next7" ? "os próximos 7 dias" : selLabel(dateSel)}.`}
                />
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {proximos.map((s) => (
                  <CartaoEntrega key={s.id} s={s} {...propsCartao} />
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="rounded-md border border-border bg-card p-4">
            <div className="mb-4 flex items-center justify-between">
              <Button
                variant="outline"
                size="icon"
                aria-label="Mês anterior"
                onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <p className="peso-titulo">
                {MESES[cursor.getMonth()]} de {cursor.getFullYear()}
              </p>
              <Button
                variant="outline"
                size="icon"
                aria-label="Próximo mês"
                onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
              >
                <ChevronRight aria-hidden />
              </Button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center texto-rotulo text-muted-foreground">
              {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {dias.map((d) => {
                const iso = toIso(d);
                const itens = mapaDias.get(iso) ?? [];
                const outroMes = d.getMonth() !== cursor.getMonth();
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => itens.length && setDiaSelecionado(iso)}
                    className={cn(
                      "min-h-20 rounded-sm border p-1.5 text-left fluido",
                      outroMes
                        ? "border-border bg-muted text-muted-foreground"
                        : "border-border bg-card",
                      itens.length ? "hover:bg-muted" : "cursor-default",
                      iso === hojeIso && "border-ring",
                    )}
                  >
                    <span className="texto-small peso-titulo">{d.getDate()}</span>
                    <span className="mt-1 flex flex-col gap-0.5">
                      {itens.slice(0, 2).map((s) => (
                        <span
                          key={s.id}
                          className="block truncate rounded-sm bg-accent px-1 texto-small text-accent-foreground"
                        >
                          {s.client_name}
                        </span>
                      ))}
                      {itens.length > 2 ? (
                        <span className="texto-small text-muted-foreground">
                          +{itens.length - 2} entrega(s)
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <Dialog open={!!diaSelecionado} onOpenChange={(o) => !o && setDiaSelecionado(null)}>
        <DialogContent className="max-h-[90vh] w-[min(94vw,48rem)] overflow-y-auto p-6">
          <DialogTitle className="texto-h3">
            Entregas de {diaSelecionado ? formatDate(diaSelecionado) : ""}
          </DialogTitle>
          <DialogDescription className="mb-4 text-muted-foreground">
            Solicitações programadas para esta data de entrega.
          </DialogDescription>
          <div className="grid gap-4 sm:grid-cols-2">
            {(diaSelecionado ? (mapaDias.get(diaSelecionado) ?? []) : []).map((s) => (
              <CartaoEntrega key={s.id} s={s} {...propsCartao} />
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <DetalheSolicitacao s={detalhe} aoFechar={() => setDetalhe(null)} aoEditar={editar} />

      <DialogoFormulario
        aberto={!!rota}
        aoFechar={() => setRota(null)}
        titulo="Colocar entrega em rota"
        descricao={`${rota?.client_name ?? ""} · NF ${rota?.invoice_number ?? "—"}`}
        rotuloSalvar="Colocar em rota"
        salvando={salvandoRota}
        aoSalvar={colocarEmRota}
      >
        <div className="grid gap-4">
          <Field id="rota-motorista" rotulo="Motorista *">
            <SelectNativo value={motorista} onChange={(e) => setMotorista(e.target.value)}>
              <option value="">Selecione o motorista</option>
              {motoristas
                .filter((m) => m.active)
                .map((m) => (
                  <option key={m.id} value={m.name}>
                    {m.name}
                  </option>
                ))}
            </SelectNativo>
          </Field>
          <Field id="rota-veiculo" rotulo="Veículo *">
            <SelectNativo value={veiculo} onChange={(e) => setVeiculo(e.target.value)}>
              <option value="">Selecione o veículo</option>
              {veiculos
                .filter((v) => v.active)
                .map((v) => (
                  <option key={v.id} value={rotuloVeiculo(v)}>
                    {rotuloVeiculo(v)}
                  </option>
                ))}
            </SelectNativo>
          </Field>
        </div>
      </DialogoFormulario>

      <DialogoConfirmar
        aberto={!!excluindo}
        aoFechar={() => setExcluindo(null)}
        titulo="Tem certeza que deseja excluir esta solicitação de entrega?"
        texto={
          excluindo
            ? `Cliente: ${excluindo.client_name}${excluindo.order_code ? ` · Pedido: ${excluindo.order_code}` : ""}${
                excluindo.invoice_number ? ` · NF: ${excluindo.invoice_number}` : ""
              }${excluindo.delivery_date ? ` · Entrega: ${formatDate(excluindo.delivery_date)}` : ""}`
            : ""
        }
        rotulo="Excluir"
        aoConfirmar={excluir}
      />
    </Pagina>
  );
}

function AbaPilula({
  ativo,
  onClick,
  pequena,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  pequena?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 rounded-full fluido",
        pequena ? "px-3 py-1.5 texto-small" : "px-4 py-2 texto-small peso-medio",
        ativo ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

/** Diálogo "Detalhes da solicitação" (S2). */
export function DetalheSolicitacao({
  s,
  aoFechar,
  aoEditar,
}: {
  s: SolicitacaoEntrega | null;
  aoFechar: () => void;
  aoEditar?: (s: SolicitacaoEntrega) => void;
}) {
  return (
    <Dialog open={!!s} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent className="max-h-[90vh] w-[min(94vw,40rem)] overflow-y-auto p-6">
        <DialogTitle className="texto-h3">Detalhes da solicitação</DialogTitle>
        <DialogDescription className="mb-4 text-muted-foreground">
          {s?.client_name}
        </DialogDescription>
        {s ? (
          <div className="flex flex-col gap-5">
            <div>
              <SeloStatusEntrega status={s.status} />
            </div>
            <section className="grid gap-3 sm:grid-cols-2">
              <Info rotulo="Segmento da carga" valor={s.cargo_segment} />
              <Info rotulo="Status" valor={statusLabel(s.status)} />
              <Info rotulo="Nº do pedido" valor={s.order_code} />
              <Info rotulo="Nota fiscal" valor={s.invoice_number} />
              <Info rotulo="Volumes" valor={s.volumes != null ? String(s.volumes) : null} />
              <Info rotulo="Transportadora" valor={s.carrier} />
            </section>
            <section className="grid gap-3 sm:grid-cols-2">
              <Info rotulo="Endereço de entrega" valor={s.address} />
              <Info rotulo="Cidade / UF" valor={cidadeUf(s)} />
              <Info rotulo="Contato" valor={s.contact} />
              <Info rotulo="Telefone" valor={s.phone} />
            </section>
            <section className="grid gap-3 sm:grid-cols-2">
              <Info
                rotulo="Data de entrega"
                valor={s.delivery_date ? formatDate(s.delivery_date) : null}
              />
              <Info rotulo="Horário / turno" valor={s.delivery_window} />
              <Info rotulo="Mês" valor={s.mes ? nomeMes(s.mes) : null} />
              <Info
                rotulo="Semana do ano"
                valor={s.semana_do_ano ? `Semana ${s.semana_do_ano}` : null}
              />
            </section>
            {s.notes ? <Info rotulo="Observações logísticas" valor={s.notes} /> : null}
          </div>
        ) : null}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={aoFechar}>
            Fechar
          </Button>
          {aoEditar && s ? (
            <Button
              onClick={() => {
                aoFechar();
                aoEditar(s);
              }}
            >
              Editar
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
