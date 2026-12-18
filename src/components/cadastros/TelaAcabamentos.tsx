import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Chips } from "@/components/ds/Chips";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { DialogoConfirmar, DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { Field } from "@/components/ds/Field";
import { Interruptor } from "@/components/ds/Interruptor";
import { Selo, SeloAtivo } from "@/components/ds/Selo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { APLICACOES_ACABAMENTO, rotuloAplicacao } from "@/lib/aplicacoes";
import { useRecarregar, useTabela } from "@/lib/cadastros/dados";
import { exigirBanco, mensagemErro, numeroOuNulo, textoErro } from "@/lib/gravacao";

/** Porte de S1 AcabamentosTab: busca, novo/editar, excluir, custo, prazo, aplicações, ativo. */
export interface Acabamento {
  id: string;
  codigo: string | null;
  nome: string;
  grupo: string | null;
  aplicacoes: string[];
  valor_unitario: number | null;
  unidade_cobranca: "m2" | "un" | "kg" | "folha" | null;
  prazo_entrega_dias: number | null;
  ativo: boolean;
}
type Rascunho = Partial<Acabamento>;

export const ACABAMENTO_GRUPOS = [
  "Vernizes",
  "Laminação",
  "Estampagem / Hotstamping",
  "Relevos",
  "Estruturais & Acessórios",
];
const COBRANCA: Record<string, string> = { m2: "m²", un: "un", kg: "kg", folha: "folha" };
const TABELA = "acabamentos";

export function TelaAcabamentos() {
  const q = useTabela<Acabamento>(TABELA, { ordem: ["grupo", "nome"] });
  const recarregar = useRecarregar();
  const [editando, setEditando] = useState<Rascunho | null>(null);
  const [excluindo, setExcluindo] = useState<Acabamento | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function executar(
    acao: () => PromiseLike<{ error: { code?: string; message?: string } | null }>,
    sucesso?: string,
    duplicado?: string,
  ) {
    try {
      const { error } = await acao();
      if (error) {
        toast.error(mensagemErro(error, duplicado));
        return false;
      }
      if (sucesso) toast.success(sucesso);
      await recarregar(TABELA);
      return true;
    } catch (e) {
      toast.error(textoErro(e));
      return false;
    }
  }

  async function salvar() {
    if (!editando) return;
    const nome = editando.nome?.trim();
    if (!nome) return void toast.error("Informe o nome do acabamento.");
    const payload = {
      nome,
      grupo: editando.grupo || null,
      aplicacoes: editando.aplicacoes ?? [],
      ativo: editando.ativo ?? true,
      valor_unitario: editando.valor_unitario == null ? null : Number(editando.valor_unitario),
      unidade_cobranca: editando.unidade_cobranca || null,
      prazo_entrega_dias:
        editando.prazo_entrega_dias == null
          ? null
          : Math.max(0, Number(editando.prazo_entrega_dias) || 0),
    };
    setSalvando(true);
    const ok = await executar(
      () => {
        const db = exigirBanco();
        return editando.id
          ? db.from(TABELA).update(payload).eq("id", editando.id)
          : db.from(TABELA).insert(payload);
      },
      "Acabamento salvo.",
      "Já existe um acabamento com esse nome.",
    );
    setSalvando(false);
    if (ok) setEditando(null);
  }

  const colunas: Coluna<Acabamento>[] = [
    {
      chave: "nome",
      titulo: "Nome",
      valor: (a) => <span className="text-foreground">{a.nome}</span>,
      busca: (a) => a.nome,
    },
    { chave: "grupo", titulo: "Grupo", valor: (a) => a.grupo, busca: (a) => a.grupo },
    {
      chave: "aplicacoes",
      titulo: "Aplicações permitidas",
      busca: (a) => a.aplicacoes.map(rotuloAplicacao).join(" "),
      valor: (a) =>
        a.aplicacoes.length ? (
          <div className="flex max-w-sm flex-wrap gap-1">
            {a.aplicacoes.map((x) => (
              <Selo
                key={x}
                tom={x === "caixa-rigida" ? "verde" : x === "food-box" ? "laranja" : "neutro"}
              >
                {rotuloAplicacao(x)}
              </Selo>
            ))}
          </div>
        ) : null,
    },
    {
      chave: "custo",
      titulo: "Custo",
      numero: true,
      valor: (a) =>
        a.valor_unitario == null
          ? null
          : `${a.valor_unitario.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}/${COBRANCA[a.unidade_cobranca ?? "un"] ?? "un"}`,
    },
    {
      chave: "prazo",
      titulo: "Prazo",
      numero: true,
      valor: (a) => (a.prazo_entrega_dias == null ? null : `${a.prazo_entrega_dias} dia(s)`),
    },
    {
      chave: "ativo",
      titulo: "Status",
      valor: (a) => (
        <SeloAtivo
          ativo={a.ativo}
          aoAlternar={() =>
            void executar(() =>
              exigirBanco().from(TABELA).update({ ativo: !a.ativo }).eq("id", a.id),
            )
          }
        />
      ),
    },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (a) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="sm" onClick={() => setEditando(a)}>
            <Pencil aria-hidden />
            Editar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive"
            onClick={() => setExcluindo(a)}
          >
            <Trash2 aria-hidden />
            Excluir
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <DataTable
        colunas={colunas}
        linhas={q.data ?? []}
        carregando={q.isLoading}
        erro={q.error ? "Não foi possível carregar os acabamentos." : null}
        chaveLinha={(a) => a.id}
        placeholderBusca="Buscar por nome, grupo ou aplicação"
        unidade="acabamento(s)"
        barra={
          <Button variant="destaque" onClick={() => setEditando({ ativo: true, aplicacoes: [] })}>
            <Plus aria-hidden />
            Novo acabamento
          </Button>
        }
      />

      <DialogoFormulario
        aberto={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={editando?.id ? "Editar acabamento" : "Novo acabamento"}
        salvando={salvando}
        aoSalvar={salvar}
      >
        {editando ? (
          <div className="grid gap-4">
            <Field id="acab-nome" rotulo="Nome *">
              <Input
                value={editando.nome ?? ""}
                onChange={(e) => setEditando({ ...editando, nome: e.target.value })}
                placeholder="Ex.: Verniz UV Reserva"
              />
            </Field>
            <Field id="acab-grupo" rotulo="Grupo">
              <SelectNativo
                value={editando.grupo ?? ""}
                onChange={(e) => setEditando({ ...editando, grupo: e.target.value })}
              >
                <option value="">—</option>
                {ACABAMENTO_GRUPOS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
                {editando.grupo && !ACABAMENTO_GRUPOS.includes(editando.grupo) ? (
                  <option value={editando.grupo}>{editando.grupo}</option>
                ) : null}
              </SelectNativo>
            </Field>
            <div className="grid grid-cols-3 gap-4">
              <Field id="acab-valor" rotulo="Valor unitário (R$)">
                <Input
                  type="number"
                  step="0.0001"
                  min="0"
                  value={editando.valor_unitario ?? ""}
                  onChange={(e) =>
                    setEditando({ ...editando, valor_unitario: numeroOuNulo(e.target.value) })
                  }
                />
              </Field>
              <Field id="acab-cob" rotulo="Cobrança">
                <SelectNativo
                  value={editando.unidade_cobranca ?? ""}
                  onChange={(e) =>
                    setEditando({
                      ...editando,
                      unidade_cobranca: (e.target.value || null) as Acabamento["unidade_cobranca"],
                    })
                  }
                >
                  <option value="">Não informada</option>
                  <option value="m2">Por m²</option>
                  <option value="un">Por unidade</option>
                  <option value="kg">Por kg</option>
                </SelectNativo>
              </Field>
              <Field id="acab-prazo" rotulo="Prazo (dias)">
                <Input
                  type="number"
                  step="1"
                  min="0"
                  value={editando.prazo_entrega_dias ?? ""}
                  onChange={(e) =>
                    setEditando({ ...editando, prazo_entrega_dias: numeroOuNulo(e.target.value) })
                  }
                />
              </Field>
            </div>
            <div className="flex flex-col gap-2">
              <span className="texto-rotulo">Aplicações permitidas</span>
              <Chips
                opcoes={[...APLICACOES_ACABAMENTO]}
                selecionadas={editando.aplicacoes ?? []}
                aoMudar={(aplicacoes) => setEditando({ ...editando, aplicacoes })}
              />
            </div>
            <Interruptor
              ligado={editando.ativo ?? true}
              aoMudar={(ativo) => setEditando({ ...editando, ativo })}
              rotulo="Ativo"
            />
          </div>
        ) : null}
      </DialogoFormulario>

      <DialogoConfirmar
        aberto={!!excluindo}
        aoFechar={() => setExcluindo(null)}
        titulo="Excluir acabamento"
        texto={`Excluir o acabamento "${excluindo?.nome ?? ""}"? Esta ação não pode ser desfeita.`}
        rotulo="Excluir"
        aoConfirmar={async () => {
          const alvo = excluindo;
          setExcluindo(null);
          if (alvo)
            await executar(
              () => exigirBanco().from(TABELA).delete().eq("id", alvo.id),
              "Acabamento excluído.",
            );
        }}
      />
    </>
  );
}
