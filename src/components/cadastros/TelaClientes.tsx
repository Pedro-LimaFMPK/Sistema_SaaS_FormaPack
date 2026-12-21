import { useState } from "react";
import { Archive, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { DialogoConfirmar, DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { SeletorRepresentante } from "@/components/cadastros/SeletorRepresentante";
import { Field } from "@/components/ds/Field";
import { Selo } from "@/components/ds/Selo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import {
  EMPRESAS,
  TIPOS_FATURAMENTO,
  diasDaCondicao,
  formatarDocumento,
  lerDocumento,
  separarEmails,
  type Cliente,
} from "@/lib/cadastros/clientes";
import { useRecarregar, useTabela } from "@/lib/cadastros/dados";
import { SELECT_CLIENTE, clientBrandKey } from "@/lib/s1/client-mapping";
import {
  digitos,
  exigirBanco,
  mensagemErro,
  numeroOuNulo,
  textoErro,
  vazioParaNulo,
} from "@/lib/gravacao";

/**
 * Porte de S1 EntityTab (clientes): lista dos não arquivados, busca por nome,
 * razão social, código ou CNPJ, novo/editar em dois blocos e arquivar.
 * Usada em Cadastros → Clientes e dentro do Gerenciamento de Contas (D-028),
 * onde pode ser filtrada por marca (`marca` = clientBrandKey do nome fantasia).
 */
type ClienteLinha = Cliente & { representantes?: { nome: string } | null };
type Rascunho = Partial<Omit<Cliente, "emails">> & { emails?: string; documentoTexto?: string };
const TABELA = "clientes";
const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");

export function TelaClientes({
  marca,
  fantasiaPadrao,
}: {
  /** Só os clientes desta marca (chave de clientBrandKey). */
  marca?: string;
  /** Nome fantasia sugerido no "Novo cliente". */
  fantasiaPadrao?: string;
} = {}) {
  const q = useTabela<ClienteLinha>(TABELA, {
    ordem: ["razao_social"],
    somente: { arquivado: false },
    select: SELECT_CLIENTE,
  });
  const linhas = marca
    ? (q.data ?? []).filter(
        (c) => clientBrandKey({ nomeFantasia: c.nome_fantasia, name: c.razao_social }) === marca,
      )
    : (q.data ?? []);
  const recarregar = useRecarregar();
  const [editando, setEditando] = useState<Rascunho | null>(null);
  const [arquivando, setArquivando] = useState<Cliente | null>(null);
  const [salvando, setSalvando] = useState(false);

  function abrir(c?: Cliente) {
    setEditando(
      c
        ? { ...c, emails: c.emails.join("; "), documentoTexto: formatarDocumento(c.documento) }
        : { comissao_pct: 0, nome_fantasia: fantasiaPadrao ?? "" },
    );
  }

  async function salvar() {
    if (!editando) return;
    const razao = editando.razao_social?.trim();
    if (!razao) return void toast.error("Informe a Razão Social.");
    const doc = lerDocumento(editando.documentoTexto ?? "");
    if (!doc.ok) return void toast.error(doc.erro);
    const uf = (v?: string | null) => vazioParaNulo(v)?.toUpperCase().slice(0, 2) ?? null;
    const payload = {
      razao_social: razao,
      // Fantasia vazia recebe a razão social (regra do cadastro v2).
      nome_fantasia: editando.nome_fantasia?.trim() || razao,
      tipo_documento: doc.tipo,
      documento: doc.documento,
      inscricao_estadual: vazioParaNulo(editando.inscricao_estadual),
      emails: separarEmails(editando.emails ?? ""),
      empresa: editando.empresa || null,
      representante_id: editando.representante_id || null,
      alerta_operacional: vazioParaNulo(editando.alerta_operacional),
      comissao_pct: numeroOuNulo(editando.comissao_pct) ?? 0,
      condicao_pagamento: vazioParaNulo(editando.condicao_pagamento),
      condicao_pagamento_dias: diasDaCondicao(editando.condicao_pagamento),
      tipo_faturamento: editando.tipo_faturamento || null,
      uf_faturamento: uf(editando.uf_faturamento),
      endereco_fiscal: vazioParaNulo(editando.endereco_fiscal),
      endereco_entrega: vazioParaNulo(editando.endereco_entrega),
      cidade: vazioParaNulo(editando.cidade),
      uf: uf(editando.uf),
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
      const { error } = await exigirBanco()
        .from(TABELA)
        .update({ arquivado: true })
        .eq("id", alvo.id);
      if (error) return void toast.error("Não foi possível arquivar.");
      toast.success("Cadastro arquivado.");
      await recarregar(TABELA);
    } catch (e) {
      toast.error(textoErro(e));
    }
  }

  const colunas: Coluna<ClienteLinha>[] = [
    {
      chave: "razao",
      titulo: "Razão social",
      valor: (c) => (
        <span className="flex items-center gap-2 text-foreground">
          <Selo tom="verde" className="texto-codigo">
            {c.codigo}
          </Selo>
          {c.razao_social}
        </span>
      ),
    },
    { chave: "fantasia", titulo: "Nome fantasia", valor: (c) => c.nome_fantasia },
    {
      chave: "doc",
      titulo: "CNPJ / IE",
      valor: (c) =>
        c.documento || c.inscricao_estadual ? (
          <span className="flex flex-col texto-small">
            <span className="texto-codigo">{formatarDocumento(c.documento) || "—"}</span>
            {c.inscricao_estadual ? (
              <span className="text-muted-foreground">IE {c.inscricao_estadual}</span>
            ) : null}
          </span>
        ) : null,
    },
    {
      chave: "cidade",
      titulo: "Cidade / UF",
      valor: (c) => [c.cidade, c.uf || c.uf_faturamento].filter(Boolean).join(" / ") || null,
    },
    {
      chave: "negociante",
      titulo: "Empresa · Representante",
      valor: (c) => [c.empresa, c.representantes?.nome].filter(Boolean).join(" · ") || null,
    },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (c) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="sm" onClick={() => abrir(c)}>
            <Pencil aria-hidden />
            Editar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive"
            onClick={() => setArquivando(c)}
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
        linhas={linhas}
        carregando={q.isLoading}
        erro={q.error ? "Não foi possível carregar os cadastros." : null}
        chaveLinha={(c) => c.id}
        placeholderBusca="Buscar por nome, razão social, código ou CNPJ"
        filtro={(c, t) => {
          const n = semAcento(t);
          const d = digitos(t);
          return (
            semAcento(c.razao_social).includes(n) ||
            semAcento(c.codigo).includes(n) ||
            semAcento(c.nome_fantasia ?? "").includes(n) ||
            (d.length >= 2 && digitos(c.documento).includes(d))
          );
        }}
        limite={300}
        barra={
          <Button variant="destaque" onClick={() => abrir()}>
            <Plus aria-hidden />
            Novo cliente
          </Button>
        }
      />

      <DialogoFormulario
        aberto={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={editando?.id ? `Editar cliente ${editando.codigo ?? ""}` : "Novo cliente"}
        descricao={
          editando?.id ? undefined : "O código (CLI-0000) é gerado automaticamente ao salvar."
        }
        salvando={salvando}
        aoSalvar={salvar}
        largo
      >
        {editando ? (
          <div className="flex flex-col gap-6">
            <section className="flex flex-col gap-3">
              <h3 className="texto-h3">Dados comerciais</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="cli-fantasia" rotulo="Nome fantasia (marca)">
                  <Input
                    value={editando.nome_fantasia ?? ""}
                    onChange={(e) => set("nome_fantasia", e.target.value)}
                  />
                </Field>
                <Field id="cli-empresa" rotulo="Empresa que atende">
                  <SelectNativo
                    value={editando.empresa ?? ""}
                    onChange={(e) => set("empresa", (e.target.value || null) as Cliente["empresa"])}
                  >
                    <option value="">Não informada</option>
                    {EMPRESAS.map((x) => (
                      <option key={x} value={x}>
                        {x}
                      </option>
                    ))}
                  </SelectNativo>
                </Field>
                <Field
                  id="cli-rep"
                  rotulo="Representante"
                  ajuda="Cadastro em Cadastros › Representantes."
                >
                  <SeletorRepresentante
                    valorId={editando.representante_id}
                    aoMudar={(rep) => set("representante_id", rep.id)}
                  />
                </Field>
                <Field id="cli-com" rotulo="Comissão %">
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={editando.comissao_pct ?? ""}
                    onChange={(e) => set("comissao_pct", numeroOuNulo(e.target.value) ?? 0)}
                  />
                </Field>
                <Field id="cli-fat" rotulo="Faturamento">
                  <SelectNativo
                    value={editando.tipo_faturamento ?? ""}
                    onChange={(e) =>
                      set(
                        "tipo_faturamento",
                        (e.target.value || null) as Cliente["tipo_faturamento"],
                      )
                    }
                  >
                    <option value="">Não informado</option>
                    {TIPOS_FATURAMENTO.map((x) => (
                      <option key={x.valor} value={x.valor}>
                        {x.rotulo}
                      </option>
                    ))}
                  </SelectNativo>
                </Field>
                <Field id="cli-uffat" rotulo="Estado (UF de faturamento)">
                  <Input
                    maxLength={2}
                    value={editando.uf_faturamento ?? ""}
                    onChange={(e) => set("uf_faturamento", e.target.value.toUpperCase())}
                  />
                </Field>
                <Field
                  id="cli-alerta"
                  rotulo="Alerta operacional"
                  ajuda="Aparece no dossiê da conta. Ex.: cliente paga o papel direto ao fornecedor."
                  className="sm:col-span-2"
                >
                  <Textarea
                    value={editando.alerta_operacional ?? ""}
                    onChange={(e) => set("alerta_operacional", e.target.value)}
                  />
                </Field>
                <Field
                  id="cli-cond"
                  rotulo="Condição de pagamento"
                  ajuda="Ex.: 28/35/45 ou À vista."
                >
                  <Input
                    value={editando.condicao_pagamento ?? ""}
                    onChange={(e) => set("condicao_pagamento", e.target.value)}
                  />
                </Field>
              </div>
            </section>
            <section className="flex flex-col gap-3">
              <h3 className="texto-h3">Dados fiscais e de entrega</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="cli-razao" rotulo="Razão social *">
                  <Input
                    value={editando.razao_social ?? ""}
                    onChange={(e) => set("razao_social", e.target.value)}
                  />
                </Field>
                <Field id="cli-doc" rotulo="CNPJ / CPF">
                  <Input
                    value={editando.documentoTexto ?? ""}
                    onChange={(e) => set("documentoTexto", e.target.value)}
                    inputMode="numeric"
                  />
                </Field>
                <Field id="cli-ie" rotulo="Inscrição estadual">
                  <Input
                    value={editando.inscricao_estadual ?? ""}
                    onChange={(e) => set("inscricao_estadual", e.target.value)}
                  />
                </Field>
                <div className="grid grid-cols-[1fr_5rem] gap-4">
                  <Field id="cli-cidade" rotulo="Cidade">
                    <Input
                      value={editando.cidade ?? ""}
                      onChange={(e) => set("cidade", e.target.value)}
                    />
                  </Field>
                  <Field id="cli-uf" rotulo="UF">
                    <Input
                      maxLength={2}
                      value={editando.uf ?? ""}
                      onChange={(e) => set("uf", e.target.value.toUpperCase())}
                    />
                  </Field>
                </div>
                <Field id="cli-endfis" rotulo="Endereço fiscal" className="sm:col-span-2">
                  <Textarea
                    value={editando.endereco_fiscal ?? ""}
                    onChange={(e) => set("endereco_fiscal", e.target.value)}
                  />
                </Field>
                <Field id="cli-endent" rotulo="Endereço de entrega" className="sm:col-span-2">
                  <Textarea
                    value={editando.endereco_entrega ?? ""}
                    onChange={(e) => set("endereco_entrega", e.target.value)}
                  />
                </Field>
                <Field
                  id="cli-emails"
                  rotulo="E-mails de NF-e / cobrança"
                  ajuda="Separe por ; ou vírgula."
                  className="sm:col-span-2"
                >
                  <Textarea
                    value={editando.emails ?? ""}
                    onChange={(e) => set("emails", e.target.value)}
                  />
                </Field>
              </div>
            </section>
          </div>
        ) : null}
      </DialogoFormulario>

      <DialogoConfirmar
        aberto={!!arquivando}
        aoFechar={() => setArquivando(null)}
        titulo="Arquivar cadastro"
        texto={`Arquivar "${arquivando?.razao_social ?? ""}"? Ele deixará de aparecer nas listas e buscas.`}
        rotulo="Sim, arquivar"
        aoConfirmar={arquivar}
      />
    </>
  );
}
