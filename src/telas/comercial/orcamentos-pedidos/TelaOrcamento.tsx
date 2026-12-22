import { useEffect, useMemo, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  FileDown,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardDescricao, CardTitulo } from "@/components/ds/Card";
import { DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Field } from "@/components/ds/Field";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { CampoNumero, fmt } from "@/components/orcamento/CampoNumero";
import { Linha } from "@/components/orcamento/TelaCadastroOrcamento";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import { textoErro } from "@/lib/gravacao";
import {
  avisos as avisosDe,
  cabeNaMaquina,
  calcularMarkup,
  ETAPAS_MAQUINA,
  manual,
  ITENS_CUSTO,
  n,
  recalcularOrcamento,
  ROTULOS,
  simularQuantidade,
  TINTAS,
  totais as totaisDe,
  type ContextoPrecos,
  type Ficha,
  type Markup,
} from "@/lib/orcamento/motor";
import { contextoDe, ehPapelPorKg, usePrecos, type Precos } from "@/lib/orcamento/precos";
import {
  carregarOrcamento,
  ROTULO_SITUACAO,
  salvarOrcamento,
  SITUACOES,
  type EntradasOrcamento,
  type Situacao,
} from "@/lib/orcamento/salvo";
import {
  componentesDoItem,
  quantidadesDoItem,
  type ComponenteOrcamento,
} from "@/lib/orcamento/sod";
import type { TipoPdf } from "@/lib/orcamento/pdf";
import { MODO_PREVIA } from "@/lib/previa";
import { getRequestFn } from "@/lib/s1/requests.functions";
import type { PackagingRequest, RequestItem } from "@/lib/s1/requests";
import { cn } from "@/lib/utils";
import type { PropsDetalhe } from "@/telas/registro";
import { nomeDoItem } from "./carteira";
import { SOD_EXEMPLO } from "./orcamento-exemplo";

/**
 * Orçamento de um item da S.O.D. (D-035): /comercial/orcamentos/<id da S.O.D.>?item=<item>.
 * O cálculo é o do sistema de orçamentos da gráfica (src/lib/orcamento/motor.ts),
 * com os preços de Cadastros › Orçamentos.
 */
export default function TelaOrcamento({ modulo, id }: PropsDetalhe) {
  const busca = useRouterState({ select: (s) => s.location.search as Record<string, unknown> });
  const itemId = String(busca["item"] ?? "");
  const precos = usePrecos();
  const req = useQuery({
    queryKey: ["requests", id],
    queryFn: async (): Promise<PackagingRequest> =>
      MODO_PREVIA ? SOD_EXEMPLO : ((await getRequestFn({ data: { id } })) as PackagingRequest),
  });
  const salvo = useQuery({
    queryKey: ["orcamento", id, itemId],
    queryFn: () => carregarOrcamento(id, itemId),
    enabled: !!itemId,
  });
  const voltar = (
    <Button asChild variant="outline">
      <Link to="/$modulo/$secao" params={{ modulo: "comercial", secao: "orcamentos" }}>
        <ArrowLeft aria-hidden />
        Voltar para orçamentos
      </Link>
    </Button>
  );
  const item =
    req.data?.items.find((x) => x.itemId === itemId) ??
    (req.data && !itemId ? req.data.items[0] : undefined);

  if (precos.isLoading || req.isLoading || salvo.isLoading)
    return (
      <Pagina
        modulo={modulo}
        sobretitulo="Comercial · Orçamentos"
        titulo="Orçamento"
        descricao="Carregando…"
      />
    );
  if (precos.isError || req.isError || salvo.isError || !req.data || !item || !precos.data)
    return (
      <Pagina modulo={modulo} sobretitulo="Comercial · Orçamentos" titulo="Orçamento">
        <EstadoVazio
          titulo={
            !item && req.data
              ? "Item não encontrado nesta S.O.D."
              : "Não foi possível abrir o orçamento"
          }
          texto={
            precos.isError
              ? "Os preços do orçamento não carregaram. Confira Cadastros › Orçamentos."
              : "A S.O.D. ou o item pode ter sido removido."
          }
          acao={voltar}
        />
      </Pagina>
    );
  return (
    <Editor
      key={`${id}:${item.itemId}:${salvo.data?.updated_at ?? "novo"}`}
      modulo={modulo}
      req={req.data}
      item={item}
      precos={precos.data}
      salvo={salvo.data ?? null}
      voltar={voltar}
    />
  );
}

type Salvo = Awaited<ReturnType<typeof carregarOrcamento>>;

function entradasIniciais(item: RequestItem, precos: Precos, salvo: Salvo): EntradasOrcamento {
  if (salvo?.entradas?.versao === 1) return salvo.entradas;
  const qs = quantidadesDoItem(item);
  return {
    versao: 1,
    componentes: componentesDoItem(item, precos.substratos),
    quantidade: qs[0] ?? 0,
    outras_quantidades: qs.slice(1),
    markup: structuredClone(precos.markupPadrao),
    preco_negociado: 0,
    observacoes: "",
  };
}

function Editor({
  modulo,
  req,
  item,
  precos,
  salvo,
  voltar,
}: {
  modulo: PropsDetalhe["modulo"];
  req: PackagingRequest;
  item: RequestItem;
  precos: Precos;
  salvo: Salvo;
  voltar: React.ReactNode;
}) {
  const qc = useQueryClient();
  const ctx = useMemo(() => contextoDe(precos), [precos]);
  const [e, setE] = useState<EntradasOrcamento>(() => {
    const ini = entradasIniciais(item, precos, salvo);
    recalcularOrcamento(
      ini.componentes.map((c) => c.ficha),
      ctx,
      ini.quantidade,
      null,
    );
    return ini;
  });
  const [ativo, setAtivo] = useState(0);
  const [situacao, setSituacao] = useState<Situacao>(salvo?.situacao ?? "rascunho");
  const [motivo, setMotivo] = useState(salvo?.motivo_perda ?? "");
  const [versao, setVersao] = useState<string | null>(salvo?.updated_at ?? null);
  const [numero, setNumero] = useState<number | null>(salvo?.numero ?? null);
  const [sujo, setSujo] = useState(!salvo);
  const [salvando, setSalvando] = useState(false);
  const [mkAberto, setMkAberto] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);

  useEffect(() => {
    const aviso = (ev: BeforeUnloadEvent) => {
      if (sujo) ev.preventDefault();
    };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [sujo]);

  const fichas = e.componentes.map((c) => c.ficha);
  const mk = calcularMarkup(e.markup);
  const t = totaisDe(fichas, mk.fator, e.quantidade);
  const outras = [...new Set(e.outras_quantidades.filter((q) => q > 0 && q !== e.quantidade))].sort(
    (a, b) => a - b,
  );
  const tabelaQtd = [t, ...outras.map((q) => simularQuantidade(fichas, ctx, q, mk.fator))].sort(
    (a, b) => a.quantidade - b.quantidade,
  );
  const avisos = [
    ...(e.quantidade ? [] : ["Informe a quantidade do orçamento."]),
    ...e.componentes.flatMap((c) => avisosDe(c.ficha, ctx, e.componentes.length > 1 ? c.nome : "")),
    ...(mk.fator ? [] : ["Fator de mark-up zerado: confira o mark-up."]),
  ];

  /** Altera campos e recalcula só o que depende deles. */
  function mudar(i: number | null, campos: Ficha, extra?: Partial<EntradasOrcamento>) {
    setE((atual) => {
      const novo: EntradasOrcamento = structuredClone({ ...atual, ...extra });
      const alterados = novo.componentes.map(() => [] as string[]);
      if (i !== null) {
        Object.assign(novo.componentes[i]!.ficha, campos);
        alterados[i] = Object.keys(campos);
        aplicarRegras(novo.componentes[i]!.ficha, Object.keys(campos), precos);
      }
      recalcularOrcamento(
        novo.componentes.map((c) => c.ficha),
        ctx,
        novo.quantidade,
        alterados,
      );
      return novo;
    });
    setSujo(true);
  }

  function ajuste() {
    setE((atual) => {
      const novo = structuredClone(atual);
      recalcularOrcamento(
        novo.componentes.map((c) => c.ficha),
        ctx,
        novo.quantidade,
        null,
      );
      return novo;
    });
    setSujo(true);
    toast.success("Orçamento recalculado com os preços atuais do cadastro.");
  }

  async function salvar() {
    if (!e.quantidade) return void toast.error("Informe a quantidade antes de salvar.");
    if (situacao === "perdido" && !motivo.trim())
      return void toast.error("Informe o motivo da perda.");
    setSalvando(true);
    try {
      const r = await salvarOrcamento({
        requestId: req.id,
        itemId: item.itemId,
        entradas: e,
        resultados: [t, ...tabelaQtd.filter((x) => x.quantidade !== t.quantidade)],
        situacao,
        motivoPerda: motivo.trim() || null,
        versaoLida: versao,
      });
      setVersao(r.updated_at);
      setNumero(r.numero);
      setSujo(false);
      toast.success(`Orçamento ${r.numero} salvo.`);
      void qc.invalidateQueries({ queryKey: ["orcamentos-lista"] });
    } catch (err) {
      toast.error(
        err instanceof Error && !/^Não foi possível/.test(err.message)
          ? err.message
          : textoErro(err),
      );
    } finally {
      setSalvando(false);
    }
  }

  async function pdf(tipo: TipoPdf) {
    if (!e.quantidade) return void toast.error("Informe a quantidade antes de gerar o PDF.");
    setGerandoPdf(true);
    try {
      const { gerarPdfOrcamento } = await import("@/lib/orcamento/pdf");
      await gerarPdfOrcamento(
        {
          req,
          item,
          nomeItem: nomeDoItem(item),
          entradas: e,
          totais: t,
          tabelaQtd,
          numero,
          materiais: precos.materiais,
          equipamentos: precos.equipamentos,
          avisos,
        },
        tipo,
      );
      if (sujo) toast.info("PDF gerado. Lembre de salvar o orçamento para guardar estes valores.");
    } catch (err) {
      toast.error(textoErro(err));
    } finally {
      setGerandoPdf(false);
    }
  }

  const comp = e.componentes[ativo] ?? e.componentes[0]!;
  const cliente = req.client?.nomeFantasia || req.client?.name || "Cliente";

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={`Comercial · Orçamentos${numero ? ` · Nº ${numero}` : " · Novo"}`}
      titulo={nomeDoItem(item)}
      descricao={`${cliente} · S.O.D. ${req.id}`}
      acoes={
        <div className="flex flex-wrap items-center gap-2">
          {voltar}
          <Button
            variant="outline"
            onClick={ajuste}
            title="Recalcula tudo com os preços atuais de Cadastros › Orçamentos"
          >
            <RefreshCw aria-hidden />
            Recalcular preços
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={gerandoPdf}>
                <FileDown aria-hidden />
                {gerandoPdf ? "Gerando PDF…" : "Gerar PDF"}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void pdf("cliente")}>
                Proposta para o cliente
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void pdf("interno")}>
                Relatório interno (com custos e margem)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="destaque" onClick={salvar} disabled={salvando}>
            <Save aria-hidden />
            {salvando ? "Salvando…" : "Salvar orçamento"}
          </Button>
        </div>
      }
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="gap-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field id="orc-qtd" rotulo="Quantidade *" ajuda="Unidades do produto.">
                <CampoNumero
                  inteiro
                  valor={e.quantidade}
                  aoMudar={(v) => mudar(null, {}, { quantidade: v })}
                />
              </Field>
              <Field id="orc-sit" rotulo="Situação">
                <SelectNativo
                  value={situacao}
                  onChange={(ev) => {
                    setSituacao(ev.target.value as Situacao);
                    setSujo(true);
                  }}
                >
                  {SITUACOES.map((s) => (
                    <option key={s} value={s}>
                      {ROTULO_SITUACAO[s]}
                    </option>
                  ))}
                </SelectNativo>
              </Field>
              {situacao === "perdido" ? (
                <Field id="orc-motivo" rotulo="Motivo da perda *">
                  <Input
                    value={motivo}
                    onChange={(ev) => {
                      setMotivo(ev.target.value);
                      setSujo(true);
                    }}
                  />
                </Field>
              ) : (
                <div className="flex items-end texto-small text-muted-foreground">
                  {sujo
                    ? "Alterações não salvas."
                    : numero
                      ? `Salvo como orçamento nº ${numero}.`
                      : ""}
                </div>
              )}
            </div>
            {item.observations ? (
              <p className="texto-small text-muted-foreground">
                Observações da S.O.D.: {item.observations}
              </p>
            ) : null}
          </Card>

          <div
            role="tablist"
            aria-label="Componentes"
            className="flex flex-wrap items-center gap-2"
          >
            {e.componentes.map((c, i) => (
              <Button
                key={c.id}
                role="tab"
                aria-selected={i === ativo}
                variant={i === ativo ? "primary" : "outline"}
                onClick={() => setAtivo(i)}
              >
                {c.nome}
              </Button>
            ))}
            <Button
              variant="ghost"
              onClick={() => {
                mudar(
                  null,
                  {},
                  {
                    componentes: [
                      ...e.componentes,
                      {
                        id: crypto.randomUUID(),
                        nome: `Componente ${e.componentes.length + 1}`,
                        ficha: structuredClone(comp.ficha),
                      },
                    ],
                  },
                );
                setAtivo(e.componentes.length);
              }}
            >
              <Plus aria-hidden />
              Componente
            </Button>
          </div>

          <EditorComponente
            key={comp.id}
            comp={comp}
            precos={precos}
            podeRemover={e.componentes.length > 1}
            aoMudar={(campos) => mudar(ativo, campos)}
            aoRenomear={(nome) =>
              mudar(
                null,
                {},
                { componentes: e.componentes.map((c, i) => (i === ativo ? { ...c, nome } : c)) },
              )
            }
            aoRemover={() => {
              mudar(null, {}, { componentes: e.componentes.filter((_, i) => i !== ativo) });
              setAtivo(0);
            }}
          />

          <Card>
            <Field id="orc-obs" rotulo="Observações do orçamento">
              <Textarea
                value={e.observacoes}
                onChange={(ev) => {
                  setE({ ...e, observacoes: ev.target.value });
                  setSujo(true);
                }}
              />
            </Field>
          </Card>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-6" aria-label="Preço do orçamento">
          <Card className="gap-1">
            <span className="texto-small text-muted-foreground">Preço unitário</span>
            <span className="texto-h1 tabular-nums">R$ {fmt(t.unitario, 4)}</span>
            <div className="mt-2 flex flex-col gap-1 border-t border-border pt-3">
              <Linha rotulo="Total de venda" valor={fmt(t.total)} forte />
              <Linha rotulo="Preço por milheiro" valor={fmt(t.milheiro)} />
              <Linha rotulo="Custo industrial" valor={fmt(t.custo)} />
              <Linha rotulo="Fator (mark-up)" valor={fmt(t.fator)} />
              {e.preco_negociado ? (
                <Linha rotulo="Preço negociado (unit.)" valor={fmt(e.preco_negociado, 4)} />
              ) : null}
            </div>
            <Button variant="outline" className="mt-3" onClick={() => setMkAberto(true)}>
              <Calculator aria-hidden />
              Mark-up e preço negociado
            </Button>
          </Card>

          {avisos.length ? (
            <Card className="gap-2 border-destaque" role="status">
              <span className="flex items-center gap-2 peso-titulo texto-body">
                <AlertTriangle aria-hidden className="size-icone-sm text-destaque" />
                Confira antes de enviar
              </span>
              <ul className="ml-5 list-disc texto-small text-muted-foreground">
                {avisos.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </Card>
          ) : null}

          <Card className="gap-2">
            <CardTitulo>Composição do custo</CardTitulo>
            <Composicao fichas={fichas} />
          </Card>

          <Card className="gap-2">
            <CardTitulo>Várias quantidades</CardTitulo>
            <CardDescricao>
              O mesmo produto em outras quantidades, com o mesmo mark-up.
            </CardDescricao>
            <NovaQuantidade
              aoAdicionar={(qs) =>
                mudar(
                  null,
                  {},
                  { outras_quantidades: [...new Set([...e.outras_quantidades, ...qs])] },
                )
              }
            />
            <table className="w-full texto-small tabular-nums">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-1 font-normal">Qtde.</th>
                  <th className="py-1 text-right font-normal">Total</th>
                  <th className="py-1 text-right font-normal">Unit.</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {tabelaQtd.map((r) => {
                  const principal = r.quantidade === e.quantidade;
                  return (
                    <tr
                      key={r.quantidade}
                      className={cn("border-t border-border", principal && "peso-titulo")}
                    >
                      <td className="py-1">
                        {fmt(r.quantidade, 0)}
                        {principal ? (
                          <span className="ml-1 text-muted-foreground">(atual)</span>
                        ) : null}
                      </td>
                      <td className="py-1 text-right">{fmt(r.total)}</td>
                      <td className="py-1 text-right">{fmt(r.unitario, 4)}</td>
                      <td className="py-1 text-right">
                        {principal ? null : (
                          <span className="flex justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Usar como quantidade principal"
                              onClick={() =>
                                mudar(
                                  null,
                                  {},
                                  {
                                    quantidade: r.quantidade,
                                    outras_quantidades: [
                                      ...e.outras_quantidades.filter((q) => q !== r.quantidade),
                                      e.quantidade,
                                    ],
                                  },
                                )
                              }
                            >
                              Usar
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Remover ${fmt(r.quantidade, 0)}`}
                              onClick={() =>
                                mudar(
                                  null,
                                  {},
                                  {
                                    outras_quantidades: e.outras_quantidades.filter(
                                      (q) => q !== r.quantidade,
                                    ),
                                  },
                                )
                              }
                            >
                              <Trash2 aria-hidden />
                            </Button>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </aside>
      </div>

      <DialogoMarkup
        aberto={mkAberto}
        inicial={e.markup}
        negociado={e.preco_negociado}
        custo={t.custo}
        quantidade={e.quantidade}
        aoFechar={() => setMkAberto(false)}
        aoAplicar={(markup, preco_negociado) => {
          mudar(null, {}, { markup, preco_negociado });
          setMkAberto(false);
        }}
      />
    </Pagina>
  );
}

/** Regras de preenchimento ao editar (como na tela original). */
function aplicarRegras(f: Ficha, campos: string[], precos: Precos) {
  if (campos.includes("SUBSTRATO_ID")) {
    const s = precos.substratos.find((x) => x.id === f.SUBSTRATO_ID);
    if (s) {
      f.PDS1 = s.nome;
      if (s.gramatura_g) f.A12 = s.gramatura_g;
      campos.push("A12");
    }
  }
  for (const [cod, pct, , ds] of TINTAS) {
    if (!campos.includes(cod)) continue;
    const m = precos.materiais.find((x) => x.tipo === "tinta" && x.codigo === String(f[cod] ?? ""));
    if (m) f[ds] = m.nome;
    if (!String(f[cod] ?? "").trim()) {
      f[ds] = "";
      f[pct] = 0;
    }
  }
  if (campos.includes("HS") && n(f.HS) !== 1)
    Object.assign(f, {
      H1A: 0,
      H1B: 0,
      H2A: 0,
      H2B: 0,
      H3A: 0,
      H3B: 0,
      H4A: 0,
      H4B: 0,
      VEZ: 0,
      DESCH: "",
    });
  if (campos.includes("HS") && n(f.HS) === 1 && !n(f.HT1)) f.HT1 = 1;
}

// ---------- campos de um componente ----------
function EditorComponente({
  comp,
  precos,
  podeRemover,
  aoMudar,
  aoRenomear,
  aoRemover,
}: {
  comp: ComponenteOrcamento;
  precos: Precos;
  podeRemover: boolean;
  aoMudar: (campos: Ficha) => void;
  aoRenomear: (nome: string) => void;
  aoRemover: () => void;
}) {
  const f = comp.ficha;
  const id = (c: string) => `f-${comp.id}-${c}`;
  const num = (
    c: string,
    rotulo: string,
    opc: { casas?: number; inteiro?: boolean; ajuda?: string; className?: string } = {},
  ) => (
    <Field id={id(c)} rotulo={rotulo} ajuda={opc.ajuda} className={opc.className}>
      <CampoNumero
        inteiro={opc.inteiro}
        casas={opc.casas}
        valor={f[c] ?? 0}
        aoMudar={(v) => aoMudar({ [c]: v })}
      />
    </Field>
  );
  const calc = (c: string, rotulo: string, casas = 2) => (
    <div className="flex flex-col gap-1">
      <span className="texto-rotulo text-muted-foreground">{rotulo}</span>
      <output
        htmlFor=""
        className="flex h-alvo-toque items-center justify-end rounded-md bg-muted px-3 texto-body peso-titulo tabular-nums"
      >
        {fmt(f[c], casas)}
      </output>
    </div>
  );
  const simNao = (c: string, rotulo: string) => (
    <Field id={id(c)} rotulo={rotulo}>
      <SelectNativo
        value={String(n(f[c]) || 2)}
        onChange={(ev) => aoMudar({ [c]: Number(ev.target.value) })}
      >
        <option value="1">Sim</option>
        <option value="2">Não</option>
      </SelectNativo>
    </Field>
  );
  const par = (a: string, b: string, rotulo: string, casas = 0) => (
    <Field id={id(a)} rotulo={rotulo}>
      <span className="flex items-center gap-2">
        <CampoNumero
          id={id(a)}
          casas={casas}
          inteiro={!casas}
          valor={f[a] ?? 0}
          aoMudar={(v) => aoMudar({ [a]: v })}
          aria-label={`${rotulo}: largura`}
        />
        <span className="text-muted-foreground">×</span>
        <CampoNumero
          casas={casas}
          inteiro={!casas}
          valor={f[b] ?? 0}
          aoMudar={(v) => aoMudar({ [b]: v })}
          aria-label={`${rotulo}: altura`}
        />
      </span>
    </Field>
  );
  const opcoes = (tipo: string) =>
    precos.materiais.filter(
      (m) => m.tipo === tipo && (m.ativo || m.codigo === f[tipo === "plastico" ? "TIPO" : "TIPO1"]),
    );
  const sel = (
    c: string,
    rotulo: string,
    lista: { valor: string; rotulo: string }[],
    vazio = "—",
  ) => (
    <Field id={id(c)} rotulo={rotulo}>
      <SelectNativo value={String(f[c] ?? "")} onChange={(ev) => aoMudar({ [c]: ev.target.value })}>
        <option value="">{vazio}</option>
        {lista.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.rotulo}
          </option>
        ))}
      </SelectNativo>
    </Field>
  );
  const pv = n(f.PV);
  const papeis = precos.substratos.filter(
    (s) => ehPapelPorKg(s) && (s.ativo !== false || s.id === f.SUBSTRATO_ID),
  );
  const tintas = precos.materiais.filter((m) => m.tipo === "tinta");
  const linhasTinta = Math.min(
    TINTAS.length,
    Math.max(1, TINTAS.reduce((u, [c], i) => (String(f[c] ?? "").trim() ? i : u), -1) + 2),
  );

  return (
    <div className="flex flex-col gap-4">
      <Card className="gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <Field id={id("nome")} rotulo="Nome do componente" className="min-w-48 flex-1">
            <Input value={comp.nome} onChange={(ev) => aoRenomear(ev.target.value)} />
          </Field>
          {podeRemover ? (
            <Button variant="ghost" onClick={aoRemover}>
              <Trash2 aria-hidden />
              Remover componente
            </Button>
          ) : null}
        </div>
        {f.APROVEITAMENTO ? (
          <p className="texto-small text-muted-foreground">
            Aproveitamento na ficha técnica: {String(f.APROVEITAMENTO)}
          </p>
        ) : null}
        <CardTitulo>Quantidades</CardTitulo>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {num("A05", "Cores", { inteiro: true, ajuda: "Frente + verso (4x4 = 8)." })}
          {num("A06", "Quebra (%)")}
          {num("LAMI", "Lâmina", { inteiro: true })}
          {num("A07", "Produtos por folha impressa", { inteiro: true })}
          {num("A07A", "Folhas impressas por folha inteira", { inteiro: true })}
          {calc("A08", "Folhas impressas", 0)}
          {calc("A09", "Folhas inteiras", 0)}
          {par("FC1", "FC2", "Formato da folha impressa (cm)")}
        </div>
      </Card>

      <MaquinasDoComponente comp={comp} precos={precos} aoMudar={aoMudar} />

      <Card className="gap-4">
        <CardTitulo>Papel</CardTitulo>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field id={id("SUBSTRATO_ID")} rotulo="Substrato" className="sm:col-span-2">
            <SelectNativo
              value={String(f.SUBSTRATO_ID ?? "")}
              onChange={(ev) => aoMudar({ SUBSTRATO_ID: ev.target.value })}
            >
              <option value="">
                {f.PDS1 && !f.SUBSTRATO_ID
                  ? `${String(f.PDS1)} (não cadastrado)`
                  : "Escolha o papel"}
              </option>
              {papeis.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome} — R$ {fmt(s.valor_unitario)}/kg
                </option>
              ))}
            </SelectNativo>
          </Field>
          {par("A11A", "A11B", "Formato da folha inteira (cm)")}
          {num("A12", "Gramatura (g/m²)", { inteiro: true })}
          {calc("A13", "Papel (R$)")}
        </div>
      </Card>

      <Card className="gap-4">
        <CardTitulo>Pré-impressão e impressão</CardTitulo>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {num("A14", "Acerto de máquina (R$)")}
          {num("A15", "Composição (R$)")}
          {num("A16", "Fotolito (R$)")}
          {num("A18", "Montagem (R$)")}
          {num("A17A", "Contato (qtd.)", { inteiro: true })}
          {par("A17B", "A17C", "Formato do contato (cm)")}
          {calc("A17", "Contato (R$)")}
          {calc("A35", "Corte guilhotina (R$)")}
        </div>
      </Card>

      <Card className="gap-3">
        <CardTitulo>Tintas</CardTitulo>
        {TINTAS.slice(0, linhasTinta).map(([cod, pct, val, ds], i) => (
          <div
            key={cod}
            className="grid grid-cols-2 items-end gap-3 md:grid-cols-[12rem_1fr_7rem_8rem]"
          >
            <Field id={id(cod)} rotulo={i ? "" : "Tinta"}>
              <SelectNativo
                value={String(f[cod] ?? "")}
                onChange={(ev) => aoMudar({ [cod]: ev.target.value })}
                aria-label={`Tinta ${i + 1}`}
              >
                <option value="">—</option>
                {tintas.map((m) => (
                  <option key={m.id} value={m.codigo}>
                    {m.codigo} — {m.nome}
                  </option>
                ))}
              </SelectNativo>
            </Field>
            <Field id={id(ds)} rotulo={i ? "" : "Descrição (cor)"}>
              <Input
                value={String(f[ds] ?? "")}
                onChange={(ev) => aoMudar({ [ds]: ev.target.value })}
                aria-label={`Descrição da tinta ${i + 1}`}
              />
            </Field>
            <Field id={id(pct)} rotulo={i ? "" : "Cobertura (%)"}>
              <CampoNumero
                valor={f[pct] ?? 0}
                aoMudar={(v) => aoMudar({ [pct]: v })}
                aria-label={`Cobertura da tinta ${i + 1}`}
              />
            </Field>
            {calc(val, i ? "" : "Valor (R$)")}
          </div>
        ))}
      </Card>

      <Card className="gap-4">
        <CardTitulo>Acabamentos</CardTitulo>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field id={id("PV")} rotulo="Plástico / verniz">
            <SelectNativo
              value={String(pv)}
              onChange={(ev) => aoMudar({ PV: Number(ev.target.value) })}
            >
              <option value="0">Nenhum</option>
              <option value="1">Plástico</option>
              <option value="2">Verniz</option>
              <option value="3">Plástico e verniz</option>
            </SelectNativo>
          </Field>
          {pv === 1 || pv === 3 ? (
            <>
              {sel(
                "TIPO",
                "Plástico",
                opcoes("plastico").map((m) => ({
                  valor: m.codigo,
                  rotulo: `${m.nome} — R$ ${fmt(m.preco, 4)}/m²`,
                })),
              )}
              {calc("A33", "Plástico (R$)")}
            </>
          ) : null}
          {pv === 2 || pv === 3 ? (
            <>
              {sel(
                "TIPO1",
                "Verniz",
                opcoes("verniz").map((m) => ({
                  valor: m.codigo,
                  rotulo: `${m.nome} — R$ ${fmt(m.preco, 4)}/m²`,
                })),
              )}
              {calc("A34", "Verniz (R$)")}
            </>
          ) : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field id={id("X40")} rotulo="Colagem">
            <SelectNativo
              value={String(n(f.X40) || 1)}
              onChange={(ev) => aoMudar({ X40: Number(ev.target.value) })}
            >
              <option value="1">Não</option>
              <option value="2">Manual</option>
              <option value="3">Automática</option>
            </SelectNativo>
          </Field>
          {calc("A40A", "Colagem (R$)")}
          {simNao("X37", "Corte e vinco")}
          {simNao("X38", "Relevo")}
          {calc("A43", "Carreto (R$)")}
          {simNao("X41", "Dobragem")}
          {calc("A41A", "Dobragem (R$)")}
          {simNao("GOFR", "Gofragem")}
          {calc("GOFR1", "Gofragem (R$)")}
          {simNao("X42", "Empacotar")}
          {n(f.X42) === 1 ? (
            <>
              {sel(
                "CODP",
                "Embalagem",
                opcoes("embalagem").map((m) => ({ valor: m.codigo, rotulo: m.nome })),
              )}
              {calc("A42A", "Empacotamento (R$)")}
            </>
          ) : null}
        </div>
      </Card>

      <Card className="gap-4">
        <div className="flex items-center gap-4">
          <CardTitulo>Hot stamping</CardTitulo>
          <SelectNativo
            className="w-32"
            aria-label="Tem hot stamping"
            value={String(n(f.HS) || 2)}
            onChange={(ev) => aoMudar({ HS: Number(ev.target.value) })}
          >
            <option value="1">Sim</option>
            <option value="2">Não</option>
          </SelectNativo>
        </div>
        {n(f.HS) === 1 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field id={id("HT1")} rotulo="Fita">
              <SelectNativo
                value={String(n(f.HT1) || 1)}
                onChange={(ev) => aoMudar({ HT1: Number(ev.target.value) })}
              >
                <option value="1">Nacional</option>
                <option value="2">Importada</option>
              </SelectNativo>
            </Field>
            {num("VEZ", "Vezes na máquina", { inteiro: true })}
            <Field id={id("DESCH")} rotulo="Cor">
              <Input
                value={String(f.DESCH ?? "")}
                onChange={(ev) => aoMudar({ DESCH: ev.target.value })}
              />
            </Field>
            {par("H1A", "H1B", "Área 1 (cm)", 2)}
            {par("H2A", "H2B", "Área 2 (cm)", 2)}
            {par("H3A", "H3B", "Área 3 (cm)", 2)}
            {par("H4A", "H4B", "Área 4 (cm)", 2)}
            {calc("A46A", "Fita (R$)")}
          </div>
        ) : null}
      </Card>
    </div>
  );
}

function Composicao({ fichas }: { fichas: Ficha[] }) {
  const soma = (k: string) => fichas.reduce((a, f) => a + n(f[k]), 0);
  const tintas = TINTAS.reduce((a, t) => a + soma(t[2]), 0);
  const linhas = Object.entries(ROTULOS).map(
    ([k, r]) => [r, k === "TINTAS" ? tintas : soma(k)] as const,
  );
  void ITENS_CUSTO;
  return (
    <div className="flex flex-col">
      {linhas.map(([r, v]) => (
        <div
          key={r}
          className={cn(
            "flex justify-between gap-2 border-b border-border py-1 texto-small",
            !v && "text-muted-foreground",
          )}
        >
          <span>{r}</span>
          <span className="tabular-nums">{v ? fmt(v) : "–"}</span>
        </div>
      ))}
    </div>
  );
}

function NovaQuantidade({ aoAdicionar }: { aoAdicionar: (qs: number[]) => void }) {
  const [t, setT] = useState("");
  const add = () => {
    const qs = t
      .split(/[;\s/]+/)
      .map((x) => Number(x.replace(/\D/g, "")))
      .filter((q) => q > 0);
    if (!qs.length) return void toast.error("Digite uma quantidade, por exemplo 20.000.");
    aoAdicionar(qs);
    setT("");
  };
  return (
    <div className="flex gap-2">
      <Input
        aria-label="Nova quantidade"
        name="orcamento-nova-quantidade"
        autoComplete="off"
        inputMode="numeric"
        placeholder="Ex.: 20.000; 50.000"
        value={t}
        onChange={(ev) => setT(ev.target.value)}
        onKeyDown={(ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            add();
          }
        }}
      />
      <Button variant="outline" onClick={add}>
        Adicionar
      </Button>
    </div>
  );
}

function DialogoMarkup({
  aberto,
  inicial,
  negociado,
  custo,
  quantidade,
  aoFechar,
  aoAplicar,
}: {
  aberto: boolean;
  inicial: Markup;
  negociado: number;
  custo: number;
  quantidade: number;
  aoFechar: () => void;
  aoAplicar: (m: Markup, negociado: number) => void;
}) {
  const [m, setM] = useState(inicial);
  const [neg, setNeg] = useState(negociado);
  useEffect(() => {
    if (aberto) {
      setM(structuredClone(inicial));
      setNeg(negociado);
    }
  }, [aberto, inicial, negociado]);
  const c = calcularMarkup(m);
  const venda = quantidade ? (custo * c.fator) / quantidade : 0;
  // Lucro que sobra no preço negociado: venda − custo − encargos − despesa financeira.
  const pctFixos = c.total_pct - n(m.lucro_pct);
  const lucroNeg =
    neg && quantidade
      ? ((neg * quantidade * (1 - pctFixos / 100) - custo) / (neg * quantidade)) * 100
      : null;
  return (
    <DialogoFormulario
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Mark-up deste orçamento"
      descricao="Começa com o mark-up padrão de Cadastros › Orçamentos. Mudar aqui vale só para este orçamento."
      rotuloSalvar="Aplicar"
      aoSalvar={() => {
        if (!c.fator)
          return void toast.error("A soma dos percentuais tem que ficar abaixo de 100%.");
        aoAplicar({ ...m, encargos: m.encargos.filter((x) => x.nome.trim() || x.pct) }, neg);
      }}
      largo
    >
      <div className="grid gap-6 md:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-2">
          {m.encargos.map((x, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                aria-label="Encargo"
                className="flex-1"
                value={x.nome}
                onChange={(ev) =>
                  setM({
                    ...m,
                    encargos: m.encargos.map((y, j) =>
                      j === i ? { ...y, nome: ev.target.value } : y,
                    ),
                  })
                }
              />
              <CampoNumero
                aria-label={`% de ${x.nome}`}
                className="w-24"
                valor={x.pct}
                aoMudar={(v) =>
                  setM({
                    ...m,
                    encargos: m.encargos.map((y, j) => (j === i ? { ...y, pct: v } : y)),
                  })
                }
              />
              <span className="texto-small text-muted-foreground">%</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remover ${x.nome}`}
                onClick={() => setM({ ...m, encargos: m.encargos.filter((_, j) => j !== i) })}
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
          ))}
          <Button
            variant="ghost"
            className="self-start"
            onClick={() => setM({ ...m, encargos: [...m.encargos, { nome: "", pct: 0 }] })}
          >
            <Plus aria-hidden />
            Encargo
          </Button>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field id="dm-lucro" rotulo="Lucro (%)">
              <CampoNumero valor={m.lucro_pct} aoMudar={(v) => setM({ ...m, lucro_pct: v })} />
            </Field>
            <Field id="dm-desp" rotulo="Desp. financeira / 30 dias (%)">
              <CampoNumero
                valor={m.desp_fin_30dd_pct}
                aoMudar={(v) => setM({ ...m, desp_fin_30dd_pct: v })}
              />
            </Field>
            <Field id="dm-prazos" rotulo="Prazos (dias)">
              <Input
                value={m.prazos_dias.join("/")}
                onChange={(ev) =>
                  setM({
                    ...m,
                    prazos_dias: ev.target.value.split(/[\s/;,]+/).map((x) => parseInt(x, 10) || 0),
                  })
                }
              />
            </Field>
          </div>
        </div>
        <div className="flex flex-col gap-2 rounded-md bg-muted p-4">
          <Linha rotulo="Despesa financeira" valor={`${fmt(c.desp_fin_pct)}%`} />
          <Linha rotulo="Total sobre a venda" valor={`${fmt(c.total_pct)}%`} />
          <Linha rotulo="Fator" valor={c.fator ? fmt(c.fator) : "—"} forte />
          <Linha rotulo="Preço de venda (unit.)" valor={fmt(venda, 4)} forte />
          <Field
            id="dm-neg"
            rotulo="Preço negociado (unit.)"
            ajuda="Deixe 0 se não houve negociação."
          >
            <CampoNumero casas={4} valor={neg} aoMudar={setNeg} />
          </Field>
          {lucroNeg !== null ? (
            <p
              className={cn(
                "texto-small",
                lucroNeg < n(m.lucro_pct) ? "text-destructive" : "text-muted-foreground",
              )}
            >
              No preço negociado sobra {fmt(lucroNeg)}% de lucro
              {lucroNeg < n(m.lucro_pct) ? `, abaixo dos ${fmt(m.lucro_pct)}% do mark-up` : ""}.
            </p>
          ) : null}
          <Selo tom="neutro" className="self-start">
            Custo {fmt(custo)}
          </Selo>
        </div>
      </div>
    </DialogoFormulario>
  );
}

export type { ContextoPrecos };

// ---------- máquinas de cada etapa (D-036) ----------
const CUSTO_DA_ETAPA: Record<string, string> = {
  impressao: "A20",
  corte_vinco: "A37A",
  relevo: "A38A",
  hot: "A47",
  colagem: "A40A",
};

/**
 * Em que máquina roda cada etapa, com velocidade, custo-hora, acerto e ferramenta
 * (chapa, faca, clichê). Os valores vêm do cadastro e podem ser mudados aqui só
 * para este orçamento; o que foi mudado fica marcado e não é sobrescrito.
 */
function MaquinasDoComponente({
  comp,
  precos,
  aoMudar,
}: {
  comp: ComponenteOrcamento;
  precos: Precos;
  aoMudar: (campos: Ficha) => void;
}) {
  const f = comp.ficha;
  const id = (c: string) => `f-${comp.id}-${c}`;
  const etapas = ETAPAS_MAQUINA.filter((e) => e.ativa(f));
  const editavel = (c: string, rotulo: string, opc: { inteiro?: boolean; ajuda?: string } = {}) => (
    <Field id={id(c)} rotulo={rotulo} ajuda={opc.ajuda}>
      <CampoNumero
        inteiro={opc.inteiro}
        className={cn(manual(f, c) && "border-destaque")}
        valor={f[c] ?? 0}
        aoMudar={(v) => aoMudar({ [c]: v, [`${c}_M`]: 1 })}
      />
    </Field>
  );
  return (
    <Card className="gap-4">
      <div className="flex flex-col gap-1">
        <CardTitulo>Máquinas e acertos</CardTitulo>
        <CardDescricao>
          Os valores vêm de Cadastros › Equipamentos e Cadastros › Orçamentos. Mudar aqui vale só
          para este orçamento; o campo mudado fica destacado.
        </CardDescricao>
      </div>
      {etapas.length === 0 ? (
        <p className="texto-small text-muted-foreground">
          Informe as cores ou marque corte e vinco, relevo, hot stamping ou colagem automática para
          escolher as máquinas.
        </p>
      ) : null}
      {etapas.map((e) => {
        const cMaq = `MAQ_${e.sufixo}`;
        const atual = String(f[cMaq] ?? "");
        const lista = precos.equipamentos.filter(
          (q) => e.setores.includes(q.setor_slug) && (q.ativo || q.id === atual),
        );
        const q = precos.equipamentos.find((x) => x.id === atual);
        const naoCabe = !e.informativa && q && !cabeNaMaquina(f, q);
        const campos = [`VEL_${e.sufixo}`, `HORA_${e.sufixo}`, `ACE_${e.sufixo}`, "CHAPA_IMP"];
        const mexido = campos.some(
          (c) => (c !== "CHAPA_IMP" || e.etapa === "impressao") && manual(f, c),
        );
        const unidade = q?.unidade_produtividade === "cartuchos" ? "cartuchos/h" : "folhas/h";
        return (
          <div key={e.etapa} className="flex flex-col gap-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="texto-body peso-titulo">{e.nome}</span>
              <span className="flex items-center gap-2">
                {mexido ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Volta velocidade, custo-hora, acerto e chapa aos valores do cadastro"
                    onClick={() =>
                      aoMudar({
                        [cMaq]: atual,
                        ...Object.fromEntries(campos.map((c) => [`${c}_M`, 0])),
                      })
                    }
                  >
                    <RefreshCw aria-hidden />
                    Usar valores do cadastro
                  </Button>
                ) : null}
                <span className="texto-small text-muted-foreground tabular-nums">
                  {e.informativa ? "Cobrada por cartucho: " : "Custo: "}R${" "}
                  {fmt(f[CUSTO_DA_ETAPA[e.etapa]!])}
                </span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-4 2xl:grid-cols-4">
              <Field
                id={id(cMaq)}
                rotulo="Máquina"
                className="col-span-full"
                ajuda={naoCabe ? "A folha impressa não cabe nas medidas desta máquina." : undefined}
              >
                <SelectNativo
                  value={atual}
                  className={cn(naoCabe && "border-destaque")}
                  onChange={(ev) => aoMudar({ [cMaq]: ev.target.value })}
                >
                  {atual ? null : <option value="">Escolha a máquina</option>}
                  {lista.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nome}
                      {!e.informativa && !cabeNaMaquina(f, m) ? " (folha não cabe)" : ""}
                    </option>
                  ))}
                </SelectNativo>
              </Field>
              {e.informativa ? (
                <p className="col-span-full texto-small text-muted-foreground">
                  A colagem continua cobrada por cartucho, pelo valor de Cadastros › Orçamentos.
                </p>
              ) : (
                <>
                  {editavel(`VEL_${e.sufixo}`, `Velocidade (${unidade})`, { inteiro: true })}
                  {editavel(`HORA_${e.sufixo}`, "Custo-hora (R$)")}
                  {editavel(
                    `ACE_${e.sufixo}`,
                    e.etapa === "impressao" ? "Acerto por passada (R$)" : "Acerto (R$)",
                  )}
                  {e.etapa === "impressao" ? (
                    editavel("CHAPA_IMP", "Chapa (R$ cada)", {
                      ajuda: `Copiagem: R$ ${fmt(f.A19)}`,
                    })
                  ) : e.ferramenta ? (
                    <Field
                      id={id(e.ferramenta.campo)}
                      rotulo={e.ferramenta.rotulo}
                      ajuda={
                        e.etapa === "corte_vinco" && f.FACA_EXISTENTE
                          ? "A ficha técnica diz que a faca já existe."
                          : undefined
                      }
                    >
                      <CampoNumero
                        valor={f[e.ferramenta.campo] ?? 0}
                        aoMudar={(v) => aoMudar({ [e.ferramenta!.campo]: v })}
                      />
                    </Field>
                  ) : null}
                </>
              )}
            </div>
          </div>
        );
      })}
    </Card>
  );
}
