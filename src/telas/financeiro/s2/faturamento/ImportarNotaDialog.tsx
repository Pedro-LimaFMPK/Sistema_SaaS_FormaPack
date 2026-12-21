import { useState, type FormEvent } from "react";
import { FileCode2, FileText, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/s2/db";
import type { FaturamentoNotaUpdate } from "@/lib/s2/tipos";
import { Button } from "@/components/ui/button";
import { Checkbox } from "../ui";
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
import {
  buildNotaDuplicadaMessage,
  classifyCategoriaOperacao,
  normalizeEmpresaEmissora,
  onlyDigits,
} from "@/lib/s2/faturamento";
import { buscarNotaDuplicada, UNIQUE_VIOLATION } from "@/lib/s2/faturamento-duplicidade";
import { parseNotaJaXml, sha256Hex } from "@/lib/s2/nota-ja-xml";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
};

function parseNum(v: string): number {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function ImportarNotaDialog({ open, onOpenChange, onSaved }: Props) {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [xmlFile, setXmlFile] = useState<File | null>(null);
  const [xmlHash, setXmlHash] = useState("");
  const [numeroNf, setNumeroNf] = useState("");
  const [serie, setSerie] = useState("");
  const [chaveAcesso, setChaveAcesso] = useState("");
  const [protocolo, setProtocolo] = useState("");
  const [tipoNota, setTipoNota] = useState<"Produto" | "Serviço">("Produto");
  const [statusNota, setStatusNota] = useState<"Autorizada" | "Cancelada">("Autorizada");
  const [justificativa, setJustificativa] = useState("");
  const [dataCancelamento, setDataCancelamento] = useState("");
  const [categoria, setCategoria] = useState("Venda / Faturamento");
  const [nomeImposto, setNomeImposto] = useState("");
  const [cfop, setCfop] = useState("");
  const [empresaEmissora, setEmpresaEmissora] = useState("");
  const [cnpjEmissor, setCnpjEmissor] = useState("");
  const [clienteNome, setClienteNome] = useState("");
  const [clienteCnpj, setClienteCnpj] = useState("");
  const [dataEmissao, setDataEmissao] = useState("");
  const [dataVencimento, setDataVencimento] = useState("");
  const [valorTotal, setValorTotal] = useState("");
  const [icms, setIcms] = useState("0");
  const [icmsSt, setIcmsSt] = useState("0");
  const [ipi, setIpi] = useState("0");
  const [pis, setPis] = useState("0");
  const [cofins, setCofins] = useState("0");
  const [iss, setIss] = useState("0");
  const [ibs, setIbs] = useState("0");
  const [cbs, setCbs] = useState("0");
  const [isVal, setIsVal] = useState("0");
  const [dadosEspeciais, setDadosEspeciais] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [duplicateError, setDuplicateError] = useState<string | null>(null);

  const resetForm = () => {
    setPdfFile(null);
    setXmlFile(null);
    setXmlHash("");
    setNumeroNf("");
    setSerie("");
    setChaveAcesso("");
    setProtocolo("");
    setTipoNota("Produto");
    setStatusNota("Autorizada");
    setJustificativa("");
    setDataCancelamento("");
    setCategoria("Venda / Faturamento");
    setNomeImposto("");
    setCfop("");
    setEmpresaEmissora("");
    setCnpjEmissor("");
    setClienteNome("");
    setClienteCnpj("");
    setDataEmissao("");
    setDataVencimento("");
    setValorTotal("");
    setIcms("0");
    setIcmsSt("0");
    setIpi("0");
    setPis("0");
    setCofins("0");
    setIss("0");
    setIbs("0");
    setCbs("0");
    setIsVal("0");
    setDadosEspeciais(false);
    setDuplicateError(null);
  };

  const handleXmlChange = async (file: File | null) => {
    setXmlFile(file);
    setDuplicateError(null);
    if (!file) {
      setXmlHash("");
      return;
    }
    try {
      const [text, buf] = await Promise.all([file.text(), file.arrayBuffer()]);
      const [parsed, hash] = [parseNotaJaXml(text), await sha256Hex(buf)];
      setXmlHash(hash);
      if (parsed.numero_nf) setNumeroNf(parsed.numero_nf);
      if (parsed.serie) setSerie(parsed.serie);
      if (parsed.chave_acesso) setChaveAcesso(parsed.chave_acesso);
      if (parsed.protocolo) setProtocolo(parsed.protocolo);
      setTipoNota(parsed.tipo_nota);
      setStatusNota(parsed.status_nota);
      if (parsed.justificativa_cancelamento) setJustificativa(parsed.justificativa_cancelamento);
      if (parsed.data_cancelamento) setDataCancelamento(parsed.data_cancelamento);
      if (parsed.cfop) setCfop(parsed.cfop);
      if (parsed.empresa_emissora) setEmpresaEmissora(parsed.empresa_emissora);
      if (parsed.cnpj_emissor) setCnpjEmissor(parsed.cnpj_emissor);
      if (parsed.cliente_nome) setClienteNome(parsed.cliente_nome);
      if (parsed.cliente_cnpj) setClienteCnpj(parsed.cliente_cnpj);
      if (parsed.data_emissao) setDataEmissao(parsed.data_emissao);
      if (parsed.data_vencimento) setDataVencimento(parsed.data_vencimento);
      if (parsed.valor_total_nf > 0) setValorTotal(String(parsed.valor_total_nf));
      setIcms(String(parsed.valor_icms));
      setIcmsSt(String(parsed.valor_icms_st));
      setIpi(String(parsed.valor_ipi));
      setPis(String(parsed.valor_pis));
      setCofins(String(parsed.valor_cofins));
      setIss(String(parsed.valor_iss));
      setIbs(String(parsed.valor_ibs));
      setCbs(String(parsed.valor_cbs));
      setIsVal(String(parsed.valor_is));
      if (parsed.nome_imposto) setNomeImposto(parsed.nome_imposto);
      if (parsed.status_nota === "Cancelada") {
        toast.info("XML de cancelamento detectado automaticamente.");
      } else {
        toast.success("Dados da nota preenchidos a partir do XML.");
      }
    } catch {
      toast.error("Não foi possível ler o arquivo XML.");
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pdfFile || !xmlFile) {
      toast.error("Envie o arquivo PDF e o arquivo XML da nota fiscal.");
      return;
    }
    const numClean = numeroNf.trim();
    const cnpjClean = onlyDigits(cnpjEmissor);
    if (!numClean || cnpjClean.length < 11) {
      toast.error("Informe o número da nota e o CNPJ do emitente.");
      return;
    }
    if (statusNota === "Cancelada" && !justificativa.trim()) {
      toast.error("Informe a justificativa do cancelamento vinda do Nota Já.");
      return;
    }

    const empresaNormalizada = normalizeEmpresaEmissora(empresaEmissora, cnpjClean);
    const chaveClean = onlyDigits(chaveAcesso) || null;
    const serieClean = serie.trim() || null;
    const blockAsDuplicate = (empresaExistente?: string | null) => {
      const message = buildNotaDuplicadaMessage(numClean, empresaExistente || empresaNormalizada);
      setDuplicateError(message);
      toast.error(message);
    };

    setDuplicateError(null);
    setSubmitting(true);
    try {
      // Block duplicates before anything is uploaded or saved. The only accepted
      // match is a cancellation arriving for an invoice that is still active.
      const duplicada = await buscarNotaDuplicada({
        numero_nf: numClean,
        chave_acesso: chaveClean,
        empresa_emissora: empresaNormalizada,
        cnpj_emissor: cnpjClean,
        tipo_nota: tipoNota,
      });
      const existing =
        duplicada && statusNota === "Cancelada" && duplicada.status_nota !== "Cancelada"
          ? duplicada
          : null;
      if (duplicada && !existing) {
        blockAsDuplicate(
          normalizeEmpresaEmissora(duplicada.empresa_emissora, duplicada.cnpj_emissor),
        );
        return;
      }

      const ts = Date.now();
      const safePdf = pdfFile.name.replace(/[^\w.-]/g, "_");
      const safeXml = xmlFile.name.replace(/[^\w.-]/g, "_");
      const pdfPath = `${numClean}/${ts}-${safePdf}`;
      const xmlPath = `${numClean}/${ts}-${safeXml}`;

      const [pdfUp, xmlUp] = await Promise.all([
        db()
          .storage.from("faturamento-documentos")
          .upload(pdfPath, pdfFile, { contentType: "application/pdf", upsert: true }),
        db()
          .storage.from("faturamento-documentos")
          .upload(xmlPath, xmlFile, { contentType: "application/xml", upsert: true }),
      ]);
      if (pdfUp.error) throw new Error(`Erro no upload do PDF: ${pdfUp.error.message}`);
      if (xmlUp.error) throw new Error(`Erro no upload do XML: ${xmlUp.error.message}`);

      const vIcms = parseNum(icms);
      const vIcmsSt = parseNum(icmsSt);
      const vIpi = parseNum(ipi);
      const vPis = parseNum(pis);
      const vCofins = parseNum(cofins);
      const vIss = parseNum(iss);
      const vIbs = parseNum(ibs);
      const vCbs = parseNum(cbs);
      const vIs = parseNum(isVal);
      const totalImpostos = vIcms + vIcmsSt + vIpi + vPis + vCofins + vIss + vIbs + vCbs + vIs;
      const vTotal = parseNum(valorTotal);
      const vLiquido = Math.max(0, vTotal - totalImpostos);

      const finalStatus =
        statusNota === "Cancelada" || existing?.status_nota === "Cancelada"
          ? "Cancelada"
          : "Autorizada";
      const finalCategoria =
        finalStatus === "Cancelada"
          ? categoria.trim() || "Cancelada"
          : classifyCategoriaOperacao(tipoNota, dataVencimento || null, categoria.trim(), cfop);

      const cancelIso =
        finalStatus === "Cancelada" ? dataCancelamento || new Date().toISOString() : null;

      if (existing) {
        const updatePayload: FaturamentoNotaUpdate = {
          status_nota: finalStatus,
          categoria_operacao: finalCategoria,
          pdf_path: pdfPath,
          pdf_name: pdfFile.name,
          xml_path: xmlPath,
          xml_name: xmlFile.name,
          xml_hash: xmlHash || null,
          dados_especiais: dadosEspeciais,
        };
        if (serieClean) updatePayload.serie = serieClean;
        if (chaveClean) updatePayload.chave_acesso = chaveClean;
        if (protocolo.trim()) {
          updatePayload.protocolo = protocolo.trim();
          updatePayload.protocolo_autorizacao = protocolo.trim();
        }
        if (nomeImposto.trim() && (vTotal > 0 || nomeImposto.trim() !== "Sem imposto")) {
          updatePayload.nome_imposto = nomeImposto.trim();
        }
        if (finalStatus === "Cancelada") {
          updatePayload.justificativa_cancelamento = justificativa.trim() || null;
          updatePayload.data_cancelamento = cancelIso;
        }
        if (vTotal > 0) {
          updatePayload.valor_produtos_servicos = vTotal;
          updatePayload.valor_total_nf = vTotal;
          updatePayload.valor_icms = vIcms;
          updatePayload.valor_icms_st = vIcmsSt;
          updatePayload.valor_ipi = vIpi;
          updatePayload.valor_pis = vPis;
          updatePayload.valor_cofins = vCofins;
          updatePayload.valor_iss = vIss;
          updatePayload.valor_ibs = vIbs;
          updatePayload.valor_cbs = vCbs;
          updatePayload.valor_is = vIs;
          updatePayload.total_impostos = totalImpostos;
          updatePayload.valor_liquido = vLiquido;
        }

        const { error } = await db()
          .from("faturamento_notas")
          .update(updatePayload)
          .eq("id", existing.id);
        if (error) throw error;

        toast.success(
          finalStatus === "Cancelada"
            ? "Nota atualizada para CANCELADA e removida do faturamento"
            : "Nota fiscal atualizada com sucesso",
        );
      } else {
        const { error } = await db()
          .from("faturamento_notas")
          .insert({
            numero_nf: numClean,
            serie: serieClean,
            chave_acesso: chaveClean,
            protocolo: protocolo.trim() || null,
            protocolo_autorizacao: protocolo.trim() || null,
            tipo_nota: tipoNota,
            status_nota: finalStatus,
            categoria_operacao: finalCategoria,
            nome_imposto: nomeImposto.trim() || null,
            cfop: cfop.trim() || null,
            empresa_emissora: empresaNormalizada,
            cnpj_emissor: cnpjClean,
            cliente_nome: clienteNome.trim() || null,
            cliente_cnpj: onlyDigits(clienteCnpj) || null,
            data_emissao: dataEmissao || null,
            data_vencimento: dataVencimento || null,
            justificativa_cancelamento: finalStatus === "Cancelada" ? justificativa.trim() : null,
            data_cancelamento: cancelIso,
            pdf_path: pdfPath,
            pdf_name: pdfFile.name,
            xml_path: xmlPath,
            xml_name: xmlFile.name,
            xml_hash: xmlHash || null,
            dados_especiais: dadosEspeciais,
            valor_produtos_servicos: vTotal,
            valor_icms: vIcms,
            valor_icms_st: vIcmsSt,
            valor_ipi: vIpi,
            valor_pis: vPis,
            valor_cofins: vCofins,
            valor_iss: vIss,
            valor_ibs: vIbs,
            valor_cbs: vCbs,
            valor_is: vIs,
            total_impostos: totalImpostos,
            valor_total_nf: vTotal,
            valor_liquido: vLiquido,
          });
        if (error?.code === UNIQUE_VIOLATION) {
          blockAsDuplicate();
          return;
        }
        if (error) throw error;

        toast.success(
          finalStatus === "Cancelada"
            ? "Nota cancelada registrada para controle (fora do faturamento)"
            : "Nota fiscal importada com sucesso",
        );
      }

      resetForm();
      onSaved();
      onOpenChange(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro ao processar a nota fiscal.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogoConteudo className="max-h-[90vh] w-[min(94vw,42rem)] overflow-y-auto">
        <DialogHeader>
          <DialogoTitulo>Importar Nota Fiscal (Nota Já)</DialogoTitulo>
          <DialogoDescricao>
            Envie o PDF e o XML recebidos do Nota Já. Notas já cadastradas não podem ser inseridas
            novamente; apenas o cancelamento de uma nota ativa atualiza o registro existente para
            CANCELADA.
          </DialogoDescricao>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Uploads obrigatórios */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="nota-pdf">Arquivo PDF *</Label>
              <label
                htmlFor="nota-pdf"
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-2.5 texto-body hover:bg-muted/50"
              >
                <FileText className="size-icone-sm shrink-0 text-primary" />
                <span className="truncate">{pdfFile ? pdfFile.name : "Selecionar PDF..."}</span>
              </label>
              <input
                id="nota-pdf"
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="nota-xml">Arquivo XML *</Label>
              <label
                htmlFor="nota-xml"
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-2.5 texto-body hover:bg-muted/50"
              >
                <FileCode2 className="size-icone-sm shrink-0 text-primary" />
                <span className="truncate">{xmlFile ? xmlFile.name : "Selecionar XML..."}</span>
              </label>
              <input
                id="nota-xml"
                type="file"
                accept=".xml,application/xml,text/xml"
                className="sr-only"
                onChange={(e) => void handleXmlChange(e.target.files?.[0] ?? null)}
              />
            </div>
          </div>

          {/* Situação e Classificação */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Situação da Nota *</Label>
              <Select
                value={statusNota}
                onValueChange={(v) => setStatusNota(v as "Autorizada" | "Cancelada")}
              >
                <SelectTrigger aria-label="Situação da Nota">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Autorizada">Ativa</SelectItem>
                  <SelectItem value="Cancelada">Cancelada</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="nota-categoria">Categoria *</Label>
              <Input
                id="nota-categoria"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                placeholder="Ex.: Venda / Faturamento"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="nota-imposto">Nome do Imposto</Label>
              <Input
                id="nota-imposto"
                value={nomeImposto}
                onChange={(e) => setNomeImposto(e.target.value)}
                placeholder="Ex.: ICMS + PIS/COFINS"
              />
            </div>
          </div>

          {statusNota === "Cancelada" && (
            <div className="space-y-1.5 rounded-lg border border-destructive bg-status-parada-bg/30 p-3">
              <Label htmlFor="nota-justificativa">Justificativa do Cancelamento (Nota Já) *</Label>
              <Textarea
                id="nota-justificativa"
                rows={2}
                value={justificativa}
                onChange={(e) => setJustificativa(e.target.value)}
                placeholder="Informe a justificativa registrada no cancelamento do Nota Já"
              />
            </div>
          )}

          {/* Identificação */}
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="nota-numero">Número NF *</Label>
              <Input
                id="nota-numero"
                value={numeroNf}
                onChange={(e) => setNumeroNf(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nota-serie">Série</Label>
              <Input id="nota-serie" value={serie} onChange={(e) => setSerie(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Tipo</Label>
              <Select
                value={tipoNota}
                onValueChange={(v) => setTipoNota(v as "Produto" | "Serviço")}
              >
                <SelectTrigger aria-label="Tipo da Nota">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Produto">Produto</SelectItem>
                  <SelectItem value="Serviço">Serviço</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nota-cfop">CFOP</Label>
              <Input id="nota-cfop" value={cfop} onChange={(e) => setCfop(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="nota-chave">Chave de Acesso</Label>
              <Input
                id="nota-chave"
                value={chaveAcesso}
                onChange={(e) => setChaveAcesso(e.target.value)}
                placeholder="44 dígitos"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nota-protocolo">Protocolo</Label>
              <Input
                id="nota-protocolo"
                value={protocolo}
                onChange={(e) => setProtocolo(e.target.value)}
              />
            </div>
          </div>

          {/* Partes e Datas */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="nota-emitente">Emitente</Label>
              <Input
                id="nota-emitente"
                value={empresaEmissora}
                onChange={(e) => setEmpresaEmissora(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nota-cnpj-emit">CNPJ Emitente *</Label>
              <Input
                id="nota-cnpj-emit"
                value={cnpjEmissor}
                onChange={(e) => setCnpjEmissor(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nota-dest">Destinatário</Label>
              <Input
                id="nota-dest"
                value={clienteNome}
                onChange={(e) => setClienteNome(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nota-cnpj-dest">CNPJ/CPF Destinatário</Label>
              <Input
                id="nota-cnpj-dest"
                value={clienteCnpj}
                onChange={(e) => setClienteCnpj(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="nota-emissao">Data de Emissão</Label>
              <Input
                id="nota-emissao"
                type="date"
                value={dataEmissao}
                onChange={(e) => setDataEmissao(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nota-vencimento">Data de Vencimento</Label>
              <Input
                id="nota-vencimento"
                type="date"
                value={dataVencimento}
                onChange={(e) => setDataVencimento(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nota-valor">Valor Total (R$)</Label>
              <Input
                id="nota-valor"
                type="number"
                step="0.01"
                min="0"
                value={valorTotal}
                onChange={(e) => setValorTotal(e.target.value)}
              />
            </div>
          </div>

          {/* Impostos Detalhados */}
          <div className="rounded-lg border border-border bg-muted/20 p-3">
            <p className="mb-2 texto-small peso-medio text-muted-foreground">
              Impostos Detalhados (R$)
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {[
                { id: "icms", label: "ICMS", value: icms, set: setIcms },
                { id: "icmsSt", label: "ICMS ST", value: icmsSt, set: setIcmsSt },
                { id: "ipi", label: "IPI", value: ipi, set: setIpi },
                { id: "pis", label: "PIS", value: pis, set: setPis },
                { id: "cofins", label: "COFINS", value: cofins, set: setCofins },
                { id: "iss", label: "ISS", value: iss, set: setIss },
                { id: "ibs", label: "IBS", value: ibs, set: setIbs },
                { id: "cbs", label: "CBS", value: cbs, set: setCbs },
                { id: "isVal", label: "IS", value: isVal, set: setIsVal },
              ].map((field) => (
                <div key={field.id} className="space-y-1">
                  <Label htmlFor={`tax-${field.id}`} className="texto-small">
                    {field.label}
                  </Label>
                  <Input
                    id={`tax-${field.id}`}
                    type="number"
                    step="0.01"
                    min="0"
                    value={field.value}
                    onChange={(e) => field.set(e.target.value)}
                    className="h-8 texto-small"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Dados Especiais */}
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-muted/20 p-3">
            <Checkbox
              checked={dadosEspeciais}
              onCheckedChange={(v) => setDadosEspeciais(v === true)}
              className="mt-0.5"
            />
            <span className="texto-body leading-snug">
              <span className="peso-medio">Nota com dados especiais</span>
              <span className="block texto-small text-muted-foreground">
                Use apenas em casos excepcionais que exijam permissão para remoção definitiva
                posterior.
              </span>
            </span>
          </label>

          {duplicateError && (
            <div
              role="alert"
              className="rounded-lg border border-destructive bg-status-parada-bg px-3.5 py-3 texto-body peso-titulo text-destructive"
            >
              {duplicateError}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="mr-2 size-icone-sm animate-spin" /> Processando...
                </>
              ) : (
                <>
                  <Upload className="mr-2 size-icone-sm" /> Salvar Nota
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogoConteudo>
    </Dialog>
  );
}
