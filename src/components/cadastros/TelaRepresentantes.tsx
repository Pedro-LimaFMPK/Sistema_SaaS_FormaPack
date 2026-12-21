import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { Field } from "@/components/ds/Field";
import { SeloAtivo } from "@/components/ds/Selo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Interruptor } from "@/components/ds/Interruptor";
import { useRecarregar } from "@/lib/cadastros/dados";
import { chaveNome, type Representante } from "@/lib/cadastros/representantes";
import { exigirBanco, mensagemErro, numeroOuNulo, textoErro, vazioParaNulo } from "@/lib/gravacao";
import { brl } from "@/lib/s1/orcamento-calc";
import { useRepresentantes } from "./SeletorRepresentante";

/**
 * Cadastro de representantes comerciais (D-028): listar, novo, editar,
 * ativar/desativar. Comissão padrão e meta mensal alimentam a carteira e a
 * previsão de comissão no Gerenciamento de Contas. Não se exclui: desativa.
 */
type Rascunho = Partial<Representante>;
const TABELA = "representantes";

export function TelaRepresentantes() {
  const q = useRepresentantes();
  const recarregar = useRecarregar();
  const [editando, setEditando] = useState<Rascunho | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [alternando, setAlternando] = useState<string | null>(null);
  const [soAtivos, setSoAtivos] = useState(true);

  async function salvar() {
    if (!editando) return;
    const nome = editando.nome?.trim().replace(/\s+/g, " ");
    if (!nome) return void toast.error("Informe o nome do representante.");
    const repetido = (q.data ?? []).find(
      (r) => r.id !== editando.id && chaveNome(r.nome) === chaveNome(nome),
    );
    if (repetido) return void toast.error(`Já existe o representante "${repetido.nome}".`);
    const comissao = numeroOuNulo(editando.comissao_padrao_pct) ?? 0;
    if (comissao < 0 || comissao > 100)
      return void toast.error("Informe a comissão entre 0 e 100%.");
    const meta = numeroOuNulo(editando.meta_mensal);
    if (meta !== null && meta < 0) return void toast.error("A meta mensal não pode ser negativa.");
    const payload = {
      nome,
      email: vazioParaNulo(editando.email)?.toLowerCase() ?? null,
      telefone: vazioParaNulo(editando.telefone),
      comissao_padrao_pct: comissao,
      meta_mensal: meta,
      ativo: editando.ativo ?? true,
    };
    setSalvando(true);
    try {
      const db = exigirBanco();
      const { error } = editando.id
        ? await db.from(TABELA).update(payload).eq("id", editando.id)
        : await db.from(TABELA).insert(payload);
      if (error)
        return void toast.error(mensagemErro(error, "Já existe um representante com este nome."));
      toast.success("Representante salvo.");
      setEditando(null);
      await recarregar(TABELA);
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  async function alternar(r: Representante) {
    setAlternando(r.id);
    try {
      const { error } = await exigirBanco().from(TABELA).update({ ativo: !r.ativo }).eq("id", r.id);
      if (error) return void toast.error("Não foi possível alterar a situação.");
      toast.success(r.ativo ? "Representante desativado." : "Representante ativado.");
      await recarregar(TABELA);
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setAlternando(null);
    }
  }

  const colunas: Coluna<Representante>[] = [
    {
      chave: "nome",
      titulo: "Nome",
      valor: (r) => <span className="text-foreground">{r.nome}</span>,
    },
    {
      chave: "contato",
      titulo: "Contato",
      valor: (r) =>
        r.email || r.telefone ? (
          <span className="flex flex-col texto-small">
            {r.email ? <span>{r.email}</span> : null}
            {r.telefone ? <span className="text-muted-foreground">{r.telefone}</span> : null}
          </span>
        ) : null,
    },
    {
      chave: "comissao",
      titulo: "Comissão padrão",
      valor: (r) => `${Number(r.comissao_padrao_pct ?? 0).toLocaleString("pt-BR")}%`,
    },
    {
      chave: "meta",
      titulo: "Meta mensal",
      valor: (r) => (r.meta_mensal == null ? null : brl(Number(r.meta_mensal))),
    },
    {
      chave: "ativo",
      titulo: "Situação",
      valor: (r) => (
        <SeloAtivo
          ativo={r.ativo}
          ocupado={alternando === r.id}
          aoAlternar={() => void alternar(r)}
        />
      ),
    },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (r) => (
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => setEditando({ ...r })}>
            <Pencil aria-hidden />
            Editar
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
        linhas={(q.data ?? []).filter((r) => !soAtivos || r.ativo)}
        carregando={q.isLoading}
        erro={q.error ? "Não foi possível carregar os representantes." : null}
        chaveLinha={(r) => r.id}
        placeholderBusca="Buscar por nome ou e-mail"
        filtro={(r, t) => `${chaveNome(r.nome)} ${r.email ?? ""}`.includes(chaveNome(t))}
        barra={
          <div className="flex flex-wrap items-center gap-4">
            <Interruptor ligado={soAtivos} aoMudar={setSoAtivos} rotulo="Só ativos" />
            <Button
              variant="destaque"
              onClick={() => setEditando({ ativo: true, comissao_padrao_pct: 0 })}
            >
              <Plus aria-hidden />
              Novo representante
            </Button>
          </div>
        }
      />

      <DialogoFormulario
        aberto={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={editando?.id ? `Editar ${editando.nome ?? "representante"}` : "Novo representante"}
        descricao="Representante comercial titular das contas. Formapack é a conta da casa."
        salvando={salvando}
        aoSalvar={salvar}
      >
        {editando ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="rep-nome" rotulo="Nome *" className="sm:col-span-2">
              <Input value={editando.nome ?? ""} onChange={(e) => set("nome", e.target.value)} />
            </Field>
            <Field id="rep-email" rotulo="E-mail">
              <Input
                type="email"
                value={editando.email ?? ""}
                onChange={(e) => set("email", e.target.value)}
              />
            </Field>
            <Field id="rep-tel" rotulo="Telefone / WhatsApp">
              <Input
                value={editando.telefone ?? ""}
                onChange={(e) => set("telefone", e.target.value)}
              />
            </Field>
            <Field
              id="rep-com"
              rotulo="Comissão padrão (%)"
              ajuda="Usada quando o cliente não tem comissão própria."
            >
              <Input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={editando.comissao_padrao_pct ?? ""}
                onChange={(e) => set("comissao_padrao_pct", numeroOuNulo(e.target.value) ?? 0)}
              />
            </Field>
            <Field
              id="rep-meta"
              rotulo="Meta mensal (R$)"
              ajuda="Vendas sem IPI esperadas por mês."
            >
              <Input
                type="number"
                step="0.01"
                min="0"
                value={editando.meta_mensal ?? ""}
                onChange={(e) => set("meta_mensal", numeroOuNulo(e.target.value))}
              />
            </Field>
          </div>
        ) : null}
      </DialogoFormulario>
    </>
  );
}
