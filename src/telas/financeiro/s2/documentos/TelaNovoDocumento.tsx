/** Cadastrar novo documento (S2 /documentos/novo): dados gerais e PDF principal. */
import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ds/Card";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { logAudit } from "@/lib/s2/auditoria";
import { db } from "@/lib/s2/db";
import { CATEGORIES, uploadPdf, useDocumentos, useRefreshAll } from "@/lib/s2/gestao";
import type { PropsDetalhe } from "@/telas/registro";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogoConteudo,
  DialogoDescricao,
  DialogoTitulo,
} from "../ui";
import { DateInput, PdfDropzone } from "./comum";
import { CamposCadastrais, DOCUMENTO_VAZIO, payloadDocumento } from "./dialogos";

function Passo({ n, titulo, texto }: { n: number; titulo: string; texto: string }) {
  return (
    <div className="mb-6 flex items-start gap-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary texto-h3 text-primary-foreground">
        {n}
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="texto-h2">{titulo}</h2>
        <p className="text-muted-foreground">{texto}</p>
      </div>
    </div>
  );
}

export default function TelaNovoDocumento({ modulo, secao, id }: PropsDetalhe) {
  const navigate = useNavigate();
  const voltar = () =>
    void navigate({ to: "/$modulo/$secao", params: { modulo: modulo.slug, secao: secao.slug } });
  const { data: docs = [] } = useDocumentos();
  const refresh = useRefreshAll();
  const pdfRef = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState(DOCUMENTO_VAZIO);
  const [extras, setExtras] = useState<string[]>([]);
  const [novaCatAberta, setNovaCatAberta] = useState(false);
  const [novaCat, setNovaCat] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [semVencimento, setSemVencimento] = useState(false);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const categorias = useMemo(() => {
    const set = new Set<string>(CATEGORIES);
    for (const d of docs) if (d.category?.trim()) set.add(d.category.trim());
    for (const c of extras) set.add(c);
    return Array.from(set);
  }, [docs, extras]);

  if (id !== "novo") {
    return (
      <Pagina sobretitulo={modulo.nome} modulo={modulo} titulo={secao.nome}>
        <EstadoVazio titulo="Página não encontrada" texto="Abra os documentos pela lista." />
      </Pagina>
    );
  }

  function validar() {
    if (!form.name.trim()) {
      toast.error("Informe o nome do documento.");
      return false;
    }
    if (
      form.renewal_frequency === "Personalizado" &&
      (!form.renewal_custom_days || Number(form.renewal_custom_days) < 1)
    ) {
      toast.error("Informe um ciclo personalizado válido (em dias).");
      return false;
    }
    return true;
  }

  function adicionarCategoria() {
    const c = novaCat.trim();
    if (!c) return void toast.error("Informe o nome da categoria.");
    setExtras((p) => (p.includes(c) ? p : [...p, c]));
    setForm({ ...form, category: c });
    setNovaCat("");
    setNovaCatAberta(false);
    toast.success(`Categoria "${c}" adicionada.`);
  }

  async function salvar() {
    if (!validar()) return;
    if (!arquivo) return void toast.error("Anexe o PDF principal do documento.");
    const venc = semVencimento ? "" : expiryDate;
    if (issueDate && venc && venc < issueDate) {
      return void toast.error("A data de vencimento deve ser posterior à data de emissão.");
    }
    setSaving(true);
    try {
      const payload = payloadDocumento(form);
      const path = await uploadPdf(arquivo, "documentos");
      const { error } = await db()
        .from("documents")
        .insert({
          ...payload,
          status: "Vigente",
          issue_date: issueDate || null,
          expiry_date: venc || null,
          file_url: path,
          file_name: arquivo.name,
        });
      if (error) throw error;
      await logAudit(
        "CRIOU",
        `Documento: ${payload.name}`,
        `Categoria: ${payload.category} • PDF principal anexado`,
      );
      refresh();
      toast.success("Documento cadastrado.");
      voltar();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar o documento.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Pagina
      sobretitulo={`${modulo.nome} · ${secao.nome}`}
      modulo={modulo}
      titulo="Cadastrar novo documento"
      acoes={
        <Button asChild variant="outline">
          <Link to="/$modulo/$secao" params={{ modulo: modulo.slug, secao: secao.slug }}>
            <ArrowLeft aria-hidden /> Voltar para documentos
          </Link>
        </Button>
      }
    >
      <Card className="p-6">
        <Passo
          n={1}
          titulo="Dados gerais"
          texto="Passo 1 de 2 — preencha os dados cadastrais do documento."
        />
        <CamposCadastrais
          form={form}
          setForm={setForm}
          categorias={categorias}
          aoNovaCategoria={() => setNovaCatAberta(true)}
        />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={voltar} disabled={saving}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              if (!validar()) return;
              pdfRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              toast.info("Agora informe as datas e anexe o PDF principal no passo 2.");
            }}
          >
            Continuar para o PDF
          </Button>
        </div>
      </Card>

      <div ref={pdfRef}>
        <Card className="p-6">
          <Passo
            n={2}
            titulo="Anexar PDF"
            texto="Passo 2 de 2 — informe as datas e anexe o PDF principal."
          />
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
              <div className="flex flex-col gap-1">
                <Label htmlFor="novo-emissao">Data de emissão</Label>
                <DateInput
                  id="novo-emissao"
                  value={issueDate}
                  onChange={setIssueDate}
                  className="sm:w-56"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="novo-venc">Data de vencimento</Label>
                <DateInput
                  id="novo-venc"
                  value={semVencimento ? "" : expiryDate}
                  onChange={setExpiryDate}
                  disabled={semVencimento}
                  className="sm:w-56"
                />
              </div>
              <label className="flex h-alvo-toque cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={semVencimento}
                  onChange={(e) => {
                    setSemVencimento(e.target.checked);
                    if (e.target.checked) setExpiryDate("");
                  }}
                />
                Não possui vencimento
              </label>
            </div>
            <div className="flex flex-col gap-1">
              <Label>PDF principal</Label>
              <PdfDropzone file={arquivo} onFile={setArquivo} />
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="outline" onClick={voltar} disabled={saving}>
              Voltar
            </Button>
            <Button onClick={() => void salvar()} disabled={saving}>
              {saving ? "Salvando…" : "Salvar documento"}
            </Button>
          </div>
        </Card>
      </div>

      <Dialog open={novaCatAberta} onOpenChange={setNovaCatAberta}>
        <DialogoConteudo className="w-[min(92vw,28rem)]">
          <DialogHeader>
            <DialogoTitulo>Cadastrar nova categoria</DialogoTitulo>
            <DialogoDescricao>
              Informe o nome da nova categoria para este documento.
            </DialogoDescricao>
          </DialogHeader>
          <div className="flex flex-col gap-1">
            <Label htmlFor="nova-categoria">Nome da categoria</Label>
            <Input
              id="nova-categoria"
              placeholder="Ex.: Trabalhista, Fiscal, ISO…"
              value={novaCat}
              onChange={(e) => setNovaCat(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  adicionarCategoria();
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNovaCatAberta(false)}>
              Cancelar
            </Button>
            <Button onClick={adicionarCategoria}>Adicionar</Button>
          </DialogFooter>
        </DialogoConteudo>
      </Dialog>
    </Pagina>
  );
}
