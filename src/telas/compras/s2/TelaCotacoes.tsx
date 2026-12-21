import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Database, Mail, Phone, Plus, Search, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DialogoConfirmar, DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Field } from "@/components/ds/Field";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import { useAcesso } from "@/lib/acesso";
import { exigirBanco, mensagemErro, numeroOuNulo, textoErro } from "@/lib/gravacao";
import { logAudit } from "@/lib/s2/auditoria";
import {
  useAvaliacoes,
  useCotacoes,
  useDocumentosParaCotacao,
  useFornecedoresCompras,
  useRecarregarS2,
  type FornecedorCompras,
} from "@/lib/s2/dados";
import { QUOTE_STATUSES, formatCurrency, resumoAvaliacoes, type Cotacao } from "@/lib/s2/logistica";
import type { PropsTela } from "@/telas/registro";
import { cn } from "@/lib/utils";

const TOM_STATUS: Record<string, "verde" | "laranja" | "neutro"> = {
  Aprovado: "verde",
  Recusado: "laranja",
  Pendente: "neutro",
};

type RascunhoCotacao = {
  supplier_id: string;
  document_id: string;
  amount: string;
  status: string;
  notes: string;
};
type RascunhoAvaliacao = {
  supplier_id: string;
  document_id: string;
  rating: number;
  comment: string;
};

/**
 * Porte de S2 /fornecedores (cotações e avaliações) e das abas Cotações e
 * Avaliação do detalhe de documento. Os fornecedores são os do cadastro
 * mestre (Cadastros → Fornecedores); o cadastro de prestadores do S2 não é
 * repetido aqui.
 */
export default function TelaCotacoes({ modulo, secao }: PropsTela) {
  const fornecedoresQ = useFornecedoresCompras();
  const { data: cotacoes = [] } = useCotacoes();
  const { data: avaliacoes = [] } = useAvaliacoes();
  const { data: documentos = [] } = useDocumentosParaCotacao();
  const { eAdmin } = useAcesso();
  const recarregar = useRecarregarS2();
  const [busca, setBusca] = useState("");
  const [cotacao, setCotacao] = useState<RascunhoCotacao | null>(null);
  const [avaliacao, setAvaliacao] = useState<RascunhoAvaliacao | null>(null);
  const [removendo, setRemovendo] = useState<Cotacao | null>(null);
  const [salvando, setSalvando] = useState(false);

  const fornecedores = useMemo(() => {
    const t = busca.trim().toLowerCase();
    const lista = fornecedoresQ.data ?? [];
    return t
      ? lista.filter((f) => [f.nome, f.grupo].some((v) => v?.toLowerCase().includes(t)))
      : lista;
  }, [fornecedoresQ.data, busca]);

  const nomeDocumento = (id: string | null) => documentos.find((d) => d.id === id)?.name ?? null;

  async function salvarCotacao() {
    if (!cotacao) return;
    const f = (fornecedoresQ.data ?? []).find((x) => x.id === cotacao.supplier_id);
    if (!f) return void toast.error("Selecione um fornecedor.");
    setSalvando(true);
    try {
      const payload = {
        document_id: cotacao.document_id || null,
        supplier_id: f.id,
        supplier_name: f.nome,
        contact: f.telefone_comercial ?? f.emails_comercial[0] ?? null,
        amount: numeroOuNulo(cotacao.amount),
        status: cotacao.status,
        notes: cotacao.notes.trim() || null,
      };
      const { error } = await exigirBanco().from("quotes").insert(payload);
      if (error) return void toast.error(mensagemErro(error));
      setCotacao(null);
      await recarregar();
      await logAudit(
        "CRIOU",
        `Cotação: ${f.nome}`,
        [formatCurrency(payload.amount), payload.status].join(" · "),
      );
      toast.success("Orçamento vinculado.");
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  async function mudarStatus(q: Cotacao, status: string) {
    try {
      const { error } = await exigirBanco().from("quotes").update({ status }).eq("id", q.id);
      if (error) return void toast.error(mensagemErro(error));
      await recarregar();
      await logAudit("EDITOU", `Cotação: ${q.supplier_name ?? "—"}`, `Status ${status}`);
    } catch (e) {
      toast.error(textoErro(e));
    }
  }

  async function remover() {
    const q = removendo;
    setRemovendo(null);
    if (!q) return;
    try {
      const { error } = await exigirBanco().from("quotes").delete().eq("id", q.id);
      if (error) return void toast.error(mensagemErro(error));
      await recarregar();
      await logAudit("EXCLUIU", `Cotação: ${q.supplier_name ?? "—"}`, formatCurrency(q.amount));
    } catch (e) {
      toast.error(textoErro(e));
    }
  }

  async function salvarAvaliacao() {
    if (!avaliacao) return;
    if (!avaliacao.supplier_id) return void toast.error("Selecione o fornecedor avaliado.");
    setSalvando(true);
    try {
      const { error } = await exigirBanco()
        .from("evaluations")
        .insert({
          supplier_id: avaliacao.supplier_id,
          document_id: avaliacao.document_id || null,
          rating: avaliacao.rating,
          comment: avaliacao.comment.trim() || null,
        });
      if (error) return void toast.error(mensagemErro(error));
      const nome = (fornecedoresQ.data ?? []).find((f) => f.id === avaliacao.supplier_id)?.nome;
      setAvaliacao(null);
      await recarregar();
      await logAudit("CRIOU", `Avaliação: ${nome ?? "—"}`, `Nota ${avaliacao.rating}`);
      toast.success("Avaliação registrada.");
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  const opcoesFornecedor = (
    <>
      <option value="">Selecione</option>
      {(fornecedoresQ.data ?? []).map((f) => (
        <option key={f.id} value={f.id}>
          {f.nome}
        </option>
      ))}
    </>
  );
  const opcoesDocumento = (
    <>
      <option value="">Sem documento vinculado</option>
      {documentos.map((d) => (
        <option key={d.id} value={d.id}>
          {d.name}
        </option>
      ))}
    </>
  );

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao="Prestadores de serviço, orçamentos e avaliações"
      acoes={
        <>
          <Button variant="outline" asChild>
            <Link to="/cadastros/$secao" params={{ secao: "fornecedores" }}>
              <Database aria-hidden /> Cadastro de fornecedores
            </Link>
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              setAvaliacao({ supplier_id: "", document_id: "", rating: 5, comment: "" })
            }
          >
            <Star aria-hidden /> Avaliar fornecedor
          </Button>
          <Button
            variant="destaque"
            onClick={() =>
              setCotacao({
                supplier_id: "",
                document_id: "",
                amount: "",
                status: "Pendente",
                notes: "",
              })
            }
          >
            <Plus aria-hidden /> Nova cotação
          </Button>
        </>
      }
    >
      <label className="relative w-full max-w-md">
        <span className="sr-only">Buscar fornecedor</span>
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
        />
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por fornecedor ou grupo"
          className="pl-9"
        />
      </label>

      {fornecedoresQ.isLoading ? (
        <p className="text-muted-foreground">Carregando…</p>
      ) : fornecedores.length === 0 ? (
        <div className="rounded-md border border-border bg-card">
          <EstadoVazio
            titulo="Nenhum fornecedor encontrado."
            texto="Cadastre em Cadastros → Fornecedores."
          />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {fornecedores.map((f) => (
            <CartaoFornecedor
              key={f.id}
              f={f}
              cotacoes={cotacoes.filter((q) => q.supplier_id === f.id)}
              resumo={resumoAvaliacoes(f.id, avaliacoes)}
              nomeDocumento={nomeDocumento}
              podeExcluir={eAdmin}
              aoMudarStatus={mudarStatus}
              aoRemover={setRemovendo}
            />
          ))}
        </div>
      )}

      <DialogoFormulario
        aberto={!!cotacao}
        aoFechar={() => setCotacao(null)}
        titulo="Novo orçamento"
        rotuloSalvar="Vincular orçamento"
        salvando={salvando}
        aoSalvar={salvarCotacao}
      >
        {cotacao ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="cot-forn" rotulo="Fornecedor *">
              <SelectNativo
                value={cotacao.supplier_id}
                onChange={(e) => setCotacao({ ...cotacao, supplier_id: e.target.value })}
              >
                {opcoesFornecedor}
              </SelectNativo>
            </Field>
            <Field id="cot-valor" rotulo="Valor cotado (R$)">
              <Input
                inputMode="decimal"
                value={cotacao.amount}
                onChange={(e) => setCotacao({ ...cotacao, amount: e.target.value })}
              />
            </Field>
            <Field id="cot-status" rotulo="Status">
              <SelectNativo
                value={cotacao.status}
                onChange={(e) => setCotacao({ ...cotacao, status: e.target.value })}
              >
                {QUOTE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </SelectNativo>
            </Field>
            <Field id="cot-doc" rotulo="Documento / serviço">
              <SelectNativo
                value={cotacao.document_id}
                onChange={(e) => setCotacao({ ...cotacao, document_id: e.target.value })}
              >
                {opcoesDocumento}
              </SelectNativo>
            </Field>
            <Field id="cot-obs" rotulo="Observações" className="sm:col-span-2">
              <Input
                value={cotacao.notes}
                onChange={(e) => setCotacao({ ...cotacao, notes: e.target.value })}
              />
            </Field>
          </div>
        ) : null}
      </DialogoFormulario>

      <DialogoFormulario
        aberto={!!avaliacao}
        aoFechar={() => setAvaliacao(null)}
        titulo="Avaliação do fornecedor"
        rotuloSalvar="Salvar avaliação"
        salvando={salvando}
        aoSalvar={salvarAvaliacao}
      >
        {avaliacao ? (
          <div className="grid gap-4">
            <Field id="ava-forn" rotulo="Fornecedor avaliado *">
              <SelectNativo
                value={avaliacao.supplier_id}
                onChange={(e) => setAvaliacao({ ...avaliacao, supplier_id: e.target.value })}
              >
                {opcoesFornecedor}
              </SelectNativo>
            </Field>
            <Field id="ava-doc" rotulo="Documento / serviço">
              <SelectNativo
                value={avaliacao.document_id}
                onChange={(e) => setAvaliacao({ ...avaliacao, document_id: e.target.value })}
              >
                {opcoesDocumento}
              </SelectNativo>
            </Field>
            <fieldset className="flex flex-col gap-1">
              <legend className="texto-small peso-medio">
                Nota do serviço: {avaliacao.rating} de 5
              </legend>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Nota ${n}`}
                    aria-pressed={n <= avaliacao.rating}
                    onClick={() => setAvaliacao({ ...avaliacao, rating: n })}
                    className="rounded-sm p-1 hover:bg-muted"
                  >
                    <Estrela cheia={n <= avaliacao.rating} grande />
                  </button>
                ))}
              </div>
            </fieldset>
            <Field id="ava-coment" rotulo="Comentário sobre a qualidade do serviço">
              <Textarea
                rows={3}
                value={avaliacao.comment}
                onChange={(e) => setAvaliacao({ ...avaliacao, comment: e.target.value })}
              />
            </Field>
          </div>
        ) : null}
      </DialogoFormulario>

      <DialogoConfirmar
        aberto={!!removendo}
        aoFechar={() => setRemovendo(null)}
        titulo="Remover cotação?"
        texto={
          removendo ? `${removendo.supplier_name ?? ""} · ${formatCurrency(removendo.amount)}` : ""
        }
        rotulo="Remover"
        aoConfirmar={remover}
      />
    </Pagina>
  );
}

function Estrela({ cheia, grande }: { cheia: boolean; grande?: boolean }) {
  return (
    <Star
      aria-hidden
      className={cn(
        grande ? "size-icone-md" : "size-icone-sm",
        cheia ? "fill-destaque text-destaque" : "text-muted-foreground",
      )}
    />
  );
}

function CartaoFornecedor({
  f,
  cotacoes,
  resumo,
  nomeDocumento,
  podeExcluir,
  aoMudarStatus,
  aoRemover,
}: {
  f: FornecedorCompras;
  cotacoes: Cotacao[];
  resumo: ReturnType<typeof resumoAvaliacoes>;
  nomeDocumento: (id: string | null) => string | null;
  podeExcluir: boolean;
  aoMudarStatus: (q: Cotacao, status: string) => void;
  aoRemover: (q: Cotacao) => void;
}) {
  const { media, notas, ultima } = resumo;
  return (
    <article className="flex flex-col gap-3 rounded-md border border-border bg-card p-5">
      <div className="min-w-0">
        <p className="truncate peso-titulo">{f.nome}</p>
        <p className="texto-small text-muted-foreground">{f.grupo ?? "—"}</p>
      </div>
      <div className="flex flex-col gap-1 texto-small text-muted-foreground">
        {f.telefone_comercial ? (
          <p className="flex items-center gap-2">
            <Phone aria-hidden className="size-icone-sm" /> {f.telefone_comercial}
          </p>
        ) : null}
        {f.emails_comercial[0] ? (
          <p className="flex items-center gap-2 truncate">
            <Mail aria-hidden className="size-icone-sm" /> {f.emails_comercial[0]}
          </p>
        ) : null}
      </div>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <Estrela key={n} cheia={media !== null && n <= Math.round(media)} />
        ))}
        <span className="ml-2 texto-small text-muted-foreground">
          {media !== null ? `${media.toFixed(1)} (${notas.length})` : "Sem avaliações"}
        </span>
      </div>
      {cotacoes.length > 0 ? (
        <ul className="flex flex-col gap-2 border-t border-border pt-3">
          {cotacoes.map((q) => (
            <li key={q.id} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="num">{formatCurrency(q.amount)}</span>
                <Selo tom={TOM_STATUS[q.status] ?? "neutro"}>{q.status}</Selo>
              </div>
              <div className="flex items-center gap-1">
                <label className="flex-1">
                  <span className="sr-only">Status da cotação</span>
                  <SelectNativo value={q.status} onChange={(e) => aoMudarStatus(q, e.target.value)}>
                    {QUOTE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </SelectNativo>
                </label>
                {podeExcluir ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remover cotação"
                    className="text-destructive"
                    onClick={() => aoRemover(q)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                ) : null}
              </div>
              {nomeDocumento(q.document_id) || q.notes ? (
                <p className="texto-small text-muted-foreground">
                  {[nomeDocumento(q.document_id), q.notes].filter(Boolean).join(" · ")}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {ultima?.comment ? (
        <p className="border-t border-border pt-3 texto-small text-muted-foreground italic">
          “{ultima.comment}”
        </p>
      ) : null}
    </article>
  );
}
