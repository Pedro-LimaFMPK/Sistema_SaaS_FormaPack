import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileText, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ds/Card";
import { DialogoConfirmar } from "@/components/ds/DialogoFormulario";
import { Field } from "@/components/ds/Field";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import { syncClientMasterFn } from "@/lib/s1/clients.functions";
import { generatePedidoPDF } from "@/lib/s1/pedido-pdf";
import {
  emptyClient,
  newRequestId,
  type ClientData,
  type PackagingRequest,
  type PedidoData,
  type RequestItem,
} from "@/lib/s1/requests";
import { saveRequestFn } from "@/lib/s1/requests.functions";
import type { PropsTela } from "@/telas/registro";
import { ClientForm } from "./ClientForm";
import {
  TIPOS_NOTA,
  VIAS_FATURAMENTO,
  aplicarIpiPadrao,
  itemRepeticaoEmBranco,
  itensSemQuantidade,
  pedidoEmBranco,
  validarRepeticao,
} from "./regras";

const numero = (v: string) => (v === "" ? undefined : Number(v));

/**
 * Porte de S1 /repeticao/nova ("Novo Item de Repetição"): pedido direto, sem
 * engenharia. Salva como "Pedido Confirmado" e abre o pedido (frente B).
 */
export default function TelaRepeticao({ modulo }: PropsTela) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [client, setClient] = useState<ClientData>(emptyClient);
  const [pedido, setPedido] = useState<PedidoData>(pedidoEmBranco);
  const [items, setItems] = useState<RequestItem[]>(() => [itemRepeticaoEmBranco()]);
  const [salvando, setSalvando] = useState(false);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const salvar = useServerFn(saveRequestFn);
  const sincronizarCliente = useServerFn(syncClientMasterFn);

  const faltando = itensSemQuantidade(items);
  const mudarItem = (itemId: string, patch: Partial<RequestItem>) =>
    setItems((l) => l.map((it) => (it.itemId === itemId ? { ...it, ...patch } : it)));

  async function exportarPdf() {
    if (faltando.length)
      return void toast.error(
        `Informe uma Quantidade maior que zero para: ${faltando.join(", ")}.`,
      );
    try {
      await generatePedidoPDF({ client, pedido, items });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao gerar o PDF");
    }
  }

  async function salvarPedido() {
    const erro = validarRepeticao(client.name, items);
    if (erro) return void toast.error(erro);
    setSalvando(true);
    const id = newRequestId();
    const agora = new Date().toISOString();
    const req: PackagingRequest = {
      id,
      createdAt: agora,
      updatedAt: agora,
      status: "Pedido Confirmado",
      client,
      items,
      pedido,
      semSod: true,
    };
    try {
      const master = await sincronizarCliente({
        data: { client, mode: client.clienteId ? "existente" : "novo" },
      });
      req.client = { ...client, clienteId: master.id, codigoCliente: master.codigoCliente };
      await salvar({ data: { request: req } });
      void qc.invalidateQueries({ queryKey: ["sod"] });
      toast.success(`Pedido de repetição ${id} criado.`);
      void navigate({ href: `/comercial/pedidos/${encodeURIComponent(id)}` });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao salvar o pedido");
      setSalvando(false);
    }
  }

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo="Novo item de repetição"
      descricao="Para embalagens recorrentes cujo desenvolvimento já existe. Não há etapa de engenharia — o Código do Item é a referência que liga ao desenvolvimento anterior."
      acoes={
        <>
          <Button asChild variant="ghost">
            <Link to="/$modulo/$secao" params={{ modulo: "comercial", secao: "sod" }}>
              <ArrowLeft aria-hidden />
              Solicitações
            </Link>
          </Button>
          <Button
            variant="outline"
            onClick={() => void exportarPdf()}
            disabled={faltando.length > 0}
          >
            <FileText aria-hidden />
            Exportar PDF
          </Button>
          <Button
            variant="destaque"
            onClick={() => void salvarPedido()}
            disabled={salvando || faltando.length > 0}
          >
            <Save aria-hidden />
            {salvando ? "Salvando..." : "Salvar pedido de repetição"}
          </Button>
        </>
      }
    >
      {faltando.length > 0 ? (
        <p
          role="alert"
          className="rounded-md border border-destructive bg-card px-4 py-3 peso-medio text-destructive"
        >
          Informe uma Quantidade maior que zero para: {faltando.join(", ")}.
        </p>
      ) : null}

      <Card className="gap-4">
        <h2 className="texto-h3">Cliente</h2>
        <ClientForm value={client} onChange={setClient} />
      </Card>

      <Card className="gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="texto-h3">Itens</h2>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setItems((l) => [...l, itemRepeticaoEmBranco()])}
          >
            <Plus aria-hidden />
            Adicionar item
          </Button>
        </div>
        <div className="flex flex-col gap-4">
          {items.map((it, idx) => (
            <div
              key={it.itemId}
              className="flex flex-col gap-3 rounded-md border border-border bg-muted p-4"
            >
              <div className="flex items-center justify-between">
                <span className="texto-rotulo text-muted-foreground">Item #{idx + 1}</span>
                {items.length > 1 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    onClick={() => setRemovendo(it.itemId)}
                  >
                    <Trash2 aria-hidden />
                    Remover
                  </Button>
                ) : null}
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                <Field id={`${it.itemId}-nome`} rotulo="Nome do produto" className="lg:col-span-2">
                  <Input
                    value={it.nomeProduto}
                    placeholder="Ex: Cartucho 250ml"
                    onChange={(e) => mudarItem(it.itemId, { nomeProduto: e.target.value })}
                  />
                </Field>
                <Field id={`${it.itemId}-codigo`} rotulo="Código do item *">
                  <Input
                    value={it.codigoItem ?? ""}
                    placeholder="Código legado"
                    onChange={(e) => mudarItem(it.itemId, { codigoItem: e.target.value })}
                  />
                </Field>
                <Field id={`${it.itemId}-qtd`} rotulo="Quantidade *">
                  <Input
                    type="number"
                    min={1}
                    step={1}
                    required
                    inputMode="numeric"
                    value={it.quantidadeConfirmada ?? ""}
                    placeholder="Ex: 5000"
                    onChange={(e) =>
                      mudarItem(it.itemId, { quantidadeConfirmada: numero(e.target.value) })
                    }
                  />
                </Field>
                <Field id={`${it.itemId}-valor`} rotulo="R$ unitário">
                  <Input
                    type="number"
                    min={0}
                    step="0.0001"
                    value={it.valorUnitario ?? ""}
                    onChange={(e) =>
                      mudarItem(it.itemId, { valorUnitario: numero(e.target.value) })
                    }
                  />
                </Field>
                <Field id={`${it.itemId}-ipi`} rotulo="% IPI">
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={it.ipiPercent ?? ""}
                    onChange={(e) => mudarItem(it.itemId, { ipiPercent: numero(e.target.value) })}
                  />
                </Field>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="gap-4">
        <h2 className="texto-h3">Dados do pedido</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field
            id="rep-numero"
            rotulo="Número do pedido"
            ajuda="O número é criado pelo módulo de Pedidos."
          >
            <Input
              value={pedido.numeroPedido || "Gerado automaticamente ao salvar"}
              disabled
              readOnly
            />
          </Field>
          <Field id="rep-entrada" rotulo="Data de entrada">
            <Input
              type="date"
              value={pedido.dataEntrada}
              onChange={(e) => setPedido({ ...pedido, dataEntrada: e.target.value })}
            />
          </Field>
          <Field id="rep-previsao" rotulo="Previsão de entrega">
            <Input
              type="date"
              value={pedido.previsaoEntrega}
              onChange={(e) => setPedido({ ...pedido, previsaoEntrega: e.target.value })}
            />
          </Field>
          <Field id="rep-via" rotulo="Via de faturamento">
            <SelectNativo
              value={pedido.viaFaturamento}
              onChange={(e) => setPedido({ ...pedido, viaFaturamento: e.target.value })}
            >
              <option value="">Selecione…</option>
              {VIAS_FATURAMENTO.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </SelectNativo>
          </Field>
          <Field id="rep-nota" rotulo="Tipo de nota">
            <SelectNativo
              value={pedido.tipoNota}
              onChange={(e) => setPedido({ ...pedido, tipoNota: e.target.value })}
            >
              <option value="">Selecione…</option>
              {TIPOS_NOTA.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </SelectNativo>
          </Field>
          <Field
            id="rep-ipi"
            rotulo="% IPI (padrão)"
            ajuda="Aplica-se apenas aos itens sem %IPI preenchido."
          >
            <Input
              type="number"
              min={0}
              step="0.01"
              value={pedido.ipiPercent ?? ""}
              onChange={(e) => {
                const v = numero(e.target.value);
                setPedido({ ...pedido, ipiPercent: v });
                setItems((l) => aplicarIpiPadrao(l, v));
              }}
            />
          </Field>
          <Field id="rep-obs" rotulo="Observações" className="sm:col-span-2 lg:col-span-3">
            <Textarea
              rows={3}
              value={pedido.observacoes ?? ""}
              onChange={(e) => setPedido({ ...pedido, observacoes: e.target.value })}
            />
          </Field>
        </div>
      </Card>

      <DialogoConfirmar
        aberto={removendo !== null}
        aoFechar={() => setRemovendo(null)}
        titulo="Remover item"
        texto="Tem certeza que deseja remover este item? Esta ação não poderá ser desfeita."
        rotulo="Remover"
        aoConfirmar={() => {
          const id = removendo;
          setRemovendo(null);
          if (id) setItems((l) => l.filter((x) => x.itemId !== id));
        }}
      />
    </Pagina>
  );
}
