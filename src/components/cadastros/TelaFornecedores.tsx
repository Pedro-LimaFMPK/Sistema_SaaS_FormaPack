import { useState } from "react";
import { Archive, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { DialogoConfirmar, DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { Field } from "@/components/ds/Field";
import { Selo } from "@/components/ds/Selo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import { formatarDocumento, lerDocumento, separarEmails } from "@/lib/cadastros/clientes";
import { useRecarregar, useTabela } from "@/lib/cadastros/dados";
import { digitos, exigirBanco, mensagemErro, textoErro, vazioParaNulo } from "@/lib/gravacao";

/**
 * Porte de S1 EntityTab (fornecedores) sobre o cadastro da planilha
 * CADASTRO_FORNECEDORES (D-011): lista dos ativos, busca, novo/editar e arquivar.
 */
interface Fornecedor {
  id: string;
  nome: string;
  tipo: "venda" | "servico" | "venda_e_servico" | "sem_nota" | null;
  regime_tributario: "lucro_real" | "lucro_presumido" | "simples_nacional" | null;
  tipo_documento: "cnpj" | "cpf" | null;
  documento: string | null;
  telefone_comercial: string | null;
  telefone_financeiro: string | null;
  emails_comercial: string[];
  emails_financeiro: string[];
  grupo: string | null;
  insumos_descricao: string | null;
  ativo: boolean;
}
type Rascunho = Partial<Omit<Fornecedor, "emails_comercial" | "emails_financeiro">> & {
  emails_comercial?: string;
  emails_financeiro?: string;
  documentoTexto?: string;
};

const TIPOS = [
  { valor: "venda", rotulo: "Venda" },
  { valor: "servico", rotulo: "Serviço" },
  { valor: "venda_e_servico", rotulo: "Venda e serviço" },
  { valor: "sem_nota", rotulo: "Sem nota" },
];
const REGIMES = [
  { valor: "simples_nacional", rotulo: "Simples Nacional" },
  { valor: "lucro_presumido", rotulo: "Lucro Presumido" },
  { valor: "lucro_real", rotulo: "Lucro Real" },
];
const TABELA = "fornecedores";
const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");

export function TelaFornecedores() {
  const q = useTabela<Fornecedor>(TABELA, { ordem: ["nome"], somente: { ativo: true } });
  const recarregar = useRecarregar();
  const [editando, setEditando] = useState<Rascunho | null>(null);
  const [arquivando, setArquivando] = useState<Fornecedor | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    if (!editando) return;
    const nome = editando.nome?.trim();
    if (!nome) return void toast.error("Informe o nome do fornecedor.");
    const doc = lerDocumento(editando.documentoTexto ?? "");
    if (!doc.ok) return void toast.error(doc.erro);
    const payload = {
      nome,
      tipo: editando.tipo || null,
      regime_tributario: editando.regime_tributario || null,
      tipo_documento: doc.tipo,
      documento: doc.documento,
      telefone_comercial: vazioParaNulo(editando.telefone_comercial),
      telefone_financeiro: vazioParaNulo(editando.telefone_financeiro),
      emails_comercial: separarEmails(editando.emails_comercial ?? ""),
      emails_financeiro: separarEmails(editando.emails_financeiro ?? ""),
      grupo: vazioParaNulo(editando.grupo),
      insumos_descricao: vazioParaNulo(editando.insumos_descricao),
    };
    setSalvando(true);
    try {
      const db = exigirBanco();
      const { error } = editando.id
        ? await db.from(TABELA).update(payload).eq("id", editando.id)
        : await db.from(TABELA).insert(payload);
      if (error)
        return void toast.error(mensagemErro(error, "Já existe um cadastro com este CNPJ."));
      toast.success("Cadastro salvo.");
      setEditando(null);
      await recarregar(TABELA);
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  async function arquivar() {
    const alvo = arquivando;
    setArquivando(null);
    if (!alvo) return;
    try {
      const { error } = await exigirBanco().from(TABELA).update({ ativo: false }).eq("id", alvo.id);
      if (error) return void toast.error("Não foi possível arquivar.");
      toast.success("Cadastro arquivado.");
      await recarregar(TABELA);
    } catch (e) {
      toast.error(textoErro(e));
    }
  }

  const colunas: Coluna<Fornecedor>[] = [
    {
      chave: "nome",
      titulo: "Nome",
      valor: (f) => <span className="text-foreground">{f.nome}</span>,
    },
    {
      chave: "tipo",
      titulo: "Tipo",
      valor: (f) => (f.tipo ? <Selo>{TIPOS.find((t) => t.valor === f.tipo)?.rotulo}</Selo> : null),
    },
    {
      chave: "doc",
      titulo: "CNPJ",
      valor: (f) =>
        f.documento ? <span className="texto-codigo">{formatarDocumento(f.documento)}</span> : null,
    },
    { chave: "grupo", titulo: "Grupo", valor: (f) => f.grupo },
    { chave: "tel", titulo: "Telefone", valor: (f) => f.telefone_comercial },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (f) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              setEditando({
                ...f,
                emails_comercial: f.emails_comercial.join("; "),
                emails_financeiro: f.emails_financeiro.join("; "),
                documentoTexto: formatarDocumento(f.documento),
              })
            }
          >
            <Pencil aria-hidden />
            Editar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive"
            onClick={() => setArquivando(f)}
          >
            <Archive aria-hidden />
            Arquivar
          </Button>
        </div>
      ),
    },
  ];
  const set = <K extends keyof Rascunho>(k: K, v: Rascunho[K]) =>
    setEditando((r) => (r ? { ...r, [k]: v } : r));

  return (
    <>
      <DataTable
        colunas={colunas}
        linhas={q.data ?? []}
        carregando={q.isLoading}
        erro={q.error ? "Não foi possível carregar os cadastros." : null}
        chaveLinha={(f) => f.id}
        placeholderBusca="Buscar por nome, grupo ou CNPJ"
        filtro={(f, t) => {
          const n = semAcento(t);
          const d = digitos(t);
          return (
            semAcento(f.nome).includes(n) ||
            semAcento(f.grupo ?? "").includes(n) ||
            semAcento(f.insumos_descricao ?? "").includes(n) ||
            (d.length >= 2 && digitos(f.documento).includes(d))
          );
        }}
        limite={300}
        barra={
          <Button variant="destaque" onClick={() => setEditando({})}>
            <Plus aria-hidden />
            Novo fornecedor
          </Button>
        }
      />

      <DialogoFormulario
        aberto={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={editando?.id ? "Editar fornecedor" : "Novo fornecedor"}
        salvando={salvando}
        aoSalvar={salvar}
        largo
      >
        {editando ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="for-nome" rotulo="Nome *" className="sm:col-span-2">
              <Input value={editando.nome ?? ""} onChange={(e) => set("nome", e.target.value)} />
            </Field>
            <Field id="for-tipo" rotulo="Tipo">
              <SelectNativo
                value={editando.tipo ?? ""}
                onChange={(e) => set("tipo", (e.target.value || null) as Fornecedor["tipo"])}
              >
                <option value="">Não informado</option>
                {TIPOS.map((t) => (
                  <option key={t.valor} value={t.valor}>
                    {t.rotulo}
                  </option>
                ))}
              </SelectNativo>
            </Field>
            <Field id="for-regime" rotulo="Regime tributário">
              <SelectNativo
                value={editando.regime_tributario ?? ""}
                onChange={(e) =>
                  set(
                    "regime_tributario",
                    (e.target.value || null) as Fornecedor["regime_tributario"],
                  )
                }
              >
                <option value="">Não informado</option>
                {REGIMES.map((t) => (
                  <option key={t.valor} value={t.valor}>
                    {t.rotulo}
                  </option>
                ))}
              </SelectNativo>
            </Field>
            <Field id="for-doc" rotulo="CNPJ / CPF">
              <Input
                inputMode="numeric"
                value={editando.documentoTexto ?? ""}
                onChange={(e) => set("documentoTexto", e.target.value)}
              />
            </Field>
            <Field id="for-grupo" rotulo="Grupo" ajuda="Ex.: Papel, Tinta, Faca, Serviço.">
              <Input value={editando.grupo ?? ""} onChange={(e) => set("grupo", e.target.value)} />
            </Field>
            <Field id="for-telc" rotulo="Telefone comercial">
              <Input
                value={editando.telefone_comercial ?? ""}
                onChange={(e) => set("telefone_comercial", e.target.value)}
              />
            </Field>
            <Field id="for-telf" rotulo="Telefone financeiro">
              <Input
                value={editando.telefone_financeiro ?? ""}
                onChange={(e) => set("telefone_financeiro", e.target.value)}
              />
            </Field>
            <Field id="for-emc" rotulo="E-mails comerciais" ajuda="Separe por ; ou vírgula.">
              <Textarea
                value={editando.emails_comercial ?? ""}
                onChange={(e) => set("emails_comercial", e.target.value)}
              />
            </Field>
            <Field id="for-emf" rotulo="E-mails financeiros" ajuda="Separe por ; ou vírgula.">
              <Textarea
                value={editando.emails_financeiro ?? ""}
                onChange={(e) => set("emails_financeiro", e.target.value)}
              />
            </Field>
            <Field id="for-ins" rotulo="Insumos fornecidos / observações" className="sm:col-span-2">
              <Textarea
                rows={3}
                value={editando.insumos_descricao ?? ""}
                onChange={(e) => set("insumos_descricao", e.target.value)}
              />
            </Field>
          </div>
        ) : null}
      </DialogoFormulario>

      <DialogoConfirmar
        aberto={!!arquivando}
        aoFechar={() => setArquivando(null)}
        titulo="Arquivar cadastro"
        texto={`Arquivar "${arquivando?.nome ?? ""}"? Ele deixará de aparecer nas listas e buscas.`}
        rotulo="Sim, arquivar"
        aoConfirmar={arquivar}
      />
    </>
  );
}
