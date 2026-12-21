import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  FileText,
  Files,
  LoaderCircle,
  RotateCcw,
  Save,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ACCESSORY_CATALOG, PROCESS_LABELS, type ProcessKey } from "@/lib/s1/budget-parameters";
import {
  buildEquipmentDemands,
  compatibleEquipment,
  createEquipmentAllocation,
  equipmentAllocationKey,
  type EquipmentAllocation,
} from "@/lib/s1/equipamento-alocacao";
import { equipamentosQuery } from "@/lib/s1/equipamentos";
import {
  CALC_CONSTANTS,
  brl,
  findSubstrateForMaterial,
  parseCores,
  type CalcResult,
} from "@/lib/s1/orcamento-calc";
import { MODELS, finishingLabel } from "@/lib/s1/pricing";
import { getRequestFn, saveRequestEquipmentFn } from "@/lib/s1/requests.functions";
import type { PackagingRequest, RequestItem } from "@/lib/s1/requests";
import { cn } from "@/lib/utils";
import type { PropsDetalhe } from "@/telas/registro";
import { Aviso, Bloco, Marcar, Rotulado, mensagemDe } from "./comum";
import { EquipamentosOrcamento } from "./EquipamentosOrcamento";
import {
  restaurarEntradas,
  resumirResultados,
  type ComponenteOrcamento,
  type EntradasOrcamento,
} from "./orcamento-salvo";
import {
  CAMPOS_TAXA,
  calcular,
  componentesPadrao,
  entradasPadrao,
  itemAberto,
  itensElegiveis,
} from "./orcamento-tela";
import { lerOrcamentosDaSodFn, salvarOrcamentoFn } from "./orcamentos.functions";
import {
  BlocoCusto,
  CAMPOS_ACABAMENTO,
  CAMPOS_EMBALAGEM,
  CAMPOS_IMPRESSAO,
  CAMPOS_SUBSTRATO,
  EditorComponente,
  GradeParametros,
  Recolhivel,
} from "./partes-orcamento";

/**
 * Porte de S1 `/orcamento/$id`: planilha viva do orçamento por item da S.O.D.
 * (motor de cálculo, markup divisor, alocação de máquinas e os 3 PDFs: folha
 * interna de custos, proposta formalizada e proposta unificada).
 * Defeito do S1 corrigido: o cálculo agora é salvo (tabela `orcamentos`).
 */
const precoUnitarioFmt = (v: number) =>
  v.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });

const nomeDoItem = (it: RequestItem, i?: number) =>
  it.nomeProduto?.trim() ||
  MODELS.find((m) => m.id === it.modelId)?.name ||
  (i === undefined ? "Item" : `Item ${i + 1}`);

export default function TelaOrcamento({ modulo, id }: PropsDetalhe) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const busca = useSearch({ strict: false }) as { item?: string };
  const qReq = useQuery({
    queryKey: ["requests", id],
    queryFn: () => getRequestFn({ data: { id } }),
  });
  const qSalvos = useQuery({
    queryKey: ["orcamentos", id],
    queryFn: () => lerOrcamentosDaSodFn({ data: { requestId: id } }),
  });
  const qEq = useQuery(equipamentosQuery());

  const req = qReq.data ?? null;
  const elegiveis = useMemo(() => itensElegiveis(req), [req]);
  const item = useMemo(() => itemAberto(elegiveis, busca.item), [elegiveis, busca.item]);

  const [alocacoesSalvas, setAlocacoesSalvas] = useState<EquipmentAllocation[]>([]);
  const [entradas, setEntradas] = useState<EntradasOrcamento | null>(null);
  const [alocacoes, setAlocacoes] = useState<EquipmentAllocation[]>([]);
  const [salvoJson, setSalvoJson] = useState<string | null>(null);
  const [salvoEm, setSalvoEm] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvandoAloc, setSalvandoAloc] = useState(false);
  const [dossie, setDossie] = useState<{ itens: string[]; capa: boolean } | null>(null);
  const [gerandoDossie, setGerandoDossie] = useState(false);
  const iniciado = useRef<string | null>(null);
  const anteriores = useRef<EntradasOrcamento | null>(null);

  useEffect(() => {
    if (req) setAlocacoesSalvas(req.equipamentosAlocados ?? []);
  }, [req]);

  // Abre o item: orçamento salvo, se houver; senão os padrões da ficha. Como no
  // S1, taxas e parâmetros digitados continuam ao trocar para um item sem orçamento.
  useEffect(() => {
    if (!req || !item || qSalvos.isLoading) return;
    const chave = `${req.id}:${item.itemId}`;
    if (iniciado.current === chave) return;
    iniciado.current = chave;
    const padrao = entradasPadrao(req, item);
    const ant = anteriores.current;
    const base: EntradasOrcamento = ant
      ? {
          ...padrao,
          taxas: ant.taxas,
          indiceManual: ant.indiceManual,
          parametros: ant.parametros,
          novoProduto: ant.novoProduto,
          custoFacaNova: ant.custoFacaNova,
          caixasEmbarque: ant.caixasEmbarque,
          montagemManual: ant.montagemManual,
          acessorios: ant.acessorios,
        }
      : padrao;
    const salvo = qSalvos.data?.find((s) => s.itemId === item.itemId);
    const { entradas: e, restaurado } = restaurarEntradas(salvo?.entradas, base);
    setEntradas(e);
    setAlocacoes([]);
    setSalvoJson(restaurado ? JSON.stringify(e) : null);
    setSalvoEm(restaurado ? (salvo?.atualizadoEm ?? null) : null);
  }, [req, item, qSalvos.isLoading, qSalvos.data]);

  useEffect(() => {
    anteriores.current = entradas;
  }, [entradas]);

  const demandas = useMemo(() => {
    if (!item || !entradas) return [];
    const caixaRigida = MODELS.find((m) => m.id === item.modelId)?.category === "caixa-rigida";
    return buildEquipmentDemands({
      itemId: item.itemId,
      isCaixaRigid: caixaRigida,
      peca: {
        comprimentoMm: Number(item.length) > 0 ? Number(item.length) : undefined,
        larguraMm: Number(item.width) > 0 ? Number(item.width) : undefined,
        alturaMm: Number(item.height) > 0 ? Number(item.height) : undefined,
      },
      components: entradas.componentes.map((o) => ({
        id: o.id,
        nome: o.nome,
        numCores: parseCores(o.cores),
        processes: o.processes,
        folhaLarguraMm: o.folhaLarguraMm,
        folhaAlturaMm: o.folhaAlturaMm,
      })),
    });
  }, [item, entradas]);

  // Alocações: mantém a escolha atual, depois a salva, depois a sugestão (S1).
  useEffect(() => {
    if (!item || qEq.isLoading || qEq.isError) return;
    const eqs = qEq.data ?? [];
    const salvas = alocacoesSalvas.filter((a) => a.itemId === item.itemId);
    const k = (a: Pick<EquipmentAllocation, "itemId" | "componentId" | "etapa">) =>
      equipmentAllocationKey(a.itemId, a.componentId, a.etapa);
    setAlocacoes((atual) =>
      demandas.flatMap((d) => {
        const existente = atual.find((a) => k(a) === k(d)) ?? salvas.find((a) => k(a) === k(d));
        const eq = eqs.find((e) => e.id === existente?.equipamentoId && e.ativo);
        if (existente && eq) return [createEquipmentAllocation(d, eq, existente)];
        const sugestao = compatibleEquipment(eqs, d)[0];
        return sugestao ? [createEquipmentAllocation(d, sugestao)] : [];
      }),
    );
  }, [item, demandas, alocacoesSalvas, qEq.data, qEq.isLoading, qEq.isError]);

  const calc = useMemo(
    () => (entradas && item ? calcular(entradas, alocacoes, item.itemId) : null),
    [entradas, alocacoes, item],
  );

  if (qReq.isLoading || qSalvos.isLoading || (req && item && !entradas)) {
    return (
      <Pagina
        modulo={modulo}
        sobretitulo="Comercial · Orçamentos"
        titulo="Orçamento"
        descricao="Carregando o orçamento…"
      />
    );
  }
  const voltarSod = (
    <Button asChild variant="outline">
      <Link to="/$modulo/$secao/$id" params={{ modulo: "comercial", secao: "sod", id }}>
        <ArrowLeft aria-hidden />
        Voltar à S.O.D.
      </Link>
    </Button>
  );
  if (qReq.isError || !req) {
    return (
      <Pagina modulo={modulo} sobretitulo="Comercial · Orçamentos" titulo="Orçamento">
        <EstadoVazio
          titulo="S.O.D. não encontrada"
          texto={mensagemDe(qReq.error, "Pode ter sido removida.")}
          acao={voltarSod}
        />
      </Pagina>
    );
  }
  if (!item || !entradas || !calc) {
    return (
      <Pagina modulo={modulo} sobretitulo="Comercial · Orçamentos" titulo="Orçamento">
        <EstadoVazio
          titulo="Nenhum item com ficha concluída"
          texto="Preencha a ficha técnica antes de gerar o orçamento."
          acao={voltarSod}
        />
      </Pagina>
    );
  }

  const itemAtual = item;
  const e = entradas;
  const { resultados, markup } = calc;
  const fator =
    markup.fatorMarkup?.toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) ?? "—";
  const alterado = salvoJson !== JSON.stringify(e);
  const mudar = (patch: Partial<EntradasOrcamento>) =>
    setEntradas((atual) => (atual ? { ...atual, ...patch } : atual));
  const mudarComponente = (i: number, patch: Partial<ComponenteOrcamento>) =>
    mudar({ componentes: e.componentes.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const trocarSubstrato = (i: number, substrateId: string) => {
    const novo = findSubstrateForMaterial(substrateId);
    const fixo = novo.unidadeCobranca === "folha";
    const c = e.componentes[i]!;
    mudarComponente(i, {
      substrateId,
      gramatura: novo.gramatura ?? c.gramatura,
      folhaLarguraMm: fixo ? novo.folhaLarguraMm : (c.folhaLarguraMm ?? novo.folhaLarguraMm),
      folhaAlturaMm: fixo ? novo.folhaAlturaMm : (c.folhaAlturaMm ?? novo.folhaAlturaMm),
    });
  };

  /** Resultado de outro item: o orçamento salvo dele; senão a ficha com as taxas da tela (S1). */
  const resultadosDoItem = (it: RequestItem): CalcResult[] => {
    if (it.itemId === itemAtual.itemId) return resultados;
    const alocs = alocacoesSalvas.filter((a) => a.itemId === it.itemId);
    const salvo = qSalvos.data?.find((s) => s.itemId === it.itemId);
    if (salvo) {
      const r = restaurarEntradas(salvo.entradas, entradasPadrao(req, it));
      if (r.restaurado) return calcular(r.entradas, alocs, it.itemId).resultados;
    }
    const fallback = {
      ...e,
      componentes: componentesPadrao(req, it),
      quantidades: it.quantity || "",
    };
    return calcular(fallback, alocs, it.itemId, {
      ignorarIncompletos: true,
      quantidadesReserva: calc.quantidades,
    }).resultados;
  };

  async function gravarAlocacoes(): Promise<boolean> {
    try {
      const r = await saveRequestEquipmentFn({
        data: { requestId: req!.id, itemId: itemAtual.itemId, allocations: alocacoes },
      });
      setAlocacoesSalvas(r.equipamentosAlocados);
      qc.setQueryData<PackagingRequest>(["requests", id], (old) =>
        old ? { ...old, equipamentosAlocados: r.equipamentosAlocados } : old,
      );
      return true;
    } catch (err) {
      toast.error(mensagemDe(err, "Não foi possível salvar os equipamentos."));
      return false;
    }
  }

  async function salvarAlocacoes() {
    setSalvandoAloc(true);
    if (await gravarAlocacoes()) toast.success("Equipamentos do orçamento salvos.");
    setSalvandoAloc(false);
  }

  async function salvarOrcamento() {
    setSalvando(true);
    try {
      if (!(await gravarAlocacoes())) return;
      const r = await salvarOrcamentoFn({
        data: {
          requestId: req!.id,
          itemId: itemAtual.itemId,
          entradas: e,
          resultados: resumirResultados(resultados),
        },
      });
      setSalvoJson(JSON.stringify(e));
      setSalvoEm(r.atualizadoEm);
      await qc.invalidateQueries({ queryKey: ["orcamentos"] });
      toast.success("Orçamento salvo.");
    } catch (err) {
      toast.error(mensagemDe(err, "Não foi possível salvar o orçamento."));
    } finally {
      setSalvando(false);
    }
  }

  async function gerarDossie(itens: string[], capa: boolean) {
    if (gerandoDossie) return;
    setGerandoDossie(true);
    try {
      const entries = req!.items
        .map((it, index) => ({ it, index }))
        .filter(({ it }) => itens.includes(it.itemId))
        .map(({ it, index }) => ({
          index,
          item: it,
          results: resultadosDoItem(it),
          allocations:
            it.itemId === itemAtual.itemId
              ? alocacoes
              : alocacoesSalvas.filter((a) => a.itemId === it.itemId),
        }));
      if (!entries.length) return void toast.error("Selecione ao menos um produto.");
      await (
        await import("@/lib/s1/orcamento-interno-pdf")
      ).generateValidationDossierPDF({
        req: req!,
        entries,
        equipments: qEq.data ?? [],
        includeCover: capa,
      });
      setDossie(null);
    } catch (err) {
      console.error(err);
      toast.error("Falha ao gerar a folha interna de custos.");
    } finally {
      setGerandoDossie(false);
    }
  }

  async function gerarProposta() {
    try {
      await (
        await import("@/lib/s1/pdf")
      ).generateProposalPDF({
        req: req!,
        item: itemAtual,
        quotes: resultados.map((r) => ({
          quantidade: r.quantidade,
          precoUnitario: r.precoUnitario,
          precoVendaTotal: r.precoVendaTotal,
        })),
      });
    } catch (err) {
      console.error(err);
      toast.error("Falha ao gerar o PDF da proposta.");
    }
  }

  async function gerarUnificada() {
    try {
      const itens = elegiveis
        .map((it) => ({
          item: it,
          quotes: resultadosDoItem(it).map((r) => ({
            quantidade: r.quantidade,
            precoUnitario: r.precoUnitario,
            precoVendaTotal: r.precoVendaTotal,
          })),
        }))
        .filter((u) => u.quotes.length > 0);
      if (!itens.length) return void toast.error("Nenhum item com orçamento calculável.");
      await (await import("@/lib/s1/pdf")).generateUnifiedProposalPDF({ req: req!, items: itens });
    } catch (err) {
      console.error(err);
      toast.error("Falha ao gerar a proposta unificada.");
    }
  }

  const restaurarFicha = () =>
    mudar({
      componentes: componentesPadrao(req, itemAtual),
      quantidades: typeof itemAtual.quantity === "string" ? itemAtual.quantity : "",
    });
  const podeUnificada =
    calc.componentesOk &&
    markup.valid &&
    calc.parametrosOk &&
    calc.quantidades.length > 0 &&
    elegiveis.length > 0;

  return (
    <Pagina
      modulo={modulo}
      sobretitulo="Comercial · Orçamentos"
      titulo={`Orçamento — ${nomeDoItem(itemAtual)}`}
      descricao={`Cliente: ${req.client.nomeFantasia || req.client.name || "—"} · Planilha viva: todos os campos são editáveis.`}
      acoes={
        <>
          {voltarSod}
          <Button onClick={salvarOrcamento} disabled={salvando}>
            {salvando ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <Save aria-hidden />
            )}
            {salvando ? "Salvando…" : "Salvar orçamento"}
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2 texto-small text-muted-foreground">
        <span className="texto-codigo">{req.id}</span>
        {salvoEm ? (
          <Selo tom="verde">Salvo em {new Date(salvoEm).toLocaleString("pt-BR")}</Selo>
        ) : (
          <Selo>Ainda não salvo</Selo>
        )}
        {alterado ? <Selo tom="laranja">Alterações não salvas</Selo> : null}
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <nav
            aria-label="Itens da S.O.D."
            className="flex flex-col gap-1 rounded-md border border-border bg-card p-3"
          >
            <h2 className="px-2 pb-2 texto-rotulo text-muted-foreground">Itens da S.O.D.</h2>
            {elegiveis.map((it, i) => {
              const ativo = it.itemId === itemAtual.itemId;
              const salvo = qSalvos.data?.some((s) => s.itemId === it.itemId);
              return (
                <button
                  key={it.itemId}
                  type="button"
                  aria-current={ativo ? "page" : undefined}
                  onClick={() => navigate({ to: ".", search: { item: it.itemId } as never })}
                  className={cn(
                    "flex flex-col gap-0.5 rounded-md border px-3 py-2 text-left texto-small fluido",
                    ativo
                      ? "border-primary bg-secondary peso-titulo text-secondary-foreground"
                      : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <span className="texto-codigo">#{i + 1}</span>
                  <span>{nomeDoItem(it, i)}</span>
                  <span className="texto-small">
                    {salvo ? "Orçamento salvo" : "Sem orçamento salvo"}
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-col gap-5">
          <Bloco titulo="Simulação" descricao="Parâmetros editáveis em tempo real.">
            <div className="grid gap-3 sm:grid-cols-2">
              <Rotulado rotulo="Quantidades (separe com /)">
                <Input
                  value={e.quantidades}
                  onChange={(ev) => mudar({ quantidades: ev.target.value })}
                  placeholder="Ex.: 1000 / 3000 / 5000"
                />
              </Rotulado>
              <Rotulado
                rotulo="Custo faca nova (R$)"
                ajuda="Valor por componente que precisa de faca nova"
              >
                <Input
                  type="number"
                  min="0"
                  step="50"
                  value={e.custoFacaNova}
                  onChange={(ev) =>
                    mudar({ custoFacaNova: Math.max(0, Number(ev.target.value) || 0) })
                  }
                />
              </Rotulado>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {CAMPOS_TAXA.map(({ key, label }) => (
                <Rotulado key={key} rotulo={label}>
                  <Input
                    inputMode="decimal"
                    value={e.taxas[key]}
                    aria-invalid={!Number.isFinite(calc.taxas[key]) || calc.taxas[key] < 0}
                    onChange={(ev) => mudar({ taxas: { ...e.taxas, [key]: ev.target.value } })}
                  />
                </Rotulado>
              ))}
              <Rotulado rotulo="Forçar índice manual (override)">
                <Input
                  inputMode="decimal"
                  value={e.indiceManual}
                  placeholder="Automático"
                  onChange={(ev) => mudar({ indiceManual: ev.target.value })}
                />
              </Rotulado>
              <div className="flex items-end">
                <output
                  aria-live="polite"
                  className="rounded-md bg-secondary px-3 py-2 texto-small peso-titulo text-secondary-foreground"
                >
                  Fator markup resultante: {fator}
                  {markup.valid ? "×" : ""}
                </output>
              </div>
            </div>
            {!markup.valid ? (
              <div className="mt-3">
                <Aviso tom="erro">
                  {markup.somaPercentuais >= 95
                    ? "A soma de impostos e lucro não pode atingir ou ultrapassar 100%. Limite de segurança: soma abaixo de 95%."
                    : "Informe percentuais válidos e índice manual maior que zero."}
                </Aviso>
              </div>
            ) : null}
            {!calc.parametrosOk ? (
              <div className="mt-3">
                <Aviso tom="erro">
                  Revise os custos: valores não negativos, cobertura até 100%, velocidade e
                  capacidade da caixa maiores que zero.
                </Aviso>
              </div>
            ) : null}
            <Marcar
              className="mt-3"
              marcado={e.novoProduto}
              aoMudar={(v) => mudar({ novoProduto: v })}
            >
              <strong>Novo produto</strong> — incluir custo fixo de faca técnica
            </Marcar>

            <div className="mt-5 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="texto-rotulo text-muted-foreground">
                  Componentes técnicos ({e.componentes.length})
                </h3>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={restaurarFicha}
                  title="Volta componentes e quantidades ao que está na ficha técnica"
                >
                  <RotateCcw aria-hidden />
                  Recarregar da ficha técnica
                </Button>
              </div>
              {e.componentes.map((c, i) => (
                <EditorComponente
                  key={c.id}
                  c={c}
                  aoMudar={(p) => mudarComponente(i, p)}
                  aoTrocarSubstrato={(s) => trocarSubstrato(i, s)}
                />
              ))}
              <p className="texto-small text-muted-foreground">
                Acabamentos comerciais do briefing:{" "}
                {itemAtual.finishings.map(finishingLabel).filter(Boolean).join(", ") || "nenhum"}
              </p>
            </div>

            <div className="mt-5" key={itemAtual.itemId}>
              <Recolhivel titulo="Acessórios, ímãs, fitas e janelas">
                <p className="mb-3 texto-small text-muted-foreground">
                  Marque os insumos utilizados e informe o consumo de cada um por peça. O valor
                  entra no custo industrial antes do markup.
                </p>
                <div className="grid gap-3 xl:grid-cols-2">
                  {ACCESSORY_CATALOG.map((a) => {
                    const sel = e.acessorios[a.id];
                    const ativo = sel?.ativo ?? false;
                    return (
                      <div
                        key={a.id}
                        className="flex flex-col gap-2 rounded-md border border-border bg-muted/40 p-3"
                      >
                        <Marcar
                          marcado={ativo}
                          aoMudar={(v) =>
                            mudar({
                              acessorios: {
                                ...e.acessorios,
                                [a.id]: { ativo: v, consumo: sel?.consumo ?? 1 },
                              },
                            })
                          }
                        >
                          <span className="peso-medio">{a.nome}</span>
                          <span className="block texto-small text-muted-foreground">
                            {precoUnitarioFmt(a.valorUnitario)} por {a.unidadeConsumo.split("/")[0]}{" "}
                            · prazo {a.prazoEntregaDias} dia(s)
                          </span>
                        </Marcar>
                        <Rotulado rotulo={`Consumo (${a.unidadeConsumo})`}>
                          <Input
                            type="number"
                            min="0"
                            step="0.0001"
                            disabled={!ativo}
                            value={sel?.consumo ?? 1}
                            onChange={(ev) =>
                              mudar({
                                acessorios: {
                                  ...e.acessorios,
                                  [a.id]: {
                                    ativo,
                                    consumo: Math.max(0, Number(ev.target.value) || 0),
                                  },
                                },
                              })
                            }
                          />
                        </Rotulado>
                      </div>
                    );
                  })}
                </div>
              </Recolhivel>
              <Recolhivel titulo="Parâmetros técnicos e taxas de máquina (editar valores base)">
                <div className="flex flex-col gap-5">
                  <GradeParametros
                    titulo="Bloco A — Substrato"
                    campos={CAMPOS_SUBSTRATO}
                    parametros={e.parametros}
                    aoMudar={(p) => mudar({ parametros: p })}
                  />
                  <GradeParametros
                    titulo="Bloco B — Impressão, tinta e hora-máquina"
                    campos={CAMPOS_IMPRESSAO}
                    parametros={e.parametros}
                    aoMudar={(p) => mudar({ parametros: p })}
                  />
                  <GradeParametros
                    titulo="Bloco C — Custos dos acabamentos"
                    campos={CAMPOS_ACABAMENTO}
                    parametros={e.parametros}
                    aoMudar={(p) => mudar({ parametros: p })}
                  />
                  <GradeParametros
                    titulo="Bloco D — Embalagem e montagem"
                    campos={CAMPOS_EMBALAGEM}
                    parametros={e.parametros}
                    aoMudar={(p) => mudar({ parametros: p })}
                  />
                  <div className="flex flex-wrap gap-5">
                    <Marcar
                      marcado={e.caixasEmbarque}
                      aoMudar={(v) => mudar({ caixasEmbarque: v })}
                    >
                      Caixas de embarque
                    </Marcar>
                    <Marcar
                      marcado={e.montagemManual}
                      aoMudar={(v) => mudar({ montagemManual: v })}
                    >
                      Montagem manual
                    </Marcar>
                  </div>
                </div>
              </Recolhivel>
            </div>
          </Bloco>

          <EquipamentosOrcamento
            demandas={demandas}
            equipamentos={qEq.data ?? []}
            alocacoes={alocacoes}
            resultados={resultados}
            carregando={qEq.isLoading}
            erro={qEq.isError}
            salvando={salvandoAloc}
            aoMudar={setAlocacoes}
            aoSalvar={salvarAlocacoes}
          />

          {calc.incompletos.length > 0 ? (
            <Aviso tom="atencao">
              Informe gramatura e formato da folha para:{" "}
              {calc.incompletos.map((o) => o.nome).join(", ")}. O orçamento não usa valores
              provisórios por marca.
            </Aviso>
          ) : null}
          {calc.quantidades.length === 0 ? (
            <Aviso tom="atencao">
              Informe ao menos uma quantidade no campo acima (ex.: 1000 / 3000).
            </Aviso>
          ) : null}

          <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-5">
              <BlocoCusto
                etiqueta="Bloco A"
                titulo="Custo do cartão / substrato"
                descricao={`Cascata por componente · quebra +${CALC_CONSTANTS.QUEBRA_PCT * 100}%`}
                resultados={resultados}
                linhas={[
                  ...calc.entradasCalculo.map((c, idx) => ({
                    rotulo: `${c.nome} — ${c.substrate.label}`,
                    valor: (r: CalcResult) => brl(r.components[idx]?.custoPapel ?? 0),
                  })),
                  { rotulo: "Subtotal bloco A", valor: (r) => brl(r.blocoA), forte: true },
                ]}
              />
              <BlocoCusto
                etiqueta="Bloco B"
                titulo="Custo de impressão, tinta e hora-máquina"
                descricao={`Chapas ${brl(e.parametros.chapa)}/cor · acerto ${brl(e.parametros.acertoImpressao)}/cor · ${e.parametros.velocidadeImpressora.toLocaleString("pt-BR")} fl/h`}
                resultados={resultados}
                linhas={[
                  ...calc.entradasCalculo.map((c, idx) => ({
                    rotulo: `${c.nome} (${c.numCores > 0 ? `${c.numCores} cor(es)` : "sem impressão"})`,
                    valor: (r: CalcResult) => brl(r.components[idx]?.custoImpressao ?? 0),
                  })),
                  ...(
                    [
                      ["Chapas", "custoChapas"],
                      ["Acerto por cor", "custoSetupKba"],
                      ["Hora-máquina", "custoHoraMaquina"],
                      ["Tinta", "custoTinta"],
                    ] as const
                  ).map(([rotulo, k]) => ({
                    rotulo,
                    valor: (r: CalcResult) => brl(r.components.reduce((s, c) => s + c[k], 0)),
                  })),
                  { rotulo: "Subtotal bloco B", valor: (r) => brl(r.blocoB), forte: true },
                ]}
              />
              <BlocoCusto
                etiqueta="Bloco C"
                titulo="Custo de acabamentos"
                descricao="Processos por componente · milheiros de folhas (corte/relevo/hot/UV) e milheiros de peças (colagem)"
                resultados={resultados}
                linhas={[
                  ...(Object.entries(PROCESS_LABELS) as [ProcessKey, string][]).map(
                    ([k, rotulo]) => ({
                      rotulo,
                      valor: (r: CalcResult) =>
                        brl(r.components.reduce((s, c) => s + c.custosProcessos[k], 0)),
                    }),
                  ),
                  {
                    rotulo: "Equipamentos de caixa rígida (hora-máquina)",
                    valor: (r) =>
                      brl(r.components.reduce((s, c) => s + c.custoEquipamentosCaixaRigid, 0)),
                  },
                  { rotulo: "Subtotal bloco C", valor: (r) => brl(r.blocoC), forte: true },
                ]}
              />
              <BlocoCusto
                etiqueta="Bloco D"
                titulo="Custos fixos, embalagem, montagem e acessórios"
                descricao="Ferramental novo somente quando houver componente sem faca existente · acessórios por consumo/peça"
                resultados={resultados}
                linhas={[
                  { rotulo: "Faca técnica nova", valor: (r) => brl(r.custoFerramental) },
                  { rotulo: "Caixas de embarque", valor: (r) => brl(r.custoCaixas) },
                  { rotulo: "Montagem manual", valor: (r) => brl(r.custoMontagem) },
                  ...ACCESSORY_CATALOG.filter((a) => e.acessorios[a.id]?.ativo).map((a) => ({
                    rotulo: a.nome,
                    valor: (r: CalcResult) => brl(r.custosAcessorios[a.id] ?? 0),
                  })),
                  { rotulo: "Subtotal de acessórios", valor: (r) => brl(r.custoAcessorios) },
                  { rotulo: "Subtotal bloco D", valor: (r) => brl(r.blocoD), forte: true },
                ]}
              />
              <BlocoCusto
                etiqueta="Bloco E"
                titulo="Markup, impostos e margem de lucro"
                descricao={
                  markup.valid
                    ? `Custo industrial × ${fator} · ${markup.manual ? "índice manual" : "cálculo por dentro"}`
                    : "Cálculo suspenso: revise os percentuais."
                }
                resultados={resultados}
                linhas={[
                  { rotulo: "Custo industrial", valor: (r) => brl(r.custoIndustrial) },
                  { rotulo: "Markup aplicado", valor: () => `× ${fator}` },
                  { rotulo: "ICMS", valor: (r) => brl(r.financeiro.icms) },
                  {
                    rotulo: "PIS / COFINS",
                    valor: (r) => brl(r.financeiro.pis + r.financeiro.cofins),
                  },
                  { rotulo: "Comissão / desp. fixas", valor: (r) => brl(r.financeiro.despesas) },
                  { rotulo: "Financeiro / prazo", valor: (r) => brl(r.financeiro.prazo) },
                  ...(markup.manual
                    ? [
                        {
                          rotulo: "Ajuste do índice manual",
                          valor: (r: CalcResult) => brl(r.financeiro.ajusteIndice),
                        },
                      ]
                    : []),
                  { rotulo: "Lucro líquido", valor: (r) => brl(r.financeiro.lucro) },
                  {
                    rotulo: "Preço de venda total",
                    valor: (r) => brl(r.precoVendaTotal),
                    forte: true,
                  },
                  {
                    rotulo: "Preço unitário",
                    valor: (r) => brl(r.precoUnitario),
                    forte: true,
                    destaque: true,
                  },
                ]}
              />
            </div>

            <aside className="xl:sticky xl:top-6 xl:self-start">
              <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-5">
                <span className="texto-rotulo text-muted-foreground">Preço final estimado</span>
                {(resultados[0]?.prazoMaximoInsumos ?? 0) >= 12 ? (
                  <Aviso tom="atencao">
                    <span className="flex items-center gap-1.5">
                      <TriangleAlert aria-hidden className="size-icone-sm" />
                      Atenção ao prazo: este orçamento contém insumos com prazo de entrega de até{" "}
                      {resultados[0]?.prazoMaximoInsumos} dias.
                    </span>
                  </Aviso>
                ) : null}
                {resultados.length === 0 ? (
                  <p className="texto-display">R$ —</p>
                ) : (
                  resultados.map((r) => (
                    <div
                      key={r.quantidade}
                      className="rounded-md border border-border bg-muted/40 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="texto-rotulo text-muted-foreground num">
                          {r.quantidade.toLocaleString("pt-BR")} un
                        </span>
                        <span className="texto-small text-muted-foreground num">
                          unit. {brl(r.precoUnitario)}
                        </span>
                      </div>
                      <p className="mt-1 texto-h2 num">{brl(r.precoVendaTotal)}</p>
                      <details className="mt-2 border-t border-border pt-2 texto-small">
                        <summary className="cursor-pointer peso-medio text-primary">
                          Demonstrativo financeiro
                        </summary>
                        <dl className="mt-2 flex flex-col gap-1 text-muted-foreground">
                          {(
                            [
                              ["Custo industrial", r.custoIndustrial],
                              ["ICMS", r.financeiro.icms],
                              ["PIS / COFINS", r.financeiro.pis + r.financeiro.cofins],
                              ["Comissão / desp. fixas", r.financeiro.despesas],
                              ["Financeiro / prazo", r.financeiro.prazo],
                              ...(markup.manual
                                ? ([
                                    ["Ajuste do índice manual", r.financeiro.ajusteIndice],
                                  ] as const)
                                : []),
                              ["Lucro líquido", r.financeiro.lucro],
                              ["Preço final", r.precoVendaTotal],
                            ] as const
                          ).map(([rotulo, valor]) => (
                            <div key={rotulo} className="flex justify-between gap-2">
                              <dt>{rotulo}</dt>
                              <dd className="num text-foreground">{brl(Number(valor))}</dd>
                            </div>
                          ))}
                        </dl>
                      </details>
                    </div>
                  ))
                )}
                <Button
                  variant="outline"
                  className="h-auto whitespace-normal py-3"
                  disabled={resultados.length === 0 || gerandoDossie}
                  onClick={() =>
                    elegiveis.length > 1
                      ? setDossie({ itens: [itemAtual.itemId], capa: false })
                      : void gerarDossie([itemAtual.itemId], false)
                  }
                >
                  <FileText aria-hidden />
                  {gerandoDossie ? "Gerando…" : "Gerar folha interna de custos"}
                </Button>
                <Button
                  className="h-auto whitespace-normal py-3"
                  disabled={resultados.length === 0}
                  onClick={gerarProposta}
                >
                  <FileText aria-hidden />
                  Gerar PDF da proposta formalizada
                </Button>
                <Button
                  variant="outline"
                  className="h-auto whitespace-normal py-3"
                  disabled={!podeUnificada}
                  onClick={gerarUnificada}
                >
                  <Files aria-hidden />
                  Gerar proposta unificada
                </Button>
                <p className="text-center texto-small text-muted-foreground">
                  Valores recalculados a cada alteração nos parâmetros acima.
                </p>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <Dialog open={!!dossie} onOpenChange={(o) => !o && !gerandoDossie && setDossie(null)}>
        <DialogContent className="w-[min(92vw,28rem)] p-6">
          <DialogTitle className="texto-h3">Dossiê de validação (S.O.D. + custos)</DialogTitle>
          <DialogDescription className="mt-1 texto-small text-muted-foreground">
            Cada produto gera a folha técnica da S.O.D. seguida da memória de cálculo.
          </DialogDescription>
          <div className="mt-4 flex flex-col gap-2">
            {elegiveis.map((it) => {
              const idx = req.items.findIndex((x) => x.itemId === it.itemId);
              const marcado = dossie?.itens.includes(it.itemId) ?? false;
              return (
                <Marcar
                  key={it.itemId}
                  className="rounded-md border border-border p-2"
                  marcado={marcado}
                  aoMudar={(v) =>
                    setDossie((d) =>
                      d
                        ? {
                            ...d,
                            itens: v
                              ? [...d.itens, it.itemId]
                              : d.itens.filter((x) => x !== it.itemId),
                          }
                        : d,
                    )
                  }
                >
                  #{idx + 1} {nomeDoItem(it)}
                </Marcar>
              );
            })}
            <Marcar
              className="pt-2"
              marcado={dossie?.capa ?? false}
              aoMudar={(v) => setDossie((d) => (d ? { ...d, capa: v } : d))}
            >
              Incluir capa/dados fiscais do cliente
            </Marcar>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDossie(null)} disabled={gerandoDossie}>
              Cancelar
            </Button>
            <Button
              disabled={gerandoDossie || !dossie?.itens.length}
              onClick={() => dossie && void gerarDossie(dossie.itens, dossie.capa)}
            >
              {gerandoDossie ? "Gerando…" : "Gerar PDF"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Pagina>
  );
}
