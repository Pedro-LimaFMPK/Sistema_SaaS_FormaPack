import { useAcesso } from "@/lib/acesso";
import { printEtiquetas, printRomaneio } from "@/lib/s2/impressao";
import { Fragment, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Printer,
  Trash2,
  Paperclip,
  FileCheck2,
  Truck,
  Pencil,
  Tags,
  PackagePlus,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  List,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/s2/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogoConteudo,
  DialogHeader,
  DialogoTitulo,
  DialogoDescricao,
  DialogFooter,
} from "../ui";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui";
import { DateInput, IssuerDialog } from "../documentos/comum";
import {
  AddressFields,
  ClientPicker,
  ConfirmDeleteDialog,
  type ConfirmTarget,
} from "./componentes";
import {
  ROMANEIO_STATUSES,
  cnpjDigits,
  formatCnpj,
  formatDate,
  itemVolumes,
  volumeLotes,
  expandLotes,
  openPdf,
  uploadPdf,
  useEmissores,
  useProfile,
  useRefreshAll,
  useRomaneios,
  useClientes,
  enderecoCompleto,
  ENDERECO_VAZIO,
  type Cliente,
  type Emissor,
  type Romaneio,
  NF_TIPOS,
  nfPrincipal,
  nfsDoRomaneio,
  formatNfs,
  type NfEntry,
} from "@/lib/s2/gestao";
import { logAudit } from "@/lib/s2/auditoria";
import {
  agruparRomaneiosPorCliente,
  filtrarRomaneios,
  filtrarRomaneiosPorStatus,
  type FiltroStatusRomaneio,
} from "@/lib/s2/romaneios";

/** Rows drawn at a time in the general list; "Carregar mais" adds another batch. */
const ROMANEIOS_POR_PAGINA = 30;

type LoteForm = { boxes: string; units: string };

type ItemForm = {
  product_id: string | null;
  /** Item whose NF balance is already exhausted (read-only, not saved). */
  finalizado?: boolean;
  item_name: string;
  item_code: string;
  order_code: string;
  /** Total invoiced quantity (NF) for this specific product. */
  invoiced_quantity: string;
  /** Batches of boxes: N boxes with M units each. One label per box. */
  lotes: LoteForm[];
  notes: string;
};

const emptyLote: LoteForm = { boxes: "", units: "" };

const emptyItem: ItemForm = {
  product_id: null,
  item_name: "",
  item_code: "",
  order_code: "",
  invoiced_quantity: "",
  lotes: [{ ...emptyLote }],
  notes: "",
};

/** Grouping key of the partial-delivery control: NF number + product name. */
function itemKey(invoice: string | null | undefined, itemName: string) {
  return `${(invoice ?? "").trim().toLowerCase()}||${itemName.trim().toLowerCase()}`;
}

/** Converts the lot rows of the form into valid numeric batches. */
function parseLotes(lotes: LoteForm[]) {
  return lotes
    .map((l) => ({
      boxes: Math.trunc(Number(l.boxes.replace(/\D/g, "")) || 0),
      units: Math.trunc(Number(l.units.replace(/\D/g, "")) || 0),
    }))
    .filter((l) => l.boxes > 0 && l.units > 0);
}
const emptyForm = {
  client_id: "",
  receiver_name: "",
  receiver_cnpj: "",
  ...ENDERECO_VAZIO,
  invoice_number: "",
  invoices: [{ type: "Venda", number: "" }] as NfEntry[],
  invoice_mode: "Informar Número da NF",
  issuer_id: "",
  issue_date: new Date().toISOString().slice(0, 10),
  notes: "",
};

/** Romaneios (S2 /romaneios): emissão, retiradas parciais por NF, impressão e etiquetas. */
export function TelaRomaneios() {
  const { data: romaneios = [], isLoading } = useRomaneios();
  const { data: emissores = [] } = useEmissores();
  /** Only Administrador and Faturamento / Administrativo may write; others read-only. */
  const { pode } = useAcesso();
  // No S2: Administrador e Faturamento/Administrativo. Aqui: Financeiro ou Expedição (RLS igual).
  const podeGerenciar = pode("financeiro") || pode("expedicao");

  const { name } = useProfile();
  const refresh = useRefreshAll();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [issuerOpen, setIssuerOpen] = useState(false);
  const [editingIssuer, setEditingIssuer] = useState<Emissor | null>(null);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [modoVisualizacao, setModoVisualizacao] = useState<"agrupado" | "lista">("agrupado");
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatusRomaneio>("todos");
  // The general list draws a batch of rows at a time; a new search or status starts over.
  const [listaVisiveis, setListaVisiveis] = useState(ROMANEIOS_POR_PAGINA);
  useEffect(() => {
    setListaVisiveis(ROMANEIOS_POR_PAGINA);
  }, [busca, filtroStatus]);
  const [pastasAbertas, setPastasAbertas] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [items, setItems] = useState<ItemForm[]>([{ ...emptyItem }]);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);
  const [retiradaMode, setRetiradaMode] = useState(false);
  /** In "nova retirada" mode the address stays read-only until unlocked. */
  const [enderecoLiberado, setEnderecoLiberado] = useState(false);
  const { data: clientes = [] } = useClientes();

  const comNf = form.invoice_mode === "Informar Número da NF";

  function setNf(idx: number, patch: Partial<NfEntry>) {
    setForm((f) => {
      const invoices = f.invoices.map((n, i) => (i === idx ? { ...n, ...patch } : n));
      return { ...f, invoices, invoice_number: nfPrincipal(invoices) };
    });
  }

  /** Sequence (1, 2, 3…) of this receipt among all receipts of the same main NF. */
  function sequenciaRetirada(r: Romaneio): number | null {
    const nf = (r.invoice_number ?? "").trim().toLowerCase();
    if (!nf) return null;
    const mesmos = romaneios
      .filter((x) => (x.invoice_number ?? "").trim().toLowerCase() === nf)
      .sort(
        (a, b) =>
          a.issue_date.localeCompare(b.issue_date) ||
          a.number.localeCompare(b.number, "pt-BR", { numeric: true }),
      );
    const pos = mesmos.findIndex((x) => x.id === r.id);
    return pos >= 0 ? pos + 1 : null;
  }

  /** Units already withdrawn for a NF + product, ignoring the receipt being edited. */
  function entregueAnterior(
    invoice: string | null | undefined,
    itemName: string,
    excludeId?: string | null,
  ) {
    if (!invoice?.trim() || !itemName.trim()) return 0;
    const key = itemKey(invoice, itemName);
    let total = 0;
    for (const r of romaneios) {
      if (excludeId && r.id === excludeId) continue;
      for (const i of r.delivery_receipt_items ?? []) {
        if (itemKey(r.invoice_number, i.item_name) === key) total += Number(i.quantity) || 0;
      }
    }
    return total;
  }

  /** Previous withdrawals of a NF + product, ignoring the receipt being edited. */
  function retiradasAnteriores(
    invoice: string | null | undefined,
    itemName: string,
    excludeId?: string | null,
  ) {
    if (!invoice?.trim() || !itemName.trim()) return [];
    const key = itemKey(invoice, itemName);
    const out: { number: string; date: string; qty: number }[] = [];
    for (const r of romaneios) {
      if (excludeId && r.id === excludeId) continue;
      for (const i of r.delivery_receipt_items ?? []) {
        if (itemKey(r.invoice_number, i.item_name) === key)
          out.push({ number: r.number, date: r.issue_date, qty: Number(i.quantity) || 0 });
      }
    }
    return out.sort((a, b) => (a.date + a.number).localeCompare(b.date + b.number));
  }

  /** Invoiced total already registered for a NF + product in previous receipts. */
  function faturadoConhecido(invoice: string | null | undefined, itemName: string) {
    if (!invoice?.trim() || !itemName.trim()) return 0;
    const key = itemKey(invoice, itemName);
    let max = 0;
    for (const r of romaneios) {
      for (const i of r.delivery_receipt_items ?? []) {
        if (itemKey(r.invoice_number, i.item_name) === key)
          max = Math.max(max, Number(i.invoiced_quantity) || 0);
      }
    }
    return max;
  }

  /**
   * Global NF balance: true when every item linked to this NF has been
   * fully withdrawn (delivered >= invoiced) across all receipts.
   */
  function nfFinalizada(r: Romaneio) {
    const invoice = r.invoice_number;
    if (!invoice?.trim()) return false;
    const keys = new Set<string>();
    for (const rom of romaneios) {
      if (rom.invoice_number !== invoice) continue;
      for (const i of rom.delivery_receipt_items ?? []) {
        if (i.item_name.trim()) keys.add(itemKey(invoice, i.item_name));
      }
    }
    if (!keys.size) return false;
    for (const key of keys) {
      const itemName = key.split("||")[1] ?? "";
      const faturado = faturadoConhecido(invoice, itemName);
      if (faturado <= 0) return false;
      if (entregueAnterior(invoice, itemName) < faturado) return false;
    }
    return true;
  }

  /** Per-item partial-delivery figures for the form row at `idx`. */
  function saldoItem(it: ItemForm) {
    const faturado =
      Math.trunc(Number(it.invoiced_quantity.replace(/\D/g, "")) || 0) ||
      faturadoConhecido(form.invoice_number, it.item_name);
    const entregue = entregueAnterior(form.invoice_number, it.item_name, editingId);
    const retirando = parseLotes(it.lotes).reduce((a, l) => a + l.boxes * l.units, 0);
    const saldo = faturado - entregue;
    return { faturado, entregue, retirando, saldo, excede: faturado > 0 && retirando > saldo };
  }

  function setConfirm(t: ConfirmTarget) {
    setConfirmTarget({
      label: t.label,
      onConfirm: async () => {
        await t.onConfirm();
        setConfirmTarget(null);
      },
    });
  }

  async function removeIssuer(e: Emissor) {
    const { error } = await db()
      .from("issuers" as never)
      .delete()
      .eq("id", e.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setForm((f) => (f.issuer_id === e.id ? { ...f, issuer_id: "" } : f));
    await logAudit("EXCLUIU", `Razão social: ${e.name}`, "Emissor removido.");
    toast.success("Razão social excluída.");
    refresh();
  }

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function aplicarCliente(c: Cliente) {
    setForm((f) => ({
      ...f,
      client_id: c.id,
      receiver_name: c.razao_social,
      receiver_cnpj: c.documento ? formatCnpj(c.documento) : "",
      // O cadastro mestre guarda o endereço de entrega numa linha só.
      ...ENDERECO_VAZIO,
      address: (c.endereco_entrega ?? "").toUpperCase(),
      city: c.cidade ?? "",
      state: c.uf ?? "",
    }));
  }

  function alterarCnpjRecebedor(raw: string) {
    const value = formatCnpj(raw);
    const digits = cnpjDigits(value);
    const clienteAtual = clientes.find((c) => c.id === form.client_id);
    const mudouDeCliente = clienteAtual && cnpjDigits(clienteAtual.documento) !== digits;

    setForm((f) => ({
      ...f,
      receiver_cnpj: value,
      ...(mudouDeCliente ? { client_id: "", receiver_name: "", ...ENDERECO_VAZIO } : {}),
    }));

    if (digits.length !== 14) return;
    const encontrado = clientes.find((c) => cnpjDigits(c.documento) === digits);
    if (encontrado) {
      aplicarCliente(encontrado);
      toast.success(`Cliente encontrado: ${encontrado.razao_social}`);
      return;
    }
    toast.info(
      "CNPJ não está no cadastro de clientes. Siga com o nome digitado ou cadastre em Cadastros → Clientes.",
    );
  }

  const pendentes = romaneios.filter((r) => r.status !== "Concluído").length;
  const romaneiosFiltrados = useMemo(
    () => filtrarRomaneiosPorStatus(filtrarRomaneios(romaneios, busca), filtroStatus),
    [romaneios, busca, filtroStatus],
  );
  const pastasClientes = useMemo(
    () => agruparRomaneiosPorCliente(romaneiosFiltrados),
    [romaneiosFiltrados],
  );
  const mensagemVazia = busca.trim()
    ? "Nenhum romaneio encontrado para a busca e o status selecionados."
    : filtroStatus !== "todos"
      ? "Nenhum romaneio encontrado para o status selecionado."
      : "Nenhum romaneio emitido até o momento.";

  function togglePasta(key: string) {
    setPastasAbertas((atual) =>
      atual.includes(key) ? atual.filter((item) => item !== key) : [...atual, key],
    );
  }

  function novo() {
    setEditingId(null);
    setRetiradaMode(false);
    setEnderecoLiberado(false);
    setForm(emptyForm);
    setItems([{ ...emptyItem }]);
    setOpen(true);
  }

  function editar(r: Romaneio) {
    setEditingId(r.id);
    setRetiradaMode(false);
    setEnderecoLiberado(false);
    setForm({
      client_id: r.client_id ?? "",
      receiver_name: r.receiver_name ?? "",
      receiver_cnpj: r.receiver_cnpj ?? "",
      cep: r.cep ?? "",
      address: r.address ?? "",
      address_number: r.address_number ?? "",
      complement: r.complement ?? "",
      neighborhood: r.neighborhood ?? "",
      city: r.city ?? "",
      state: r.state ?? "",
      invoice_number: r.invoice_number ?? "",
      invoices: nfsDoRomaneio(r).length ? nfsDoRomaneio(r) : [{ type: "Venda", number: "" }],
      invoice_mode: r.invoice_mode ?? "Informar Número da NF",
      issuer_id: r.issuer_id ?? "",
      issue_date: r.issue_date,
      notes: r.notes ?? "",
    });
    setItems(
      (r.delivery_receipt_items ?? []).map((i) => {
        const lotes = volumeLotes(itemVolumes(i)).map((l) => ({
          boxes: String(l.boxes),
          units: String(l.units),
        }));
        return {
          product_id: i.product_id ?? null,
          item_name: i.item_name,
          item_code: i.item_code ?? "",
          order_code: i.order_code ?? "",
          invoiced_quantity: i.invoiced_quantity ? String(i.invoiced_quantity) : "",
          lotes: lotes.length ? lotes : [{ ...emptyLote }],
          notes: i.notes ?? "",
        };
      }),
    );
    if (!(r.delivery_receipt_items ?? []).length) setItems([{ ...emptyItem }]);
    setOpen(true);
  }

  /** Starts a new withdrawal from a NF, loading only items that still have balance. */
  function novaRetirada(r: Romaneio) {
    setEditingId(null);
    setRetiradaMode(true);
    setForm({
      client_id: r.client_id ?? "",
      receiver_name: r.receiver_name ?? "",
      receiver_cnpj: r.receiver_cnpj ?? "",
      cep: r.cep ?? "",
      address: r.address ?? "",
      address_number: r.address_number ?? "",
      complement: r.complement ?? "",
      neighborhood: r.neighborhood ?? "",
      city: r.city ?? "",
      state: r.state ?? "",
      invoice_number: r.invoice_number ?? "",
      invoices: nfsDoRomaneio(r),
      invoice_mode: "Informar Número da NF",
      issuer_id: r.issuer_id ?? "",
      issue_date: new Date().toISOString().slice(0, 10),
      notes: "",
    });
    setEnderecoLiberado(false);
    const pendentes: ItemForm[] = [];
    for (const i of r.delivery_receipt_items ?? []) {
      const faturado =
        Number(i.invoiced_quantity) || faturadoConhecido(r.invoice_number, i.item_name);
      const entregue = entregueAnterior(r.invoice_number, i.item_name);
      const finalizado = faturado > 0 && entregue >= faturado;
      pendentes.push({
        product_id: i.product_id ?? null,
        finalizado,
        item_name: i.item_name,
        item_code: i.item_code ?? "",
        order_code: i.order_code ?? "",
        invoiced_quantity: faturado ? String(faturado) : "",
        lotes: [{ ...emptyLote }],
        notes: "",
      });
    }
    if (!pendentes.some((p) => !p.finalizado)) {
      toast.info("Todos os itens desta nota fiscal já foram retirados integralmente.");
    }
    setItems(pendentes.length ? pendentes : [{ ...emptyItem }]);
    setOpen(true);
  }

  async function save() {
    if (!form.receiver_name.trim()) {
      toast.error("Informe o nome do recebedor/empresa.");
      return;
    }
    if (form.address.trim() && !form.address_number.trim()) {
      toast.error("Informe o número do endereço de entrega.");
      return;
    }
    const validItems = items.filter((i) => i.item_name.trim() && !i.finalizado);
    if (!validItems.length) {
      toast.error("Adicione ao menos um item ao romaneio.");
      return;
    }
    const emissor = emissores.find((e) => e.id === form.issuer_id) ?? null;
    if (!emissor) {
      toast.error("Selecione o emissor / razão social.");
      return;
    }
    const informarNf = form.invoice_mode === "Informar Número da NF";
    if (informarNf && !form.invoices.some((n) => n.number.trim())) {
      toast.error("Informe o número de ao menos uma nota fiscal.");
      return;
    }
    if (informarNf) {
      const excedente = validItems.find((i) => saldoItem(i).excede);
      if (excedente) {
        toast.error(`A retirada do ${excedente.item_name} ultrapassa o saldo disponível.`);
        return;
      }
    }
    const payload = {
      receiver_name: form.receiver_name,
      receiver_cnpj: form.receiver_cnpj || null,
      client_id: form.client_id || null,
      cep: form.cep || null,
      address: form.address || null,
      address_number: form.address_number || null,
      complement: form.complement || null,
      neighborhood: form.neighborhood || null,
      city: form.city || null,
      state: form.state || null,
      invoice_mode: form.invoice_mode,
      invoice_number: informarNf ? nfPrincipal(form.invoices) || null : null,
      invoices: informarNf
        ? form.invoices
            .filter((n) => n.number.trim())
            .map((n) => ({ type: n.type.trim() || "Outros", number: n.number.trim() }))
        : [],
      issuer_id: emissor.id,
      issuer_name: emissor.name,
      issuer_logo_url: emissor.logo_url,
      issue_date: form.issue_date,
      notes: form.notes || null,
    };
    setSaving(true);
    // Romaneio e itens numa transação só (salvar_romaneio): no S2 a edição apagava
    // os itens antes de inserir os novos e podia deixar o romaneio sem itens.
    const itens = validItems.map((i) => {
      const vols = expandLotes(parseLotes(i.lotes));
      return {
        product_id: i.product_id,
        item_name: i.item_name,
        item_code: i.item_code || null,
        order_code: i.order_code || null,
        invoiced_quantity:
          informarNf && i.invoiced_quantity
            ? Math.trunc(Number(i.invoiced_quantity.replace(/\D/g, "")) || 0) || null
            : null,
        volumes: vols,
        quantity: vols.reduce((a, b) => a + b, 0) || 1,
        notes: i.notes || null,
      };
    });
    const { error: saveError } = await db().rpc("salvar_romaneio", {
      _id: editingId,
      _dados: { ...payload, issued_by_name: name || null },
      _itens: itens,
    });
    setSaving(false);
    if (saveError) {
      toast.error(saveError.message);
      return;
    }
    await logAudit(
      editingId ? "EDITOU" : "CRIOU",
      `Romaneio: ${form.receiver_name}`,
      [form.invoice_number && `NF ${form.invoice_number}`, `${validItems.length} item(ns)`]
        .filter(Boolean)
        .join(" · "),
    );
    toast.success(editingId ? "Romaneio atualizado." : "Romaneio emitido com sucesso.");
    setOpen(false);
    setEditingId(null);
    setForm(emptyForm);
    setItems([{ ...emptyItem }]);
    refresh();
  }

  async function setStatus(r: Romaneio, status: string) {
    const { error } = await db().from("delivery_receipts").update({ status }).eq("id", r.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    await logAudit("EDITOU", `Romaneio ${r.number}`, `Status alterado para ${status}.`);
    refresh();
  }

  async function remove(r: Romaneio) {
    const { error } = await db().from("delivery_receipts").delete().eq("id", r.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    await logAudit("EXCLUIU", `Romaneio ${r.number}`, `Recebedor: ${r.receiver_name}`);
    toast.success("Romaneio excluído.");
    refresh();
  }

  async function attachSigned(r: Romaneio, file: File) {
    try {
      const path = await uploadPdf(file, `romaneios/${r.id}`);
      const { error } = await db()
        .from("delivery_receipts")
        .update({ signed_file_url: path, signed_file_name: file.name, status: "Concluído" })
        .eq("id", r.id);
      if (error) throw error;
      await logAudit("EDITOU", `Romaneio ${r.number}`, `Comprovante anexado: ${file.name}`);
      toast.success("Comprovante anexado.");
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao anexar arquivo.");
    }
  }

  function renderTabelaRomaneios(registros: Romaneio[], mensagemVazia: string) {
    return (
      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-4xl texto-body">
            <thead className="bg-muted/60 text-left texto-small uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="w-8 px-2 py-3" />
                <th className="px-4 py-3">Nº Romaneio</th>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Destinatário</th>
                <th className="px-4 py-3">Emitido por</th>
                <th className="px-4 py-3">Itens</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    Carregando…
                  </td>
                </tr>
              )}
              {!isLoading && !registros.length && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    {mensagemVazia}
                  </td>
                </tr>
              )}
              {registros.map((r) => (
                <Fragment key={r.id}>
                  <tr className="border-t border-border">
                    <td className="px-2 py-3">
                      <button
                        type="button"
                        className="rounded p-1 hover:bg-muted"
                        title="Ver itens e etiquetas"
                        onClick={() => toggleExpanded(r.id)}
                      >
                        {expandedIds.includes(r.id) ? (
                          <ChevronDown className="size-icone-sm" />
                        ) : (
                          <ChevronRight className="size-icone-sm" />
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5 peso-medio">
                        {r.number}
                        {sequenciaRetirada(r) && (
                          <span className="rounded-full border border-border bg-secondary px-2 py-0.5 texto-small peso-medio whitespace-nowrap text-secondary-foreground">
                            {sequenciaRetirada(r)}ª Retirada
                          </span>
                        )}
                      </div>
                      {nfsDoRomaneio(r).length > 0 && r.invoice_mode !== "Não foi preciso" && (
                        <div className="mt-0.5 texto-small text-muted-foreground">
                          {formatNfs(nfsDoRomaneio(r))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">{formatDate(r.issue_date)}</td>
                    <td className="px-4 py-3">
                      <div className="peso-medio">{r.receiver_name}</div>
                      {(enderecoCompleto(r) || r.address) && (
                        <div className="texto-small text-muted-foreground">
                          {enderecoCompleto(r) || r.address}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{r.issued_by_name ?? "—"}</td>
                    <td className="px-4 py-3">{r.delivery_receipt_items?.length ?? 0}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={
                            r.status === "Concluído"
                              ? "rounded-full bg-status-concluida-bg px-2.5 py-1 texto-small peso-medio text-status-concluida-fg"
                              : "rounded-full bg-status-aguardando-bg px-2.5 py-1 texto-small peso-medio text-status-aguardando-fg"
                          }
                        >
                          {r.status}
                        </span>
                        {nfFinalizada(r) && (
                          <span className="rounded-full border border-status-concluida bg-status-concluida-bg px-2.5 py-1 texto-small peso-medio whitespace-nowrap text-status-concluida-fg">
                            Nota Finalizada
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Imprimir romaneio"
                          onClick={() =>
                            void printRomaneio(
                              r,
                              romaneios,
                              clientes.find((c) => c.id === r.client_id),
                            )
                          }
                        >
                          <Printer className="size-icone-sm" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          title="Imprimir etiquetas 10x8 cm"
                          onClick={() => void printEtiquetas(r)}
                        >
                          <Tags className="size-icone-sm" /> Etiquetas
                        </Button>
                        {podeGerenciar && r.invoice_number && (
                          <Button
                            variant="outline"
                            size="sm"
                            title={
                              nfFinalizada(r)
                                ? "Nota fiscal finalizada: sem saldo disponível para nova retirada"
                                : "Nova retirada desta nota fiscal"
                            }
                            disabled={nfFinalizada(r)}
                            className={
                              nfFinalizada(r) ? "cursor-not-allowed opacity-50" : undefined
                            }
                            onClick={() => novaRetirada(r)}
                          >
                            <PackagePlus className="size-icone-sm" /> Nova retirada
                          </Button>
                        )}
                        {r.signed_file_url && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Ver comprovante assinado"
                            onClick={() => openPdf(r.signed_file_url)}
                          >
                            <FileCheck2 className="size-icone-sm text-status-concluida-fg" />
                          </Button>
                        )}
                        {podeGerenciar && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Editar romaneio"
                              onClick={() => editar(r)}
                            >
                              <Pencil className="size-icone-sm" />
                            </Button>
                            <label
                              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md hover:bg-muted"
                              title="Anexar romaneio assinado"
                            >
                              <Paperclip className="size-icone-sm" />
                              <input
                                type="file"
                                accept="image/*,application/pdf"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void attachSigned(r, f);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                            <Select value={r.status} onValueChange={(v) => setStatus(r, v)}>
                              <SelectTrigger aria-label="Status do romaneio" className="w-48">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {ROMANEIO_STATUSES.map((s) => (
                                  <SelectItem key={s} value={s}>
                                    {s}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Excluir"
                              onClick={() =>
                                setConfirm({
                                  label: `Romaneio: ${r.number}`,
                                  onConfirm: () => remove(r),
                                })
                              }
                            >
                              <Trash2 className="size-icone-sm text-destructive" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  {expandedIds.includes(r.id) && (
                    <tr className="border-t border-border bg-muted/30">
                      <td colSpan={8} className="px-6 py-4">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <p className="texto-rotulo text-muted-foreground">Itens do romaneio</p>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void printEtiquetas(r)}
                          >
                            <Tags className="size-icone-sm" /> Imprimir todas as etiquetas
                          </Button>
                        </div>
                        {sequenciaRetirada(r) && (
                          <div className="mb-3 rounded-lg border border-border bg-secondary px-3 py-2 texto-body peso-medio text-secondary-foreground">
                            Detalhes da Carga: {sequenciaRetirada(r)}ª Retirada referentes à Nota
                            Fiscal Nº {r.invoice_number}
                          </div>
                        )}
                        {!r.delivery_receipt_items?.length && (
                          <p className="texto-body text-muted-foreground">
                            Nenhum item cadastrado.
                          </p>
                        )}
                        <div className="space-y-2">
                          {(r.delivery_receipt_items ?? []).map((it) => {
                            const vols = itemVolumes(it);
                            const total = vols.reduce((a, b) => a + b, 0);
                            return (
                              <div
                                key={it.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                              >
                                <div className="texto-body">
                                  <p className="peso-medio">{it.item_name}</p>
                                  <p className="texto-small text-muted-foreground">
                                    {it.item_code ? `Código: ${it.item_code} · ` : ""}
                                    {it.order_code ? `Pedido: ${it.order_code} · ` : ""}
                                    {vols.length} volume{vols.length === 1 ? "" : "s"} (
                                    {vols.map((v) => v.toLocaleString("pt-BR")).join(" + ")}) ·{" "}
                                    <strong className="text-foreground">
                                      Totalizando: {total.toLocaleString("pt-BR")} unidades
                                    </strong>
                                  </p>
                                  {sequenciaRetirada(r) && (
                                    <p className="mt-0.5 texto-small peso-medio text-secondary-foreground">
                                      Item entregue nesta {sequenciaRetirada(r)}ª Retirada:{" "}
                                      {vols.length} volume{vols.length === 1 ? "" : "s"} (
                                      {total.toLocaleString("pt-BR")} unidades)
                                    </p>
                                  )}
                                </div>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => void printEtiquetas(r, it)}
                                >
                                  <Tags className="size-icone-sm" /> Etiquetas deste item
                                </Button>
                              </div>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <>
      {podeGerenciar ? (
        <div className="-mt-4 flex justify-end">
          <Button variant="destaque" onClick={novo}>
            <Plus aria-hidden /> Novo romaneio
          </Button>
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryCard label="Romaneios emitidos" value={romaneios.length} icon={Truck} />
        <SummaryCard label="Pendentes de assinatura" value={pendentes} tone="warning" />
        <SummaryCard
          label="Concluídos"
          value={romaneios.length - pendentes}
          tone="success"
          icon={FileCheck2}
        />
      </div>

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex w-fit max-w-full rounded-lg border border-border bg-muted/40 p-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-pressed={modoVisualizacao === "agrupado"}
            onClick={() => setModoVisualizacao("agrupado")}
            className={
              modoVisualizacao === "agrupado"
                ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary-hover"
                : "text-muted-foreground hover:bg-card hover:text-foreground"
            }
          >
            <Folder className="size-icone-sm" /> Agrupado por Cliente
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-pressed={modoVisualizacao === "lista"}
            onClick={() => setModoVisualizacao("lista")}
            className={
              modoVisualizacao === "lista"
                ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary-hover"
                : "text-muted-foreground hover:bg-card hover:text-foreground"
            }
          >
            <List className="size-icone-sm" /> Lista Geral
          </Button>
        </div>
        <div className="relative w-full lg:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-icone-sm -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            placeholder="Buscar por cliente, nº do romaneio ou NF..."
            aria-label="Buscar romaneios"
            className="bg-card pl-9"
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Filtrar por status">
        <span className="mr-1 texto-rotulo text-muted-foreground">Exibir:</span>
        {(
          [
            ["todos", "Todos", romaneios.length],
            ["pendentes", "Pendentes", pendentes],
            ["concluidos", "Concluídos", romaneios.length - pendentes],
          ] as const
        ).map(([valor, rotulo, quantidade]) => (
          <Button
            key={valor}
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={filtroStatus === valor}
            onClick={() => setFiltroStatus(valor)}
            className={
              filtroStatus === valor
                ? "border-primary bg-primary text-primary-foreground hover:bg-primary-hover"
                : "bg-card text-muted-foreground hover:text-foreground"
            }
          >
            {rotulo} ({quantidade})
          </Button>
        ))}
      </div>

      {modoVisualizacao === "lista" ? (
        <div className="mt-4">
          {renderTabelaRomaneios(romaneiosFiltrados.slice(0, listaVisiveis), mensagemVazia)}
          {romaneiosFiltrados.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 texto-small text-muted-foreground">
              <span>
                Mostrando {Math.min(listaVisiveis, romaneiosFiltrados.length)} de{" "}
                {romaneiosFiltrados.length}{" "}
                {romaneiosFiltrados.length === 1 ? "romaneio" : "romaneios"}
              </span>
              {romaneiosFiltrados.length > listaVisiveis && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setListaVisiveis((n) => n + ROMANEIOS_POR_PAGINA)}
                >
                  Carregar mais{" "}
                  {Math.min(ROMANEIOS_POR_PAGINA, romaneiosFiltrados.length - listaVisiveis)}
                </Button>
              )}
            </div>
          )}
        </div>
      ) : isLoading ? (
        <div className="mt-4 rounded-lg border border-border bg-card px-4 py-8 text-center texto-body text-muted-foreground shadow-sm">
          Carregando…
        </div>
      ) : pastasClientes.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-border bg-card px-4 py-12 text-center shadow-sm">
          <Folder className="mx-auto mb-3 h-9 w-9 text-status-aguardando-fg" />
          <p className="texto-body text-muted-foreground">{mensagemVazia}</p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {pastasClientes.map((pasta) => {
            const ultimo = pasta.romaneios[0];
            if (!ultimo) return null;
            const aberta = pastasAbertas.includes(pasta.key);
            const pendentesCliente = pasta.romaneios.filter(
              (romaneio) => romaneio.status !== "Concluído",
            ).length;
            const concluidosCliente = pasta.romaneios.length - pendentesCliente;
            const detalheCliente =
              enderecoCompleto(ultimo) ||
              ultimo.address ||
              ultimo.receiver_cnpj ||
              ultimo.issuer_name ||
              "Endereço e CNPJ não informados";
            const pastaId = `pasta-cliente-${pasta.key.replace(/\s+/g, "-")}`;

            return (
              <section
                key={pasta.key}
                className="overflow-hidden rounded-lg border border-border bg-card shadow-sm"
              >
                <button
                  type="button"
                  aria-expanded={aberta}
                  aria-controls={pastaId}
                  onClick={() => togglePasta(pasta.key)}
                  className="flex w-full flex-col gap-4 px-4 py-4 text-left transition-colors hover:bg-muted/30 sm:px-5 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-status-aguardando bg-status-aguardando-bg">
                      {aberta ? (
                        <FolderOpen
                          className="h-7 w-7 text-status-aguardando-fg"
                          fill="currentColor"
                        />
                      ) : (
                        <Folder className="h-7 w-7 text-status-aguardando-fg" fill="currentColor" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <h2 className="break-words texto-body font-bold text-foreground sm:text-base">
                        {pasta.nome}
                      </h2>
                      <p className="mt-1 break-words texto-small text-muted-foreground">
                        {detalheCliente}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                    <span className="rounded-full border border-border bg-muted px-2.5 py-1 texto-small peso-titulo text-foreground">
                      {pasta.romaneios.length} romaneio{pasta.romaneios.length === 1 ? "" : "s"}
                    </span>
                    <span className="rounded-full border border-status-aguardando bg-status-aguardando-bg px-2.5 py-1 texto-small peso-titulo text-status-aguardando-fg">
                      {pendentesCliente} pendente{pendentesCliente === 1 ? "" : "s"}
                    </span>
                    <span className="rounded-full border border-status-concluida bg-status-concluida-bg px-2.5 py-1 texto-small peso-titulo text-status-concluida-fg">
                      {concluidosCliente} concluído{concluidosCliente === 1 ? "" : "s"}
                    </span>
                    <span className="rounded-full border border-border bg-card px-2.5 py-1 texto-small text-muted-foreground">
                      Último: {formatDate(ultimo.issue_date)}
                    </span>
                    {aberta ? (
                      <ChevronDown className="size-icone-sm shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="size-icone-sm shrink-0 text-muted-foreground" />
                    )}
                  </div>
                </button>
                {aberta && (
                  <div id={pastaId} className="border-t border-border bg-muted/20 p-2 sm:p-3">
                    {renderTabelaRomaneios(
                      pasta.romaneios,
                      "Nenhum romaneio encontrado nesta pasta.",
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogoConteudo className="w-[min(96vw,56rem)]">
          <DialogHeader>
            <DialogoTitulo>
              {retiradaMode
                ? "Nova retirada da nota fiscal"
                : editingId
                  ? "Editar romaneio"
                  : "Emitir romaneio"}
            </DialogoTitulo>
            <DialogoDescricao>
              O número é gerado automaticamente em sequência (ROM-001, ROM-002…).
            </DialogoDescricao>
          </DialogHeader>
          {retiradaMode && form.invoice_number && (
            <div className="rounded-lg border border-border bg-secondary px-3 py-2 texto-body peso-medio text-secondary-foreground">
              Vinculado à Nota Fiscal: {form.invoice_number}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Emissor / Razão Social</Label>
              <div className="flex gap-2">
                <Select
                  value={form.issuer_id}
                  onValueChange={(v) => setForm({ ...form, issuer_id: v })}
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="Selecione a razão social emissora" />
                  </SelectTrigger>
                  <SelectContent>
                    {emissores.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  title="Editar razão social selecionada"
                  disabled={!form.issuer_id}
                  onClick={() => {
                    const sel = emissores.find((e) => e.id === form.issuer_id);
                    if (!sel) return;
                    setEditingIssuer(sel);
                    setIssuerOpen(true);
                  }}
                >
                  <Pencil className="size-icone-sm" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  title="Excluir razão social selecionada"
                  disabled={!form.issuer_id}
                  onClick={() => {
                    const sel = emissores.find((e) => e.id === form.issuer_id);
                    if (!sel) return;
                    setConfirm({
                      label: `Razão Social: ${sel.name}`,
                      onConfirm: () => removeIssuer(sel),
                    });
                  }}
                >
                  <Trash2 className="size-icone-sm text-destructive" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditingIssuer(null);
                    setIssuerOpen(true);
                  }}
                >
                  <Plus className="size-icone-sm" /> Nova razão social
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Data de emissão</Label>
              <DateInput
                value={form.issue_date}
                onChange={(v) => setForm({ ...form, issue_date: v })}
              />
            </div>
            <div className="space-y-2">
              <Label>Responsável</Label>
              <Input value={name} readOnly className="bg-muted" />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>CNPJ do recebedor</Label>
              <Input
                placeholder="Digite os 14 dígitos do CNPJ"
                value={form.receiver_cnpj}
                disabled={retiradaMode}
                inputMode="numeric"
                onChange={(e) => alterarCnpjRecebedor(e.target.value)}
              />
              {!retiradaMode && (
                <p className="texto-small text-muted-foreground">
                  Ao completar o CNPJ, os dados do cliente serão preenchidos automaticamente.
                </p>
              )}
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Cliente</Label>
              <ClientPicker
                clientes={clientes}
                label={(() => {
                  const selecionado = clientes.find((c) => c.id === form.client_id);
                  if (!selecionado) return form.receiver_name;
                  return [selecionado.razao_social, selecionado.nome_fantasia]
                    .filter(Boolean)
                    .join(" — ");
                })()}
                disabled={retiradaMode}
                onSelect={aplicarCliente}
              />
              {!retiradaMode && (
                <Input
                  placeholder="Ou digite o nome do recebedor"
                  value={form.receiver_name}
                  className="uppercase"
                  onChange={(e) =>
                    setForm({
                      ...form,
                      receiver_name: e.target.value.toUpperCase(),
                      client_id: "",
                    })
                  }
                />
              )}
            </div>
            <div className="space-y-3 sm:col-span-2">
              <div className="flex items-center justify-between">
                <Label>Endereço de entrega</Label>
                {retiradaMode && !enderecoLiberado && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setEnderecoLiberado(true)}
                  >
                    <Pencil className="size-icone-sm" /> Alterar local de entrega desta retirada
                  </Button>
                )}
              </div>
              <AddressFields
                value={form}
                disabled={retiradaMode && !enderecoLiberado}
                onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
              />
              {enderecoCompleto(form) && (
                <p className="texto-small text-muted-foreground">{enderecoCompleto(form)}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Nota fiscal</Label>
              <Select
                value={form.invoice_mode}
                disabled={retiradaMode}
                onValueChange={(v) => setForm({ ...form, invoice_mode: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Informar Número da NF">Informar Número da NF</SelectItem>
                  <SelectItem value="Não foi preciso">Não foi preciso</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.invoice_mode === "Informar Número da NF" && (
              <div className="space-y-2">
                <Label>Notas fiscais</Label>
                {form.invoices.map((nf, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Input
                      className="w-2/5"
                      list="nf-tipos"
                      placeholder="Tipo da nota"
                      value={nf.type}
                      disabled={retiradaMode}
                      onChange={(e) => setNf(idx, { type: e.target.value })}
                    />
                    <Input
                      placeholder="Nº da NF (ex: 10361)"
                      value={nf.number}
                      disabled={retiradaMode}
                      inputMode="numeric"
                      onChange={(e) => setNf(idx, { number: e.target.value.replace(/\D/g, "") })}
                    />
                    {form.invoices.length > 1 && !retiradaMode && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Remover nota"
                        onClick={() =>
                          setForm((f) => {
                            const invoices = f.invoices.filter((_, i) => i !== idx);
                            return { ...f, invoices, invoice_number: nfPrincipal(invoices) };
                          })
                        }
                      >
                        <Trash2 className="size-icone-sm text-destructive" />
                      </Button>
                    )}
                  </div>
                ))}
                <datalist id="nf-tipos">
                  {NF_TIPOS.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                {!retiradaMode && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        invoices: [
                          ...f.invoices,
                          { type: "Remessa / Simples Remessa", number: "" },
                        ],
                      }))
                    }
                  >
                    <Plus className="size-icone-sm" /> Adicionar mais NFs
                  </Button>
                )}
                <p className="texto-small text-muted-foreground">
                  O saldo de entregas parciais é controlado pela nota de Venda / Faturamento.
                </p>
              </div>
            )}
          </div>

          <div className="mt-2">
            <div className="mb-2 flex items-center justify-between">
              <Label>Itens</Label>
              {!retiradaMode && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setItems([...items, { ...emptyItem }])}
                >
                  <Plus className="size-icone-sm" /> Adicionar item
                </Button>
              )}
            </div>
            <div className="space-y-2">
              {items.map((it, idx) => {
                const lotes = parseLotes(it.lotes);
                const caixas = lotes.reduce((a, l) => a + l.boxes, 0);
                const total = lotes.reduce((a, l) => a + l.boxes * l.units, 0);
                const updateItem = (patch: Partial<ItemForm>) =>
                  setItems(items.map((x, i) => (i === idx ? { ...x, ...patch } : x)));
                const parcial = saldoItem(it);
                return (
                  <div key={idx} className="rounded-lg border border-border p-3">
                    {it.finalizado && (
                      <p className="mb-2 flex items-center gap-2 texto-body peso-medio">
                        {it.item_name}
                        <span className="rounded-full border border-status-concluida bg-status-concluida-bg px-2 py-0.5 texto-small text-status-concluida-fg">
                          Item Finalizado
                        </span>
                      </p>
                    )}
                    {comNf &&
                      (() => {
                        const hist = retiradasAnteriores(
                          form.invoice_number,
                          it.item_name,
                          editingId,
                        );
                        return hist.length ? (
                          <p className="mb-2 rounded-md bg-muted/50 px-2 py-1 texto-small text-muted-foreground">
                            Retiradas Anteriores:{" "}
                            {hist
                              .map(
                                (h) =>
                                  `${h.number} (${formatDate(h.date).slice(0, 5)}) - ${h.qty.toLocaleString("pt-BR")} un`,
                              )
                              .join(" | ")}
                          </p>
                        ) : null;
                      })()}
                    {it.finalizado ? null : (
                      <>
                        {comNf && parcial.faturado > 0 && (
                          <p className="mb-2 texto-small text-muted-foreground">
                            Total Faturado na NF: {parcial.faturado.toLocaleString("pt-BR")} un. ·
                            Já Entregue: {parcial.entregue.toLocaleString("pt-BR")} un. · Saldo
                            Restante:{" "}
                            {Math.max(parcial.saldo - parcial.retirando, 0).toLocaleString("pt-BR")}{" "}
                            un.
                            {parcial.saldo - parcial.retirando <= 0 && !parcial.excede
                              ? " (Concluído)"
                              : ""}
                          </p>
                        )}
                        <div className="grid gap-2 sm:grid-cols-12">
                          <Input
                            className="sm:col-span-5"
                            aria-label="Nome do item"
                            placeholder="Nome do item"
                            value={it.item_name}
                            disabled={retiradaMode}
                            onChange={(e) =>
                              updateItem({ item_name: e.target.value, product_id: null })
                            }
                          />
                          <Input
                            className="sm:col-span-3"
                            placeholder="Código do item (opcional)"
                            value={it.item_code}
                            disabled={retiradaMode}
                            onChange={(e) => updateItem({ item_code: e.target.value })}
                          />
                          <Input
                            className="sm:col-span-3"
                            placeholder="Nº do pedido"
                            value={it.order_code}
                            disabled={retiradaMode}
                            onChange={(e) => updateItem({ order_code: e.target.value })}
                          />
                          {!retiradaMode && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="sm:col-span-1"
                              onClick={() =>
                                setConfirm({
                                  label: `Item: ${it.item_name || `#${idx + 1}`}`,
                                  onConfirm: () => setItems(items.filter((_, i) => i !== idx)),
                                })
                              }
                            >
                              <Trash2 className="size-icone-sm text-destructive" />
                            </Button>
                          )}
                        </div>

                        {comNf && retiradaMode ? (
                          <div className="mt-3 space-y-2 rounded-md border border-border bg-muted/30 p-2">
                            <div className="grid gap-2 sm:grid-cols-2">
                              <div className="rounded-md bg-background p-2">
                                <p className="texto-small text-muted-foreground">
                                  Quantidade Total Faturada (NF)
                                </p>
                                <p className="texto-body peso-titulo">
                                  {parcial.faturado.toLocaleString("pt-BR")} un.
                                </p>
                              </div>
                              <div className="rounded-md bg-background p-2">
                                <p className="texto-small text-muted-foreground">
                                  Quantidade em Estoque / Saldo Atual Disponível
                                </p>
                                <p className="texto-body peso-titulo">
                                  {parcial.saldo.toLocaleString("pt-BR")} un.
                                </p>
                              </div>
                            </div>
                            <div className="rounded-md bg-background p-2">
                              <p className="texto-small text-muted-foreground">
                                Saldo Restante Após Esta Entrega
                              </p>
                              <p
                                className={
                                  "text-sm font-semibold " +
                                  (parcial.excede ? "text-destructive" : "text-status-concluida-fg")
                                }
                              >
                                {Math.max(parcial.saldo - parcial.retirando, 0).toLocaleString(
                                  "pt-BR",
                                )}{" "}
                                un.
                                {parcial.saldo - parcial.retirando <= 0 && !parcial.excede
                                  ? " (Concluído)"
                                  : ""}
                              </p>
                            </div>
                            {parcial.excede && (
                              <p className="texto-small peso-medio text-destructive">
                                A retirada do {it.item_name || `item #${idx + 1}`} ultrapassa o
                                saldo disponível ({parcial.saldo.toLocaleString("pt-BR")} un).
                              </p>
                            )}
                          </div>
                        ) : comNf ? (
                          <div className="mt-3 space-y-2 rounded-md border border-border bg-background p-2">
                            <div className="grid gap-2 sm:grid-cols-12 sm:items-center">
                              <Label className="texto-small sm:col-span-5">
                                Quantidade Total Faturada (NF)
                              </Label>
                              <Input
                                className="sm:col-span-4"
                                inputMode="numeric"
                                placeholder="Ex: 10000"
                                value={it.invoiced_quantity}
                                onChange={(e) =>
                                  updateItem({
                                    invoiced_quantity: e.target.value.replace(/\D/g, ""),
                                  })
                                }
                              />
                            </div>
                            {parcial.excede && (
                              <p className="texto-small peso-medio text-destructive">
                                A retirada do {it.item_name || `item #${idx + 1}`} ultrapassa o
                                saldo disponível ({parcial.saldo.toLocaleString("pt-BR")} un).
                              </p>
                            )}
                          </div>
                        ) : null}

                        <div className="mt-3 space-y-2 rounded-md bg-muted/40 p-2">
                          <p className="texto-small peso-medio text-muted-foreground">
                            Volumes / caixas
                          </p>
                          {it.lotes.map((lote, li) => {
                            const b = Number(lote.boxes.replace(/\D/g, "")) || 0;
                            const u = Number(lote.units.replace(/\D/g, "")) || 0;
                            return (
                              <div key={li} className="grid items-center gap-2 sm:grid-cols-12">
                                <Input
                                  className="sm:col-span-4"
                                  inputMode="numeric"
                                  placeholder="Qtd. de caixas / volumes"
                                  value={lote.boxes}
                                  onChange={(e) =>
                                    updateItem({
                                      lotes: it.lotes.map((x, i) =>
                                        i === li
                                          ? { ...x, boxes: e.target.value.replace(/\D/g, "") }
                                          : x,
                                      ),
                                    })
                                  }
                                />
                                <Input
                                  className="sm:col-span-4"
                                  inputMode="numeric"
                                  placeholder="Unidades por caixa"
                                  value={lote.units}
                                  onChange={(e) =>
                                    updateItem({
                                      lotes: it.lotes.map((x, i) =>
                                        i === li
                                          ? { ...x, units: e.target.value.replace(/\D/g, "") }
                                          : x,
                                      ),
                                    })
                                  }
                                />
                                <p className="texto-small text-muted-foreground sm:col-span-3">
                                  = {(b * u).toLocaleString("pt-BR")} un.
                                </p>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="sm:col-span-1"
                                  disabled={it.lotes.length === 1}
                                  onClick={() =>
                                    updateItem({ lotes: it.lotes.filter((_, i) => i !== li) })
                                  }
                                >
                                  <Trash2 className="size-icone-sm text-destructive" />
                                </Button>
                              </div>
                            );
                          })}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => updateItem({ lotes: [...it.lotes, { ...emptyLote }] })}
                          >
                            <Plus className="size-icone-sm" /> Adicionar variação de volume
                          </Button>
                        </div>

                        <p className="mt-2 texto-small text-muted-foreground">
                          {caixas} volume{caixas === 1 ? "" : "s"} ·{" "}
                          <strong className="text-foreground">
                            Totalizando: {total.toLocaleString("pt-BR")} unidades
                          </strong>{" "}
                          · gera {caixas} etiqueta{caixas === 1 ? "" : "s"}
                        </p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Observações gerais</Label>
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={save}
              disabled={
                saving || (comNf && items.some((i) => i.item_name.trim() && saldoItem(i).excede))
              }
            >
              {retiradaMode
                ? "Emitir retirada"
                : editingId
                  ? "Salvar alterações"
                  : "Emitir romaneio"}
            </Button>
          </DialogFooter>
        </DialogoConteudo>
      </Dialog>

      <IssuerDialog
        open={issuerOpen}
        issuer={editingIssuer}
        onOpenChange={(v) => {
          setIssuerOpen(v);
          if (!v) setEditingIssuer(null);
        }}
        onCreated={(id) => setForm((f) => ({ ...f, issuer_id: id }))}
      />

      <ConfirmDeleteDialog
        target={confirmTarget}
        onOpenChange={(v) => {
          if (!v) setConfirmTarget(null);
        }}
      />
    </>
  );
}

function SummaryCard({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string;
  value: number;
  tone?: "warning" | "success";
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="texto-body text-muted-foreground">{label}</p>
        {Icon && <Icon className="size-icone-sm text-muted-foreground" />}
      </div>
      <p
        className={
          "mt-2 texto-h2 num " +
          (tone === "warning"
            ? "text-status-aguardando-fg"
            : tone === "success"
              ? "text-status-concluida-fg"
              : "")
        }
      >
        {value}
      </p>
    </div>
  );
}
