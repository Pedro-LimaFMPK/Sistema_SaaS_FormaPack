import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Copy, FileDown, LoaderCircle, PackagePlus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import { syncClientMasterFn } from "@/lib/s1/clients.functions";
import { brl, parseQuantities } from "@/lib/s1/orcamento-calc";
import { calcEntrada } from "@/lib/s1/pedido-entrada";
import { saveRequestFn } from "@/lib/s1/requests.functions";
import {
  emptyClient,
  newOrderId,
  type ClientData,
  type PackagingRequest,
  type PedidoData,
  type RequestItem,
} from "@/lib/s1/requests";
import { Bloco, Rotulado, Total, formatarData, mensagemDe } from "./comum";
import { FormularioCliente } from "./FormularioCliente";
import { TIPOS_NOTA, VIAS_FATURAMENTO } from "./TelaPedido";

/**
 * Porte de S1 UnifiedOrderGenerator ("Gerador unificado de pedido"): novo
 * pedido do zero ou a partir de uma S.O.D. ("Puxar dados de uma S.O.D."),
 * e edição de pedido existente. O número e as Guias O.P. vêm do banco.
 */
type ItemRascunho = {
  id: string;
  codigo: string;
  nome: string;
  quantidade: string;
  valorUnitario: string;
  ipi: string;
  origem?: RequestItem;
};

type PedidoRascunho = {
  dataEntrada: string;
  previsaoEntrega: string;
  numeroPedido: string;
  poCliente: string;
  guiaOP: string;
  ipiGlobal: string;
  viaFaturamento: string;
  tipoNota: string;
  percentualEntrada: string;
  observacoes: string;
};

const hoje = () => new Date().toISOString().slice(0, 10);
const pedidoVazio = (): PedidoRascunho => ({
  dataEntrada: hoje(),
  previsaoEntrega: "",
  numeroPedido: "",
  poCliente: "",
  guiaOP: "",
  ipiGlobal: "",
  viaFaturamento: "",
  tipoNota: "",
  percentualEntrada: "",
  observacoes: "",
});
const itemVazio = (): ItemRascunho => ({
  id: crypto.randomUUID(),
  codigo: "",
  nome: "",
  quantidade: "",
  valorUnitario: "",
  ipi: "",
});
const texto = (v: number | undefined | null) => (v === undefined || v === null ? "" : String(v));

export function GeradorPedido({
  inicial,
  requests,
  aoFechar,
  aoSalvar,
}: {
  inicial?: PackagingRequest;
  requests: PackagingRequest[];
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const [cliente, setCliente] = useState<ClientData>(() =>
    inicial ? { ...emptyClient(), ...inicial.client } : emptyClient(),
  );
  const [pedido, setPedido] = useState<PedidoRascunho>(() => {
    const p = inicial?.pedido;
    if (!p) return pedidoVazio();
    return {
      dataEntrada: p.dataEntrada || hoje(),
      previsaoEntrega: p.previsaoEntrega || "",
      numeroPedido: p.numeroPedido || "",
      poCliente: p.poCliente || "",
      guiaOP: p.guiaOP || "",
      ipiGlobal: p.ipiPercent ? String(p.ipiPercent) : "",
      viaFaturamento: p.viaFaturamento || "",
      tipoNota: p.tipoNota || "",
      percentualEntrada: p.percentualEntrada ? String(p.percentualEntrada) : "",
      observacoes: p.observacoes || "",
    };
  });
  const [itens, setItens] = useState<ItemRascunho[]>(() =>
    inicial?.items.length
      ? inicial.items.map((it) => ({
          id: it.itemId ?? crypto.randomUUID(),
          codigo: it.codigoItem ?? "",
          nome: it.nomeProduto ?? "",
          quantidade: texto(it.quantidadeConfirmada),
          valorUnitario: texto(it.valorUnitario),
          ipi: texto(it.ipiPercent),
          origem: it,
        }))
      : [itemVazio()],
  );
  const [sodOrigem, setSodOrigem] = useState<PackagingRequest | null>(inicial ?? null);
  const [escolhendoSod, setEscolhendoSod] = useState(false);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !escolhendoSod && aoFechar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aoFechar, escolhendoSod]);

  const mudarPedido = (patch: Partial<PedidoRascunho>) => setPedido((p) => ({ ...p, ...patch }));
  const mudarItem = (id: string, patch: Partial<ItemRascunho>) =>
    setItens((l) => l.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  const totais = useMemo(
    () =>
      itens.reduce(
        (s, it) => {
          const subtotal = (Number(it.quantidade) || 0) * (Number(it.valorUnitario) || 0);
          const taxa = Number(it.ipi === "" ? pedido.ipiGlobal : it.ipi) || 0;
          const imposto = (subtotal * taxa) / 100;
          return {
            subtotal: s.subtotal + subtotal,
            imposto: s.imposto + imposto,
            total: s.total + subtotal + imposto,
          };
        },
        { subtotal: 0, imposto: 0, total: 0 },
      ),
    [itens, pedido.ipiGlobal],
  );
  const entrada = useMemo(
    () => calcEntrada(totais.subtotal, totais.total, pedido.percentualEntrada),
    [totais.subtotal, totais.total, pedido.percentualEntrada],
  );

  function importarSod(req: PackagingRequest) {
    const mapeados = req.items.map((it) => ({
      id: crypto.randomUUID(),
      codigo: it.codigoItem ?? "",
      nome: it.nomeProduto || "Item sem nome",
      quantidade: String(it.quantidadeConfirmada ?? parseQuantities(it.quantity)[0] ?? ""),
      valorUnitario: texto(it.valorUnitario),
      ipi: texto(it.ipiPercent),
      origem: it,
    }));
    const observacoes = req.items
      .map((it) => it.observations?.trim())
      .filter(Boolean)
      .join("\n\n");
    setCliente({ ...emptyClient(), ...req.client });
    setItens(mapeados.length ? mapeados : [itemVazio()]);
    setPedido((p) => ({
      ...p,
      observacoes: req.pedido?.observacoes || observacoes,
      ipiGlobal: req.pedido?.ipiPercent === undefined ? p.ipiGlobal : String(req.pedido.ipiPercent),
    }));
    setSodOrigem(req);
    setEscolhendoSod(false);
    toast.success(`Dados da S.O.D. ${req.id} carregados.`);
  }

  function duplicar(id: string) {
    setItens((l) => {
      const i = l.findIndex((x) => x.id === id);
      const orig = l[i]!;
      const novoId = crypto.randomUUID();
      const copia: ItemRascunho = {
        ...orig,
        id: novoId,
        origem: orig.origem
          ? ({ ...orig.origem, itemId: novoId, guiaOP: undefined } as RequestItem)
          : undefined,
      };
      return [...l.slice(0, i + 1), copia, ...l.slice(i + 1)];
    });
    toast.success("Item duplicado.");
  }

  async function salvar() {
    if (!cliente.name.trim()) return void toast.error("Informe a razão social do cliente.");
    if (!itens.length || itens.some((it) => !it.nome.trim() || Number(it.quantidade) <= 0))
      return void toast.error("Preencha o nome e a quantidade de todos os itens.");
    setSalvando(true);
    try {
      const mestre = await syncClientMasterFn({
        data: { client: cliente, mode: cliente.clienteId ? "existente" : "novo" },
      });
      const client = { ...cliente, clienteId: mestre.id, codigoCliente: mestre.codigoCliente };
      const items: RequestItem[] = itens.map((it) => ({
        ...(it.origem ??
          ({
            modelId: "cartucho-simples",
            nomeProduto: it.nome,
            length: 0,
            width: 0,
            height: 0,
            material: "",
            gramatura: "",
            cores: "",
            quantity: it.quantidade,
            finishings: [],
            observations: "",
            attachments: [],
          } as unknown as RequestItem)),
        itemId: it.origem?.itemId ?? it.id,
        nomeProduto: it.nome.trim(),
        codigoItem: it.codigo.trim(),
        quantidadeConfirmada: Number(it.quantidade),
        valorUnitario: Number(it.valorUnitario) || 0,
        ipiPercent: Number(it.ipi === "" ? pedido.ipiGlobal : it.ipi) || 0,
      }));
      const dadosPedido: PedidoData = {
        numeroPedido: pedido.numeroPedido.trim(),
        poCliente: pedido.poCliente.trim() || undefined,
        guiaOP: pedido.guiaOP.trim(),
        dataEntrada: pedido.dataEntrada,
        previsaoEntrega: pedido.previsaoEntrega,
        viaFaturamento: pedido.viaFaturamento,
        tipoNota: pedido.tipoNota,
        ipiPercent: Number(pedido.ipiGlobal) || 0,
        observacoes: pedido.observacoes.trim(),
        subtotalSemIpi: totais.subtotal,
        valorTotalIpi: totais.imposto,
        valorTotalPedido: totais.total,
        ...entrada,
        statusPedido: sodOrigem?.pedido?.statusPedido ?? "Aguardando PCP",
      };
      const agora = new Date().toISOString();
      const salvo = {
        ...(sodOrigem ?? {}),
        id: sodOrigem?.id ?? newOrderId(),
        client,
        items,
        pedido: dadosPedido,
        status: "Pedido Confirmado",
        createdAt: sodOrigem?.createdAt ?? agora,
        updatedAt: agora,
        origemRegistro: sodOrigem?.origemRegistro ?? "PEDIDO",
        semSod: sodOrigem?.semSod ?? true,
      } as PackagingRequest;
      const res = await saveRequestFn({ data: { request: salvo } });
      toast.success(`Pedido ${res.pedido?.numeroPedido ?? ""} salvo.`);
      aoSalvar();
    } catch (e) {
      toast.error(mensagemDe(e, "Falha ao salvar o pedido."));
    } finally {
      setSalvando(false);
    }
  }

  const adicionar = () => setItens((l) => [...l, itemVazio()]);

  // Portal no <body>: dentro da página, um ancestral animado com transform
  // fazia o `fixed` ancorar nele e a tela do gerador aparecia cortada.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gerador-titulo"
      className="fixed inset-0 z-40 overflow-y-auto bg-background"
    >
      <header className="sticky top-0 z-10 border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              onClick={aoFechar}
              aria-label="Voltar para pedidos"
              title="Voltar"
            >
              <ArrowLeft aria-hidden />
            </Button>
            <div>
              <p className="texto-rotulo text-destaque">
                {inicial ? "Editar pedido" : "Novo pedido"}
              </p>
              <h1 id="gerador-titulo" className="texto-h2">
                Gerador unificado de pedido
              </h1>
              {sodOrigem ? (
                <p className="texto-small text-muted-foreground">Origem: {sodOrigem.id}</p>
              ) : null}
            </div>
          </div>
          <Button variant="outline" onClick={() => setEscolhendoSod(true)}>
            <FileDown aria-hidden />
            Puxar dados de uma S.O.D.
          </Button>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-5 px-6 py-6">
        <Bloco numero="1" titulo="Dados do cliente">
          <FormularioCliente key={sodOrigem?.id ?? "novo"} value={cliente} onChange={setCliente} />
        </Bloco>

        <Bloco numero="2" titulo="Pedido">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Rotulado rotulo="Data de entrada">
              <Input
                type="date"
                value={pedido.dataEntrada}
                onChange={(e) => mudarPedido({ dataEntrada: e.target.value })}
              />
            </Rotulado>
            <Rotulado rotulo="Previsão de entrega">
              <Input
                type="date"
                value={pedido.previsaoEntrega}
                onChange={(e) => mudarPedido({ previsaoEntrega: e.target.value })}
              />
            </Rotulado>
            <Rotulado rotulo="Nº do pedido">
              <Input
                disabled
                readOnly
                value={pedido.numeroPedido || "Gerado automaticamente ao salvar"}
              />
            </Rotulado>
            <Rotulado rotulo="Nº pedido do cliente (opcional)">
              <Input
                value={pedido.poCliente}
                placeholder="Ex.: 061182"
                onChange={(e) => mudarPedido({ poCliente: e.target.value })}
              />
            </Rotulado>
          </div>
        </Bloco>

        <Bloco
          numero="3"
          titulo="Itens do pedido"
          acoes={
            <Button variant="outline" size="sm" onClick={adicionar}>
              <PackagePlus aria-hidden />
              Adicionar item
            </Button>
          }
        >
          <div className="flex flex-col gap-3">
            {itens.map((it, i) => {
              const subtotal = (Number(it.quantidade) || 0) * (Number(it.valorUnitario) || 0);
              const taxa = Number(it.ipi === "" ? pedido.ipiGlobal : it.ipi) || 0;
              return (
                <div key={it.id} className="rounded-md border border-border bg-muted/40 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="texto-rotulo text-muted-foreground">
                      Item {i + 1}
                      {it.origem?.guiaOP ? ` · Guia O.P. ${it.origem.guiaOP}` : ""}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => duplicar(it.id)}
                        aria-label={`Duplicar item ${i + 1}`}
                        title="Duplicar item"
                      >
                        <Copy aria-hidden />
                      </Button>
                      {itens.length > 1 ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive"
                          onClick={() => setItens((l) => l.filter((x) => x.id !== it.id))}
                          aria-label={`Remover item ${i + 1}`}
                          title="Remover item"
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    <Rotulado rotulo="Código">
                      <Input
                        value={it.codigo}
                        onChange={(e) => mudarItem(it.id, { codigo: e.target.value })}
                      />
                    </Rotulado>
                    <Rotulado rotulo="Nome">
                      <Input
                        value={it.nome}
                        onChange={(e) => mudarItem(it.id, { nome: e.target.value })}
                      />
                    </Rotulado>
                    <Rotulado rotulo="Quantidade">
                      <Input
                        type="number"
                        min="1"
                        value={it.quantidade}
                        onChange={(e) => mudarItem(it.id, { quantidade: e.target.value })}
                      />
                    </Rotulado>
                    <Rotulado rotulo="Valor unitário (R$)">
                      <Input
                        type="number"
                        min="0"
                        step="0.0001"
                        value={it.valorUnitario}
                        onChange={(e) => mudarItem(it.id, { valorUnitario: e.target.value })}
                      />
                    </Rotulado>
                    <Rotulado rotulo="% IPI">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={it.ipi}
                        placeholder={pedido.ipiGlobal || "Global"}
                        onChange={(e) => mudarItem(it.id, { ipi: e.target.value })}
                      />
                    </Rotulado>
                  </div>
                  <p className="mt-3 text-right texto-small text-muted-foreground">
                    Total do item:{" "}
                    <strong className="num text-foreground">
                      {brl(subtotal * (1 + taxa / 100))}
                    </strong>
                  </p>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex flex-col items-end gap-2">
            <Button variant="outline" size="sm" onClick={adicionar}>
              <PackagePlus aria-hidden />
              Adicionar item
            </Button>
            <p className="texto-small text-muted-foreground">
              Quantidade total de itens/berços:{" "}
              {itens.reduce((s, it) => s + (Number(it.quantidade) || 0), 0).toLocaleString("pt-BR")}
            </p>
          </div>
        </Bloco>

        <Bloco numero="4" titulo="Financeiro">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Rotulado rotulo="% IPI global">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={pedido.ipiGlobal}
                onChange={(e) => mudarPedido({ ipiGlobal: e.target.value })}
              />
            </Rotulado>
            <Rotulado rotulo="Via de faturamento">
              <SelectNativo
                value={pedido.viaFaturamento}
                onChange={(e) => mudarPedido({ viaFaturamento: e.target.value })}
              >
                <option value="">Selecione</option>
                {VIAS_FATURAMENTO.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </SelectNativo>
            </Rotulado>
            <Rotulado rotulo="Tipo de nota">
              <SelectNativo
                value={pedido.tipoNota}
                onChange={(e) => mudarPedido({ tipoNota: e.target.value })}
              >
                <option value="">Selecione</option>
                {TIPOS_NOTA.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </SelectNativo>
            </Rotulado>
            <Rotulado rotulo="% de entrada (opcional)">
              <Input
                type="number"
                min="0"
                max="100"
                step="0.01"
                placeholder="Ex.: 30"
                value={pedido.percentualEntrada}
                onChange={(e) => mudarPedido({ percentualEntrada: e.target.value })}
              />
            </Rotulado>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Total rotulo="Subtotal sem IPI" valor={brl(totais.subtotal)} />
            <Total rotulo="Valor total do IPI" valor={brl(totais.imposto)} />
            <Total rotulo="Total do pedido com IPI" valor={brl(totais.total)} destaque />
          </div>
          {entrada.valorEntrada !== null ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Total
                rotulo={`Valor da entrada (${entrada.percentualEntrada!.toLocaleString("pt-BR")}%)`}
                apoio="Calculado sobre o subtotal sem IPI"
                valor={brl(entrada.valorEntrada)}
                destaque
              />
              <Total rotulo="Saldo restante" valor={brl(entrada.saldoRestante ?? 0)} />
            </div>
          ) : null}
        </Bloco>

        <Bloco numero="5" titulo="Observações gerais">
          <Textarea
            rows={5}
            value={pedido.observacoes}
            onChange={(e) => mudarPedido({ observacoes: e.target.value })}
            aria-label="Observações gerais"
          />
        </Bloco>

        <div className="flex justify-end gap-2 border-t border-border pt-5">
          <Button variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button onClick={salvar} disabled={salvando}>
            {salvando ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
            {salvando ? "Salvando…" : "Salvar pedido"}
          </Button>
        </div>
      </main>

      <EscolherSod
        aberto={escolhendoSod}
        requests={requests}
        aoFechar={() => setEscolhendoSod(false)}
        aoEscolher={importarSod}
      />
    </div>,
    document.body,
  );
}

/** S1 SodPicker: busca por número, cliente ou produto (só S.O.D. de verdade). */
function EscolherSod({
  aberto,
  requests,
  aoFechar,
  aoEscolher,
}: {
  aberto: boolean;
  requests: PackagingRequest[];
  aoFechar: () => void;
  aoEscolher: (r: PackagingRequest) => void;
}) {
  const [termo, setTermo] = useState("");
  const sods = useMemo(() => {
    const t = termo.trim().toLocaleLowerCase("pt-BR");
    return requests
      .filter((r) => (r.origemRegistro ?? "SOD") === "SOD" && !r.semSod)
      .filter(
        (r) =>
          !t ||
          r.id.toLowerCase().includes(t) ||
          r.client.name.toLocaleLowerCase("pt-BR").includes(t) ||
          r.items.some((i) => (i.nomeProduto ?? "").toLocaleLowerCase("pt-BR").includes(t)),
      );
  }, [termo, requests]);
  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent className="flex max-h-[85vh] w-[min(94vw,48rem)] flex-col p-0">
        <header className="border-b border-border px-6 py-5">
          <DialogTitle className="texto-h3">Puxar dados de uma S.O.D.</DialogTitle>
          <DialogDescription className="texto-small text-muted-foreground">
            Busque pelo número, cliente ou produto.
          </DialogDescription>
        </header>
        <div className="border-b border-border p-4">
          <label className="relative block">
            <span className="sr-only">Buscar S.O.D.</span>
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
            />
            <Input
              autoFocus
              className="pl-9"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder="Número da S.O.D., cliente ou produto"
            />
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {sods.map((r) => (
            <button
              type="button"
              key={r.id}
              onClick={() => aoEscolher(r)}
              className="mb-2 grid w-full gap-2 rounded-md border border-border p-4 text-left fluido hover:border-primary hover:bg-muted sm:grid-cols-[9rem_1fr_auto]"
            >
              <span className="texto-codigo text-primary">{r.id}</span>
              <span className="min-w-0">
                <strong className="block truncate">
                  {r.client.name || "Cliente não informado"}
                </strong>
                <span className="block truncate texto-small text-muted-foreground">
                  {r.items
                    .map((i) => i.nomeProduto)
                    .filter(Boolean)
                    .join(", ") || "Sem produtos"}
                </span>
              </span>
              <span className="texto-small text-muted-foreground">
                {formatarData(r.createdAt)} · {r.status}
              </span>
            </button>
          ))}
          {sods.length === 0 ? (
            <p className="py-12 text-center text-muted-foreground">Nenhuma S.O.D. encontrada.</p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
