import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CloudUpload, LoaderCircle, PackageOpen, Printer, Save } from "lucide-react";
import { toast } from "sonner";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import { brl } from "@/lib/s1/orcamento-calc";
import { calcEntrada } from "@/lib/s1/pedido-entrada";
import { generatePedidoPDF, pedidoTotals } from "@/lib/s1/pedido-pdf";
import { FINISHINGS, MATERIALS, MODELS } from "@/lib/s1/pricing";
import {
  getRequestFn,
  saveRequestFn,
  updateRequestMondayPedidoItemIdsFn,
  updateRequestStatusFn,
} from "@/lib/s1/requests.functions";
import {
  canConfirmarPedido,
  type ClientData,
  type PackagingRequest,
  type PedidoData,
  type RequestItem,
} from "@/lib/s1/requests";
import type { PropsDetalhe } from "@/telas/registro";
import {
  Aviso,
  Bloco,
  Rotulado,
  SeloStatusPedido,
  Total,
  mensagemDe,
  statusDoPedido,
} from "./comum";
import { enviarPedidoMondayFn } from "./monday-pedidos.functions";
import { itensSemQuantidade } from "./monday-pedidos";

/**
 * Porte de S1 `/pedido/$id` (ConfirmarPedido + PedidoForm "pedido"): conferência
 * dos itens, dados comerciais, PDF do pedido, sincronização com o Monday e
 * "Salvar alterações" (gera número do pedido e Guia O.P. por item no banco).
 */
export const VIAS_FATURAMENTO = ["Direta", "Representante", "Transportadora", "Retirada"];
export const TIPOS_NOTA = ["Venda", "Remessa", "Amostra", "Bonificação"];

export function pedidoVazio(): PedidoData {
  return {
    numeroPedido: "",
    guiaOP: "",
    dataEntrada: "",
    previsaoEntrega: "",
    viaFaturamento: "",
    tipoNota: "",
    observacoes: "",
  };
}

function rotuloItem(it: RequestItem) {
  const base = MODELS.find((m) => m.id === it.modelId)?.name ?? it.modelId;
  return it.nomeProduto ? `${base} — ${it.nomeProduto}` : base;
}

const numOuVazio = (v: string) => (v === "" ? undefined : Number(v));

export default function TelaPedido({ modulo, id }: PropsDetalhe) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["requests", id], queryFn: () => getRequestFn({ data: { id } }) });
  const [req, setReq] = useState<PackagingRequest | null>(null);
  const [pedido, setPedido] = useState<PedidoData>(pedidoVazio());
  const [items, setItems] = useState<RequestItem[]>([]);
  const [client, setClient] = useState<ClientData | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    if (!q.data) return;
    setReq(q.data);
    setPedido({ ...pedidoVazio(), ...(q.data.pedido ?? {}) });
    setItems(q.data.items ?? []);
    setClient(q.data.client);
  }, [q.data]);

  const voltar = (
    <Button asChild variant="outline">
      <Link to="/$modulo/$secao" params={{ modulo: "comercial", secao: "pedidos" }}>
        <ArrowLeft aria-hidden />
        Voltar para pedidos
      </Link>
    </Button>
  );

  if (q.isLoading || (q.data && !req)) {
    return (
      <Pagina
        modulo={modulo}
        sobretitulo="Comercial · Pedidos"
        titulo="Pedido"
        descricao="Carregando o pedido…"
      />
    );
  }
  if (q.isError || !req) {
    return (
      <Pagina modulo={modulo} sobretitulo="Comercial · Pedidos" titulo="Pedido">
        <EstadoVazio
          titulo="Pedido não encontrado"
          texto={
            q.isError ? mensagemDe(q.error, "Pode ter sido removido.") : "Pode ter sido removido."
          }
          acao={voltar}
        />
      </Pagina>
    );
  }

  if (!canConfirmarPedido(req.status)) {
    return (
      <Pagina
        modulo={modulo}
        sobretitulo="Comercial · Pedidos"
        titulo="Pedido ainda não disponível"
      >
        <EstadoVazio
          titulo="O pedido só pode ser confirmado após a S.O.D. chegar em orçamento"
          texto={`Status atual da S.O.D.: ${req.status}.`}
          acao={
            <Button asChild variant="outline">
              <Link
                to="/$modulo/$secao/$id"
                params={{ modulo: "comercial", secao: "sod", id: req.id }}
              >
                <ArrowLeft aria-hidden />
                Voltar à S.O.D.
              </Link>
            </Button>
          }
        />
      </Pagina>
    );
  }

  const faltando = itensSemQuantidade(items);
  const clienteAtual = client ?? req.client;
  const totais = pedidoTotals(items);
  const entrada = calcEntrada(totais.sem, totais.total, pedido.percentualEntrada);

  const setItem = (itemId: string, patch: Partial<RequestItem>) =>
    setItems((atual) => atual.map((it) => (it.itemId === itemId ? { ...it, ...patch } : it)));
  const setCliente = (patch: Partial<ClientData>) => setClient({ ...clienteAtual, ...patch });

  /** IPI padrão do pedido: preenche só os itens que ainda estão sem %IPI (S1). */
  const ipiPadrao = (raw: string) => {
    const valor = numOuVazio(raw);
    setPedido((p) => ({ ...p, ipiPercent: valor }));
    if (valor === undefined || Number.isNaN(valor)) return;
    setItems((atual) =>
      atual.map((it) =>
        it.ipiPercent === undefined || it.ipiPercent === null ? { ...it, ipiPercent: valor } : it,
      ),
    );
  };

  /** Totais recalculados a cada gravação (no S1 ficavam os da criação do pedido). */
  const pedidoComTotais = (): PedidoData => ({
    ...pedido,
    subtotalSemIpi: totais.sem,
    valorTotalIpi: totais.ipi,
    valorTotalPedido: totais.total,
    ...entrada,
  });

  async function salvar() {
    if (!req) return;
    if (faltando.length)
      return void toast.error(
        `Informe uma Quantidade maior que zero para: ${faltando.join(", ")}.`,
      );
    setSalvando(true);
    try {
      const next: PackagingRequest = {
        ...req,
        client: clienteAtual,
        items,
        pedido: pedidoComTotais(),
        status: "Pedido Confirmado",
        updatedAt: new Date().toISOString(),
      };
      const res = await saveRequestFn({ data: { request: next } });
      if (res.pedido) next.pedido = res.pedido;
      next.items = res.items;
      await updateRequestStatusFn({ data: { id: req.id, status: "Pedido Confirmado" } });
      setReq(next);
      setPedido({ ...pedidoVazio(), ...next.pedido });
      setItems(next.items);
      await qc.invalidateQueries({ queryKey: ["requests"] });
      toast.success(`Pedido ${next.pedido?.numeroPedido ?? ""} salvo.`);
    } catch (e) {
      toast.error(mensagemDe(e, "Falha ao confirmar o pedido."));
    } finally {
      setSalvando(false);
    }
  }

  async function exportar() {
    if (faltando.length)
      return void toast.error(
        `Informe uma Quantidade maior que zero para: ${faltando.join(", ")}.`,
      );
    setExportando(true);
    try {
      await generatePedidoPDF({ client: clienteAtual, pedido, items });
    } catch (e) {
      toast.error(mensagemDe(e, "Falha ao gerar o PDF."));
    } finally {
      setExportando(false);
    }
  }

  async function sincronizar() {
    if (!req) return;
    if (!pedido.numeroPedido.trim())
      return void toast.error("Salve o pedido antes de sincronizar: o número é gerado ao salvar.");
    if (faltando.length)
      return void toast.error(
        `Informe uma Quantidade maior que zero para: ${faltando.join(", ")}.`,
      );
    setEnviando(true);
    try {
      const atual: PackagingRequest = { ...req, client: clienteAtual, items, pedido };
      const res = await enviarPedidoMondayFn({
        data: { request: atual, mondayPedidoItemIds: req.mondayPedidoItemIds },
      });
      const novoPedido = {
        ...pedido,
        mondayBoardId: res.boardId,
        mondaySyncedAt: new Date().toISOString(),
      };
      const sincronizado: PackagingRequest = {
        ...atual,
        pedido: novoPedido,
        mondayPedidoItemIds: res.itemRefs,
      };
      await saveRequestFn({ data: { request: sincronizado } });
      await updateRequestMondayPedidoItemIdsFn({
        data: { id: req.id, mondayPedidoItemIds: res.itemRefs },
      });
      setPedido(novoPedido);
      setReq(sincronizado);
      toast.success("Pedido sincronizado no quadro do cliente no Monday.");
      res.warnings.forEach((w) => toast.warning(w));
    } catch (e) {
      toast.error(mensagemDe(e, "Falha ao sincronizar com o Monday."));
    } finally {
      setEnviando(false);
    }
  }

  const orig = req.client;
  const complementar =
    !orig.nomeFantasia || !orig.inscricaoEstadual || !orig.email || !orig.enderecoEntrega;
  const botaoSalvar = (
    <Button onClick={salvar} disabled={salvando || faltando.length > 0}>
      {salvando ? <LoaderCircle aria-hidden className="animate-spin" /> : <Save aria-hidden />}
      {salvando ? "Salvando…" : "Salvar alterações"}
    </Button>
  );

  return (
    <Pagina
      modulo={modulo}
      sobretitulo="Comercial · Pedidos"
      titulo={pedido.numeroPedido ? `Pedido ${pedido.numeroPedido}` : "Pedido"}
      descricao={`${clienteAtual.nomeFantasia || clienteAtual.name || "Cliente"} · Conferência dos itens e dados comerciais.`}
      acoes={
        <>
          {voltar}
          <Button variant="outline" onClick={exportar} disabled={exportando || faltando.length > 0}>
            {exportando ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <Printer aria-hidden />
            )}
            {exportando ? "Gerando…" : "Exportar PDF do pedido"}
          </Button>
          <Button
            variant="outline"
            onClick={sincronizar}
            disabled={enviando || faltando.length > 0}
          >
            {enviando ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <CloudUpload aria-hidden />
            )}
            {enviando ? "Sincronizando…" : "Sincronizar com o Monday"}
          </Button>
          {botaoSalvar}
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2 texto-small text-muted-foreground">
        <span className="texto-codigo">{req.id}</span>
        <Selo>S.O.D.: {req.status}</Selo>
        <SeloStatusPedido status={statusDoPedido(req)} />
        {req.origemRegistro !== "PEDIDO" && !req.semSod ? (
          <Link
            to="/$modulo/$secao/$id"
            params={{ modulo: "comercial", secao: "sod", id: req.id }}
            className="text-primary underline-offset-4 hover:underline"
          >
            Abrir S.O.D.
          </Link>
        ) : null}
        {pedido.mondaySyncedAt ? (
          <span>
            Monday: última sincronização em{" "}
            {new Date(pedido.mondaySyncedAt).toLocaleString("pt-BR")}
          </span>
        ) : null}
      </div>

      {faltando.length > 0 ? (
        <Aviso tom="erro">Informe uma Quantidade maior que zero para: {faltando.join(", ")}.</Aviso>
      ) : null}

      {complementar ? (
        <Bloco
          titulo="Complementar dados do cliente"
          descricao="Campos pendentes do cadastro: preencha aqui para constar no pedido."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {!orig.nomeFantasia ? (
              <Rotulado rotulo="Nome fantasia">
                <Input
                  value={clienteAtual.nomeFantasia ?? ""}
                  onChange={(e) => setCliente({ nomeFantasia: e.target.value })}
                />
              </Rotulado>
            ) : null}
            {!orig.inscricaoEstadual ? (
              <Rotulado rotulo="Inscrição estadual">
                <Input
                  value={clienteAtual.inscricaoEstadual ?? ""}
                  onChange={(e) => setCliente({ inscricaoEstadual: e.target.value })}
                />
              </Rotulado>
            ) : null}
            {!orig.email ? (
              <Rotulado rotulo="E-mail">
                <Input
                  type="email"
                  value={clienteAtual.email ?? ""}
                  onChange={(e) => setCliente({ email: e.target.value })}
                />
              </Rotulado>
            ) : null}
            {!orig.enderecoEntrega ? (
              <Rotulado rotulo="Endereço de entrega" className="sm:col-span-2">
                <Input
                  value={clienteAtual.enderecoEntrega ?? ""}
                  onChange={(e) => setCliente({ enderecoEntrega: e.target.value })}
                />
              </Rotulado>
            ) : null}
          </div>
        </Bloco>
      ) : null}

      <Bloco titulo={`Itens do pedido (${items.length})`}>
        <div className="flex flex-col gap-4">
          {items.map((it, idx) => {
            const material = MATERIALS.find((m) => m.id === it.material)?.label ?? it.material;
            const acabamentos = it.finishings
              .map((f) => FINISHINGS.find((x) => x.id === f)?.label ?? f)
              .join(", ");
            return (
              <article key={it.itemId} className="rounded-md border border-border p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="flex flex-wrap items-center gap-2 peso-titulo">
                    #{idx + 1} {rotuloItem(it)}
                    {it.necessitaMockup ? (
                      <Selo tom="laranja">
                        <PackageOpen aria-hidden className="mr-1 size-icone-sm" />
                        Requer mockup em branco
                      </Selo>
                    ) : null}
                    {it.guiaOP ? <Selo tom="marinho">Guia O.P. {it.guiaOP}</Selo> : null}
                  </h3>
                  <span className="texto-small text-muted-foreground">
                    Tiragens da S.O.D.: {it.quantity || "—"}
                  </span>
                </div>
                <dl className="mt-2 grid gap-x-6 gap-y-1 texto-small text-muted-foreground sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <dt className="inline peso-medio">Dimensões: </dt>
                    <dd className="inline">
                      {it.length}×{it.width}×{it.height} mm
                    </dd>
                  </div>
                  <div>
                    <dt className="inline peso-medio">Material: </dt>
                    <dd className="inline">{material || "—"}</dd>
                  </div>
                  <div>
                    <dt className="inline peso-medio">Cores: </dt>
                    <dd className="inline">{it.cores || "—"}</dd>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <dt className="inline peso-medio">Acabamentos: </dt>
                    <dd className="inline">{acabamentos || "—"}</dd>
                  </div>
                </dl>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Rotulado rotulo="Código do item">
                    <Input
                      value={it.codigoItem ?? ""}
                      placeholder="EMPY4016"
                      onChange={(e) => setItem(it.itemId, { codigoItem: e.target.value })}
                    />
                  </Rotulado>
                  <Rotulado rotulo="Quantidade *">
                    <Input
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={it.quantidadeConfirmada ?? ""}
                      placeholder="Ex.: 5000"
                      onChange={(e) =>
                        setItem(it.itemId, { quantidadeConfirmada: numOuVazio(e.target.value) })
                      }
                    />
                  </Rotulado>
                  <Rotulado rotulo="Valor unitário (R$)">
                    <Input
                      type="number"
                      min={0}
                      step="0.0001"
                      value={it.valorUnitario ?? ""}
                      onChange={(e) =>
                        setItem(it.itemId, { valorUnitario: numOuVazio(e.target.value) })
                      }
                    />
                  </Rotulado>
                  <Rotulado rotulo="% IPI">
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={it.ipiPercent ?? ""}
                      onChange={(e) =>
                        setItem(it.itemId, { ipiPercent: numOuVazio(e.target.value) })
                      }
                    />
                  </Rotulado>
                </div>
              </article>
            );
          })}
          {items.length === 0 ? (
            <p className="text-muted-foreground">Nenhuma embalagem cadastrada.</p>
          ) : null}
        </div>
      </Bloco>

      <Bloco titulo="Dados do pedido">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Rotulado rotulo="Número do pedido">
            <Input
              disabled
              readOnly
              value={pedido.numeroPedido || "Gerado automaticamente ao salvar"}
            />
          </Rotulado>
          <Rotulado rotulo="Nº pedido do cliente (opcional)">
            <Input
              value={pedido.poCliente ?? ""}
              placeholder="Ex.: 061182"
              onChange={(e) => setPedido({ ...pedido, poCliente: e.target.value })}
            />
          </Rotulado>
          <Rotulado rotulo="Data de entrada">
            <Input
              type="date"
              value={pedido.dataEntrada}
              onChange={(e) => setPedido({ ...pedido, dataEntrada: e.target.value })}
            />
          </Rotulado>
          <Rotulado rotulo="Previsão de entrega">
            <Input
              type="date"
              value={pedido.previsaoEntrega}
              onChange={(e) => setPedido({ ...pedido, previsaoEntrega: e.target.value })}
            />
          </Rotulado>
          <Rotulado rotulo="Via de faturamento">
            <SelectNativo
              value={pedido.viaFaturamento}
              onChange={(e) => setPedido({ ...pedido, viaFaturamento: e.target.value })}
            >
              <option value="">Selecione…</option>
              {VIAS_FATURAMENTO.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </SelectNativo>
          </Rotulado>
          <Rotulado rotulo="Tipo de nota">
            <SelectNativo
              value={pedido.tipoNota}
              onChange={(e) => setPedido({ ...pedido, tipoNota: e.target.value })}
            >
              <option value="">Selecione…</option>
              {TIPOS_NOTA.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </SelectNativo>
          </Rotulado>
          <Rotulado rotulo="% IPI (padrão)" ajuda="Aplica-se apenas aos itens sem %IPI preenchido.">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={pedido.ipiPercent ?? ""}
              onChange={(e) => ipiPadrao(e.target.value)}
            />
          </Rotulado>
          <Rotulado rotulo="% de entrada (opcional)">
            <Input
              type="number"
              min={0}
              max={100}
              step="0.01"
              placeholder="Ex.: 30"
              value={pedido.percentualEntrada ?? ""}
              onChange={(e) =>
                setPedido({
                  ...pedido,
                  percentualEntrada: e.target.value === "" ? null : Number(e.target.value),
                })
              }
            />
          </Rotulado>
          <Rotulado rotulo="Observações" className="sm:col-span-2 lg:col-span-3">
            <Textarea
              rows={3}
              value={pedido.observacoes ?? ""}
              onChange={(e) => setPedido({ ...pedido, observacoes: e.target.value })}
            />
          </Rotulado>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Total rotulo="Subtotal sem IPI" valor={brl(totais.sem)} />
          <Total rotulo="Valor total do IPI" valor={brl(totais.ipi)} />
          <Total rotulo="Total do pedido com IPI" valor={brl(totais.total)} destaque />
          {entrada.valorEntrada !== null ? (
            <>
              <Total
                rotulo={`Valor da entrada (${entrada.percentualEntrada!.toLocaleString("pt-BR")}%)`}
                apoio="Calculado sobre o subtotal sem IPI"
                valor={brl(entrada.valorEntrada)}
                destaque
              />
              <Total rotulo="Saldo restante" valor={brl(entrada.saldoRestante ?? 0)} />
            </>
          ) : null}
        </div>
      </Bloco>

      <div className="flex justify-end gap-2">{botaoSalvar}</div>
    </Pagina>
  );
}
