import { useState, type FormEvent } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/s2/db";
import type { FaturamentoNotaUpdate } from "@/lib/s2/tipos";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogoConteudo,
  DialogoDescricao,
  DialogFooter,
  DialogHeader,
  DialogoTitulo,
} from "../ui";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui";
import { Textarea } from "@/components/ui/textarea";
import { logAudit } from "@/lib/s2/auditoria";
import {
  buildNotaDuplicadaMessage,
  calcularValoresNota,
  categoriaFaturamentoPara,
  CATEGORIAS_OPERACAO_EDITAVEIS,
  formatBRL,
  isNotaCancelada,
  normalizeEmpresaEmissora,
  onlyDigits,
  type FaturamentoNota,
} from "@/lib/s2/faturamento";
import { bancosSelecionaveis, type Banco } from "@/lib/s2/bancos";
import { buscarNotaDuplicada, UNIQUE_VIOLATION } from "@/lib/s2/faturamento-duplicidade";

type Props = {
  nota: FaturamentoNota | null;
  /** Issuer names already in use. */
  empresas: string[];
  /** Usual CNPJ of each issuer, used to fill the CNPJ when the issuer changes. */
  cnpjPorEmpresa: Record<string, string>;
  /** Banks to choose from; leave undefined to hide the field (non Financeiro/Admin users). */
  bancos?: Banco[] | undefined;
  onClose: () => void;
  onSaved: () => void;
};

const SEM_BANCO = "none";

function parseNum(v: string): number {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

const TAX_FIELDS = [
  { key: "valor_icms", label: "ICMS" },
  { key: "valor_icms_st", label: "ICMS ST" },
  { key: "valor_ipi", label: "IPI" },
  { key: "valor_pis", label: "PIS" },
  { key: "valor_cofins", label: "COFINS" },
  { key: "valor_iss", label: "ISS" },
  { key: "valor_ibs", label: "IBS" },
  { key: "valor_cbs", label: "CBS" },
  { key: "valor_is", label: "IS" },
] as const;

type TaxKey = (typeof TAX_FIELDS)[number]["key"];

export function EditarNotaDialog({
  nota,
  empresas,
  cnpjPorEmpresa,
  bancos,
  onClose,
  onSaved,
}: Props) {
  return (
    <Dialog open={Boolean(nota)} onOpenChange={(open) => !open && onClose()}>
      <DialogoConteudo className="max-h-[90vh] w-[min(94vw,42rem)] overflow-y-auto">
        {nota && (
          <EditarNotaForm
            key={nota.id}
            nota={nota}
            empresas={empresas}
            cnpjPorEmpresa={cnpjPorEmpresa}
            bancos={bancos}
            onClose={onClose}
            onSaved={onSaved}
          />
        )}
      </DialogoConteudo>
    </Dialog>
  );
}

function EditarNotaForm({
  nota,
  empresas,
  cnpjPorEmpresa,
  bancos,
  onClose,
  onSaved,
}: Omit<Props, "nota"> & { nota: FaturamentoNota }) {
  const empresaInicial = normalizeEmpresaEmissora(nota.empresa_emissora, nota.cnpj_emissor) ?? "";
  const [numeroNf, setNumeroNf] = useState(nota.numero_nf);
  const [empresa, setEmpresa] = useState(empresaInicial);
  const [cnpjEmissor, setCnpjEmissor] = useState(nota.cnpj_emissor);
  const [tipoNota, setTipoNota] = useState(nota.tipo_nota === "Serviço" ? "Serviço" : "Produto");
  const [categoria, setCategoria] = useState(nota.categoria_operacao ?? "");
  const [segmentoObs, setSegmentoObs] = useState(nota.segmento_obs ?? "");
  const [clienteNome, setClienteNome] = useState(nota.cliente_nome ?? "");
  const [clienteCnpj, setClienteCnpj] = useState(nota.cliente_cnpj ?? "");
  const [dataEmissao, setDataEmissao] = useState((nota.data_emissao ?? "").slice(0, 10));
  const [dataVencimento, setDataVencimento] = useState((nota.data_vencimento ?? "").slice(0, 10));
  const [status, setStatus] = useState<"Autorizada" | "Cancelada">(
    isNotaCancelada(nota) ? "Cancelada" : "Autorizada",
  );
  const [valorTotal, setValorTotal] = useState(String(nota.valor_total_nf ?? 0));
  const [taxes, setTaxes] = useState<Record<TaxKey, string>>(() => {
    const initial = {} as Record<TaxKey, string>;
    for (const f of TAX_FIELDS) initial[f.key] = String(nota[f.key] ?? 0);
    return initial;
  });
  const [observacoes, setObservacoes] = useState(nota.observacoes_adicionais ?? "");
  const [bancoId, setBancoId] = useState(nota.banco_id ?? SEM_BANCO);
  const [saving, setSaving] = useState(false);
  const [duplicateError, setDuplicateError] = useState<string | null>(null);

  const empresaOptions =
    empresas.includes(empresaInicial) || !empresaInicial ? empresas : [empresaInicial, ...empresas];
  const categoriaOptions: string[] =
    categoria && !CATEGORIAS_OPERACAO_EDITAVEIS.some((c) => c === categoria)
      ? [categoria, ...CATEGORIAS_OPERACAO_EDITAVEIS]
      : [...CATEGORIAS_OPERACAO_EDITAVEIS];

  const impostos = {
    valor_icms: parseNum(taxes.valor_icms),
    valor_icms_st: parseNum(taxes.valor_icms_st),
    valor_ipi: parseNum(taxes.valor_ipi),
    valor_pis: parseNum(taxes.valor_pis),
    valor_cofins: parseNum(taxes.valor_cofins),
    valor_iss: parseNum(taxes.valor_iss),
    valor_ibs: parseNum(taxes.valor_ibs),
    valor_cbs: parseNum(taxes.valor_cbs),
    valor_is: parseNum(taxes.valor_is),
  };
  const vTotal = parseNum(valorTotal);
  const calculado = calcularValoresNota(vTotal, impostos);

  const handleEmpresaChange = (next: string) => {
    setEmpresa(next);
    const cnpj = cnpjPorEmpresa[next];
    if (cnpj && next !== empresaInicial) setCnpjEmissor(cnpj);
    if (next === empresaInicial) setCnpjEmissor(nota.cnpj_emissor);
  };

  const handleStatusChange = (next: "Autorizada" | "Cancelada") => {
    setStatus(next);
    // A reactivated invoice cannot keep the 'Cancelada' category.
    if (next === "Autorizada" && categoria.trim().toLowerCase() === "cancelada") {
      setCategoria(categoriaFaturamentoPara({ tipo_nota: tipoNota, cfop: nota.cfop }));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numClean = numeroNf.trim();
    const cnpjClean = onlyDigits(cnpjEmissor);
    if (!numClean) {
      toast.error("Informe o número da nota fiscal.");
      return;
    }
    if (cnpjClean.length < 11) {
      toast.error("Informe o CNPJ da empresa emissora.");
      return;
    }
    if (!categoria.trim()) {
      toast.error("Selecione a categoria da operação.");
      return;
    }
    const empresaFinal = normalizeEmpresaEmissora(empresa, cnpjClean);
    const blockAsDuplicate = (empresaExistente?: string | null) => {
      const message = buildNotaDuplicadaMessage(numClean, empresaExistente || empresaFinal);
      setDuplicateError(message);
      toast.error(message);
    };

    setDuplicateError(null);
    setSaving(true);
    try {
      const duplicada = await buscarNotaDuplicada(
        {
          numero_nf: numClean,
          chave_acesso: nota.chave_acesso,
          empresa_emissora: empresaFinal,
          cnpj_emissor: cnpjClean,
          tipo_nota: tipoNota,
        },
        nota.id,
      );
      if (duplicada) {
        blockAsDuplicate(
          normalizeEmpresaEmissora(duplicada.empresa_emissora, duplicada.cnpj_emissor),
        );
        return;
      }

      const eraCancelada = isNotaCancelada(nota);
      const payload: FaturamentoNotaUpdate = {
        numero_nf: numClean,
        empresa_emissora: empresaFinal,
        cnpj_emissor: cnpjClean,
        tipo_nota: tipoNota,
        categoria_operacao: categoria.trim(),
        segmento_obs: segmentoObs.trim() || null,
        cliente_nome: clienteNome.trim() || null,
        cliente_cnpj: onlyDigits(clienteCnpj) || null,
        data_emissao: dataEmissao || null,
        data_vencimento: dataVencimento || null,
        status_nota: status,
        valor_total_nf: vTotal,
        ...impostos,
        ...calculado,
        observacoes_adicionais: observacoes.trim() || null,
      };
      if (bancos) payload.banco_id = bancoId === SEM_BANCO ? null : bancoId;
      if (vTotal !== Number(nota.valor_total_nf ?? 0)) payload.valor_produtos_servicos = vTotal;
      // A stored tax label describes the old values; let it be derived from the new ones.
      if (TAX_FIELDS.some((f) => impostos[f.key] !== Number(nota[f.key] ?? 0))) {
        payload.nome_imposto = null;
      }
      if (status === "Cancelada" && !eraCancelada) {
        payload.data_cancelamento = nota.data_cancelamento ?? new Date().toISOString();
      }
      if (status === "Autorizada" && eraCancelada) payload.data_cancelamento = null;

      const { data, error } = await db()
        .from("faturamento_notas")
        .update(payload)
        .eq("id", nota.id)
        .select("id");
      if (error?.code === UNIQUE_VIOLATION) {
        blockAsDuplicate();
        return;
      }
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error("Você não tem permissão para editar esta nota.");
      }

      await logAudit(
        "EDITOU",
        `faturamento_notas:${numClean}`,
        `Edição manual da NF ${numClean} (${empresaFinal ?? "sem emissora"}).`,
      );
      toast.success("Nota fiscal atualizada com sucesso.");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar a nota fiscal.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogoTitulo>Editar NF {nota.numero_nf}</DialogoTitulo>
        <DialogoDescricao>
          Altere os dados da nota. O valor líquido e os totais da tela são recalculados ao salvar.
        </DialogoDescricao>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="edit-numero">Nº da NF *</Label>
            <Input
              id="edit-numero"
              value={numeroNf}
              onChange={(e) => setNumeroNf(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Tipo</Label>
            <Select value={tipoNota} onValueChange={setTipoNota}>
              <SelectTrigger aria-label="Tipo da nota">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Produto">Produto</SelectItem>
                <SelectItem value="Serviço">Serviço</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select
              value={status}
              onValueChange={(v) => handleStatusChange(v as "Autorizada" | "Cancelada")}
            >
              <SelectTrigger aria-label="Status da nota">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Autorizada">Ativa</SelectItem>
                <SelectItem value="Cancelada">Cancelada</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Empresa Emissora</Label>
            <Select value={empresa} onValueChange={handleEmpresaChange}>
              <SelectTrigger aria-label="Empresa emissora">
                <SelectValue placeholder="Selecione a empresa" />
              </SelectTrigger>
              <SelectContent>
                {empresaOptions.map((emp) => (
                  <SelectItem key={emp} value={emp}>
                    {emp}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-cnpj-emit">CNPJ da Emissora *</Label>
            <Input
              id="edit-cnpj-emit"
              value={cnpjEmissor}
              onChange={(e) => setCnpjEmissor(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Categoria da Operação</Label>
            <Select value={categoria} onValueChange={setCategoria}>
              <SelectTrigger aria-label="Categoria da operação">
                <SelectValue placeholder="Selecione a categoria" />
              </SelectTrigger>
              <SelectContent>
                {categoriaOptions.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-segmento">Segmento / OBS</Label>
            <Input
              id="edit-segmento"
              value={segmentoObs}
              onChange={(e) => setSegmentoObs(e.target.value)}
              placeholder="Automático quando vazio"
            />
          </div>
          {bancos && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Banco</Label>
              <Select value={bancoId} onValueChange={setBancoId}>
                <SelectTrigger aria-label="Banco">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_BANCO}>Sem banco</SelectItem>
                  {bancosSelecionaveis(bancos, nota.banco_id).map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.nome}
                      {b.ativo ? "" : " (inativo)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="edit-cliente">Cliente (Nome)</Label>
            <Input
              id="edit-cliente"
              value={clienteNome}
              onChange={(e) => setClienteNome(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-cliente-cnpj">Cliente (CNPJ/CPF)</Label>
            <Input
              id="edit-cliente-cnpj"
              value={clienteCnpj}
              onChange={(e) => setClienteCnpj(e.target.value)}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="edit-emissao">Data de Emissão</Label>
            <Input
              id="edit-emissao"
              type="date"
              value={dataEmissao}
              onChange={(e) => setDataEmissao(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-vencimento">Data de Vencimento</Label>
            <Input
              id="edit-vencimento"
              type="date"
              value={dataVencimento}
              onChange={(e) => setDataVencimento(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-valor">Valor Total (R$)</Label>
            <Input
              id="edit-valor"
              type="number"
              step="0.01"
              min="0"
              value={valorTotal}
              onChange={(e) => setValorTotal(e.target.value)}
            />
          </div>
        </div>

        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <p className="mb-2 texto-small peso-medio text-muted-foreground">Impostos (R$)</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {TAX_FIELDS.map((field) => (
              <div key={field.key} className="space-y-1">
                <Label htmlFor={`edit-${field.key}`} className="texto-small">
                  {field.label}
                </Label>
                <Input
                  id={`edit-${field.key}`}
                  type="number"
                  step="0.01"
                  min="0"
                  value={taxes[field.key]}
                  onChange={(e) => setTaxes((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  className="h-8 texto-small"
                />
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap justify-end gap-x-5 gap-y-1 border-t border-border pt-2.5 texto-body">
            <span className="text-muted-foreground">
              Total de impostos:{" "}
              <span className="peso-medio text-foreground">
                {formatBRL(calculado.total_impostos)}
              </span>
            </span>
            <span className="text-muted-foreground">
              Valor líquido:{" "}
              <span className="peso-titulo text-status-concluida-fg">
                {formatBRL(calculado.valor_liquido)}
              </span>
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="edit-observacoes">Observações Adicionais</Label>
          <Textarea
            id="edit-observacoes"
            rows={3}
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
          />
        </div>

        {duplicateError && (
          <div
            role="alert"
            className="rounded-lg border border-destructive bg-status-parada-bg px-3.5 py-3 texto-body peso-titulo text-destructive"
          >
            {duplicateError}
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="mr-2 size-icone-sm animate-spin" /> Salvando...
              </>
            ) : (
              <>
                <Save className="mr-2 size-icone-sm" /> Salvar Alterações
              </>
            )}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
