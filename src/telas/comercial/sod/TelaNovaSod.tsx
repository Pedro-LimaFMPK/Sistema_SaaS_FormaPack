import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, Paperclip, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ds/Card";
import { DialogoConfirmar } from "@/components/ds/DialogoFormulario";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { syncClientMasterFn } from "@/lib/s1/clients.functions";
import { formatCNPJ } from "@/lib/s1/client-mapping";
import { enviarSodMondayFn } from "@/lib/s1/monday-sod.functions";
import { CATEGORIES, MODELS, finishingLabel, type RuleNotice } from "@/lib/s1/pricing";
import {
  emptyClient,
  newRequestId,
  takeClone,
  type ClientData,
  type PackagingRequest,
  type RequestItem,
} from "@/lib/s1/requests";
import {
  saveRequestFn,
  updateRequestMondayItemIdFn,
  updateRequestMondaySubitemIdsFn,
} from "@/lib/s1/requests.functions";
import { takeMolde } from "@/lib/s1/facas";
import type { PropsTela } from "@/telas/registro";
import { ClientForm } from "./ClientForm";
import { ItemForm } from "./ItemForm";
import { ModelIcon } from "./ModelIcon";
import { duplicarNaLista, itemEmBranco, validarItem } from "./regras";

/** Porte de S1 /nova ("Nova Solicitação de Desenvolvimento"). */
export default function TelaNovaSod({ modulo }: PropsTela) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [client, setClient] = useState<ClientData>(emptyClient);
  const [items, setItems] = useState<RequestItem[]>([]);
  const [editing, setEditing] = useState<RequestItem | null>(null);
  const [revisando, setRevisando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const salvar = useServerFn(saveRequestFn);
  const sincronizarCliente = useServerFn(syncClientMasterFn);
  const enviarMonday = useServerFn(enviarSodMondayFn);
  const salvarItemMonday = useServerFn(updateRequestMondayItemIdFn);
  const salvarSubitensMonday = useServerFn(updateRequestMondaySubitemIdsFn);

  // Pré-carrega uma S.O.D. duplicada a partir do histórico.
  useEffect(() => {
    const clone = takeClone();
    if (!clone) return;
    setClient(clone.client);
    setItems(clone.items);
    toast.info("Dados da S.O.D. clonados! Faça os ajustes necessários e clique em Enviar.");
  }, []);

  // Pré-carrega itens a partir de um molde escolhido no Catálogo de Facas (S1).
  useEffect(() => {
    const molde = takeMolde();
    if (!molde || molde.items.length === 0) return;
    const novos = molde.items.map((m) => ({
      ...itemEmBranco(),
      modelId: m.modelId,
      nomeProduto: m.nomeProduto,
      width: m.width,
      height: m.height,
      length: m.length,
      codigoItem: m.codigoItem,
    }));
    setItems(novos);
    if (novos[0]) setEditing({ ...novos[0] });
    toast.success(`Molde "${molde.nome}" carregado do Catálogo de Facas.`);
  }, []);

  const avisos = (n: RuleNotice[]) =>
    n.forEach((x) => (x.kind === "auto" ? toast.info(x.message) : toast.warning(x.message)));

  const existe = (id: string) => items.some((x) => x.itemId === id);

  function salvarItem() {
    if (!editing) return;
    const erro = validarItem(editing);
    if (erro) return void toast.error(erro);
    const atual = editing;
    setItems((prev) => {
      const i = prev.findIndex((x) => x.itemId === atual.itemId);
      if (i < 0) return [...prev, atual];
      const copy = [...prev];
      copy[i] = atual;
      return copy;
    });
    setEditing(null);
    toast.success("Embalagem adicionada à solicitação.");
  }

  const podeEnviar = Boolean(client.name.trim()) && items.length > 0 && !editing;

  function abrirRevisao() {
    if (!podeEnviar)
      return void toast.error("Preencha o cliente e adicione ao menos uma embalagem.");
    setRevisando(true);
  }

  async function confirmarEnvio() {
    if (enviando) return;
    setEnviando(true);
    const id = newRequestId();
    const agora = new Date().toISOString();
    const req: PackagingRequest = {
      id,
      createdAt: agora,
      updatedAt: agora,
      status: "Aguardando Análise",
      client,
      items,
    };
    try {
      const master = await sincronizarCliente({
        data: { client, mode: client.clienteId ? "existente" : "novo" },
      });
      req.client = { ...client, clienteId: master.id, codigoCliente: master.codigoCliente };
      await salvar({ data: { request: req } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao salvar a solicitação");
      setEnviando(false);
      return;
    }
    // Correção: no S1, uma falha do Monday depois de salvar deixava a tela aberta
    // e reenviar criava outra S.O.D. Agora a S.O.D. salva segue para o detalhe,
    // onde o envio ao Monday pode ser refeito.
    try {
      const r = await enviarMonday({ data: { request: req, mondaySubitemIds: [] } });
      if (!r.configurado) {
        toast.success(`Solicitação ${id} salva.`);
        toast.warning(r.mensagem);
      } else {
        if (r.itemId) await salvarItemMonday({ data: { id, mondayItemId: r.itemId } });
        await salvarSubitensMonday({ data: { id, mondaySubitemIds: r.subitemRefs } });
        toast.success(`Solicitação ${id} enviada ao Monday.com`);
        r.warnings.slice(0, 2).forEach((w) => toast.warning(w));
      }
    } catch (e) {
      toast.success(`Solicitação ${id} salva.`);
      toast.error(
        `O envio ao Monday.com falhou: ${e instanceof Error ? e.message : "erro desconhecido"}. Reenvie pela tela da S.O.D.`,
      );
    }
    void qc.invalidateQueries({ queryKey: ["sod"] });
    void navigate({ to: "/$modulo/$secao/$id", params: { modulo: "comercial", secao: "sod", id } });
  }

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo="Nova solicitação de desenvolvimento"
      descricao="Preencha os dados do cliente e adicione uma ou mais embalagens a serem desenvolvidas."
    >
      <Card className="gap-5">
        <Etapa n={1} titulo="Dados gerais" texto="Preenchido uma vez por solicitação." />
        <ClientForm value={client} onChange={setClient} disabled={!!editing} />
      </Card>

      <Card className="gap-5">
        <Etapa
          n={2}
          titulo="Especificações técnicas"
          texto="Adicione cada embalagem separadamente. Você pode incluir quantas precisar."
        />

        {!editing ? (
          <>
            {items.length === 0 ? (
              <div className="rounded-md border border-dashed border-border bg-muted p-8 text-center texto-small text-muted-foreground">
                Nenhuma embalagem adicionada ainda.
              </div>
            ) : (
              <ul className="flex flex-col gap-3">
                {items.map((it, idx) => (
                  <LinhaItem
                    key={it.itemId}
                    item={it}
                    indice={idx}
                    aoEditar={() => setEditing({ ...it })}
                    aoDuplicar={() => {
                      setItems((p) => duplicarNaLista(p, it.itemId));
                      toast.success(
                        "Embalagem duplicada. Clique em Editar para ajustar as dimensões.",
                      );
                    }}
                    aoRemover={() => setRemovendo(it.itemId)}
                  />
                ))}
              </ul>
            )}
            <Button
              variant="outline"
              className="w-full border-dashed"
              onClick={() => setEditing(itemEmBranco())}
            >
              <Plus aria-hidden />
              Adicionar embalagem
            </Button>
          </>
        ) : (
          <div className="flex flex-col gap-4 rounded-md border border-primary bg-muted p-5">
            <div className="flex items-center justify-between">
              <h3 className="texto-h3">
                {existe(editing.itemId) ? "Editar embalagem" : "Nova embalagem"}
              </h3>
              <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
                <X aria-hidden />
                Fechar
              </Button>
            </div>
            <div className="rounded-md border border-border bg-card p-5">
              <ItemForm
                config={editing}
                itemId={editing.itemId}
                onChange={(c) => setEditing((e) => (e ? { ...e, ...c } : e))}
                onNotices={avisos}
                mode={existe(editing.itemId) ? "edit" : "new"}
                onCancel={() => setEditing(null)}
                onSave={salvarItem}
              />
            </div>
          </div>
        )}
      </Card>

      <div className="sticky bottom-4 z-10">
        <Card className="flex-row flex-wrap items-center justify-between gap-3 shadow-lg">
          <div>
            <p className="peso-titulo">
              {items.length} {items.length === 1 ? "embalagem" : "embalagens"} na solicitação
            </p>
            <p className="texto-small text-muted-foreground">
              {client.name ? `Cliente: ${client.name}` : "Preencha os dados do cliente"}
            </p>
          </div>
          <Button variant="destaque" onClick={abrirRevisao} disabled={!podeEnviar}>
            Revisar solicitação
          </Button>
        </Card>
      </div>

      <Revisao
        aberto={revisando}
        client={client}
        items={items}
        enviando={enviando}
        aoFechar={() => !enviando && setRevisando(false)}
        aoConfirmar={() => void confirmarEnvio()}
      />

      <DialogoConfirmar
        aberto={removendo !== null}
        aoFechar={() => setRemovendo(null)}
        titulo="Remover embalagem"
        texto="Tem certeza que deseja remover esta embalagem? Esta ação não poderá ser desfeita."
        rotulo="Remover"
        aoConfirmar={() => {
          const id = removendo;
          setRemovendo(null);
          if (!id) return;
          setItems((p) => p.filter((x) => x.itemId !== id));
          toast.success("Embalagem removida.");
        }}
      />
    </Pagina>
  );
}

function Etapa({ n, titulo, texto }: { n: number; titulo: string; texto: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary texto-small peso-titulo text-primary-foreground num">
        {n}
      </span>
      <div>
        <h2 className="texto-h3">{titulo}</h2>
        <p className="texto-small text-muted-foreground">{texto}</p>
      </div>
    </div>
  );
}

function resumoItem(item: RequestItem): string {
  return `${item.length}×${item.width}×${item.height} mm · ${item.material || "—"} · ${item.quantity || "—"} un · ${item.cores || "cores n/d"}`;
}

function LinhaItem({
  item,
  indice,
  aoEditar,
  aoDuplicar,
  aoRemover,
}: {
  item: RequestItem;
  indice: number;
  aoEditar: () => void;
  aoDuplicar: () => void;
  aoRemover: () => void;
}) {
  const model = MODELS.find((m) => m.id === item.modelId);
  const acabamentos = item.finishings.map((id) => finishingLabel(id)).filter(Boolean);
  return (
    <li className="flex flex-wrap items-center gap-4 rounded-md border border-border bg-card p-3 fluido hover:border-primary">
      <span className="grid size-14 shrink-0 place-items-center rounded-md bg-muted">
        {model ? <ModelIcon id={model.id} className="size-9 text-muted-foreground" /> : null}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="texto-small text-muted-foreground num">#{indice + 1}</span>
          <h4 className="truncate peso-titulo">{item.nomeProduto || model?.name || "—"}</h4>
          {item.nomeProduto && model?.name ? (
            <span className="truncate texto-small text-muted-foreground">· {model.name}</span>
          ) : null}
          {item.necessitaMockup ? <Selo tom="laranja">Requer mockup em branco</Selo> : null}
        </div>
        <p className="truncate texto-small text-muted-foreground">{resumoItem(item)}</p>
        {acabamentos.length > 0 ? (
          <p className="truncate texto-small text-muted-foreground">
            {acabamentos.length} acabamento(s): {acabamentos.slice(0, 3).join(", ")}
            {acabamentos.length > 3 ? ` +${acabamentos.length - 3}` : ""}
          </p>
        ) : null}
      </div>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" onClick={aoEditar}>
          <Pencil aria-hidden />
          Editar
        </Button>
        <Button variant="secondary" size="sm" onClick={aoDuplicar}>
          <Copy aria-hidden />
          Duplicar
        </Button>
        <Button variant="ghost" size="sm" className="text-destructive" onClick={aoRemover}>
          <Trash2 aria-hidden />
          Remover
        </Button>
      </div>
    </li>
  );
}

function Revisao({
  aberto,
  client,
  items,
  enviando,
  aoFechar,
  aoConfirmar,
}: {
  aberto: boolean;
  client: ClientData;
  items: RequestItem[];
  enviando: boolean;
  aoFechar: () => void;
  aoConfirmar: () => void;
}) {
  const campos: [string, string][] = [
    [
      "Cliente",
      [client.codigoCliente ? `[${client.codigoCliente}]` : "", client.nomeFantasia, client.name]
        .filter(Boolean)
        .join(" — "),
    ],
    ["CNPJ", formatCNPJ(client.cnpj)],
    ["Endereço fiscal", client.address],
    ["Representante", client.representante],
    ["Cond. pagamento", client.condicaoPagamento],
    ["Faturamento", client.faturamento],
    ["E-mails de cobrança", client.email ?? ""],
  ];
  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent className="flex max-h-[90vh] w-[min(94vw,42rem)] flex-col p-0">
        <header className="flex flex-col gap-1 border-b border-border px-6 py-4">
          <p className="texto-rotulo text-destaque">Revisão final</p>
          <DialogTitle className="texto-h3">Confirme os dados antes do envio</DialogTitle>
          <DialogDescription className="sr-only">
            Dados do cliente e embalagens da solicitação.
          </DialogDescription>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
          <section className="flex flex-col gap-2">
            <h3 className="texto-rotulo text-muted-foreground">Dados gerais do cliente</h3>
            <dl className="grid gap-3 rounded-md border border-border bg-muted p-4 sm:grid-cols-2">
              {campos.map(([r, v]) => (
                <div key={r}>
                  <dt className="texto-rotulo text-muted-foreground">{r}</dt>
                  <dd className="peso-medio">{v || "—"}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="texto-rotulo text-muted-foreground">Embalagens ({items.length})</h3>
            <ul className="flex flex-col gap-2">
              {items.map((it, idx) => {
                const model = MODELS.find((m) => m.id === it.modelId);
                const cat = CATEGORIES.find((c) => c.id === model?.category);
                const substrato = it.papelEspecialDetalhe?.trim()
                  ? `${it.material} — ${it.papelEspecialDetalhe.trim()}`
                  : it.material;
                return (
                  <li
                    key={it.itemId}
                    className="flex items-start gap-3 rounded-md border border-border bg-card p-3"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted texto-small peso-titulo text-primary num">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate peso-titulo">{it.nomeProduto || "(sem nome)"}</p>
                      <p className="truncate texto-small text-muted-foreground">
                        {model?.name ?? "—"} · {cat?.label ?? "—"} · {it.length}×{it.width}×
                        {it.height} mm · {it.quantity || "—"} un
                      </p>
                      <p className="truncate texto-small text-muted-foreground">
                        Substrato: {substrato || "—"} · Cores: {it.cores || "—"}
                      </p>
                      {it.hotstampingCor || it.hotRelevoFormato || it.cordaoOutrosDetalhe ? (
                        <p className="texto-small text-muted-foreground">
                          {[
                            it.hotstampingCor && `Hot: ${it.hotstampingCor}`,
                            it.hotRelevoFormato && `Formato: ${it.hotRelevoFormato}`,
                            it.cordaoOutrosDetalhe && `Cordão: ${it.cordaoOutrosDetalhe}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      ) : null}
                    </div>
                    {it.attachments?.length ? (
                      <span className="flex shrink-0 items-center gap-1 texto-small text-primary">
                        <Paperclip aria-hidden className="size-icone-sm" />
                        {it.attachments.length}
                        <span className="sr-only">anexo(s)</span>
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
        <footer className="flex flex-wrap justify-end gap-2 border-t border-border px-6 py-4">
          <Button variant="outline" onClick={aoFechar} disabled={enviando}>
            Voltar e revisar
          </Button>
          <Button variant="destaque" onClick={aoConfirmar} disabled={enviando}>
            {enviando ? <Loader2 aria-hidden className="animate-spin" /> : <Send aria-hidden />}
            {enviando ? "Enviando..." : "Confirmar e enviar"}
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
