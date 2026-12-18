import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Chips } from "@/components/ds/Chips";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { Field } from "@/components/ds/Field";
import { Interruptor } from "@/components/ds/Interruptor";
import { Selo, SeloAtivo } from "@/components/ds/Selo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { APLICACAO_DICA, APLICACOES, rotuloAplicacao } from "@/lib/aplicacoes";
import { useRecarregar, useTabela } from "@/lib/cadastros/dados";
import { exigirBanco, mensagemErro, numeroOuNulo, textoErro } from "@/lib/gravacao";

/** Porte de S1 SubstratosTab: busca, novo/editar, valor na própria linha, ativo/inativo. */
export interface Substrato {
  id: string;
  nome: string;
  categoria: string | null;
  gramatura_g: number | null;
  espessura_mm: number | null;
  valor_unitario: number | null;
  unidade_cobranca: "kg" | "folha" | "m2" | "un" | null;
  prazo_entrega_dias: number | null;
  aplicacoes: string[];
  ativo: boolean;
}
type Rascunho = Partial<Substrato>;

export const SUBSTRATO_CATEGORIAS = ["Papel", "Papelão", "Plástico", "EVA"];
const UNIDADES = [
  { valor: "kg", rotulo: "Por kg" },
  { valor: "folha", rotulo: "Por folha" },
  { valor: "m2", rotulo: "Por m²" },
  { valor: "un", rotulo: "Por unidade" },
];
const TABELA = "substratos";
const moeda = (v: number) =>
  v.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });

export function TelaSubstratos() {
  const q = useTabela<Substrato>(TABELA, { ordem: ["categoria", "nome"] });
  const recarregar = useRecarregar();
  const [editando, setEditando] = useState<Rascunho | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [alternando, setAlternando] = useState<string | null>(null);

  async function atualizar(id: string, patch: Partial<Substrato>, sucesso?: string) {
    try {
      const { error } = await exigirBanco().from(TABELA).update(patch).eq("id", id);
      if (error) return void toast.error(mensagemErro(error));
      if (sucesso) toast.success(sucesso);
      await recarregar(TABELA);
    } catch (e) {
      toast.error(textoErro(e));
    }
  }

  async function salvar() {
    if (!editando) return;
    const nome = editando.nome?.trim();
    if (!nome) return void toast.error("Informe o nome do substrato.");
    const payload = {
      nome,
      categoria: editando.categoria?.trim() || null,
      gramatura_g: editando.gramatura_g ?? null,
      espessura_mm: editando.espessura_mm ?? null,
      unidade_cobranca: editando.unidade_cobranca || "kg",
      prazo_entrega_dias:
        editando.prazo_entrega_dias == null
          ? null
          : Math.max(0, Number(editando.prazo_entrega_dias) || 0),
      valor_unitario: Number(editando.valor_unitario) || 0,
      ativo: editando.ativo ?? true,
      aplicacoes: editando.aplicacoes ?? [],
    };
    setSalvando(true);
    try {
      const db = exigirBanco();
      const { error } = editando.id
        ? await db.from(TABELA).update(payload).eq("id", editando.id)
        : await db.from(TABELA).insert(payload);
      if (error)
        return void toast.error(mensagemErro(error, "Já existe um substrato com esse nome."));
      toast.success("Substrato salvo.");
      setEditando(null);
      await recarregar(TABELA);
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  const colunas: Coluna<Substrato>[] = [
    {
      chave: "nome",
      titulo: "Nome",
      valor: (s) => <span className="text-foreground">{s.nome}</span>,
      busca: (s) => s.nome,
    },
    {
      chave: "categoria",
      titulo: "Categoria",
      valor: (s) => s.categoria,
      busca: (s) => s.categoria,
    },
    {
      chave: "aplicacoes",
      titulo: "Aplicações",
      busca: (s) => s.aplicacoes.map(rotuloAplicacao).join(" "),
      valor: (s) =>
        s.aplicacoes.length ? (
          <div className="flex max-w-xs flex-wrap gap-1">
            {s.aplicacoes.map((a) => (
              <Selo key={a} tom="verde">
                {rotuloAplicacao(a)}
              </Selo>
            ))}
          </div>
        ) : null,
    },
    {
      chave: "cobranca",
      titulo: "Cobrança",
      valor: (s) =>
        s.unidade_cobranca ? UNIDADES.find((u) => u.valor === s.unidade_cobranca)?.rotulo : null,
    },
    {
      chave: "valor",
      titulo: "Valor unitário (R$)",
      numero: true,
      valor: (s) => (
        <Input
          key={`${s.id}-${s.valor_unitario}`}
          type="number"
          step="0.0001"
          min="0"
          defaultValue={s.valor_unitario ?? ""}
          aria-label={`Valor unitário de ${s.nome}`}
          title={s.valor_unitario != null ? moeda(s.valor_unitario) : undefined}
          className="ml-auto h-8 w-28 text-right num"
          onBlur={(e) => {
            const v = Number(e.target.value);
            if (!Number.isNaN(v) && v !== Number(s.valor_unitario))
              void atualizar(s.id, { valor_unitario: v }, "Valor atualizado.");
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
      ),
    },
    {
      chave: "prazo",
      titulo: "Prazo",
      numero: true,
      valor: (s) => (s.prazo_entrega_dias == null ? null : `${s.prazo_entrega_dias} dia(s)`),
    },
    {
      chave: "ativo",
      titulo: "Status",
      valor: (s) => (
        <SeloAtivo
          ativo={s.ativo}
          ocupado={alternando === s.id}
          aoAlternar={async () => {
            setAlternando(s.id);
            await atualizar(s.id, { ativo: !s.ativo });
            setAlternando(null);
          }}
        />
      ),
    },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (s) => (
        <Button variant="ghost" size="sm" onClick={() => setEditando(s)}>
          <Pencil aria-hidden />
          Editar
        </Button>
      ),
    },
  ];

  return (
    <>
      <DataTable
        colunas={colunas}
        linhas={q.data ?? []}
        carregando={q.isLoading}
        erro={q.error ? "Não foi possível carregar os substratos." : null}
        chaveLinha={(s) => s.id}
        placeholderBusca="Buscar por nome, categoria ou aplicação"
        unidade="substrato(s)"
        barra={
          <Button
            variant="destaque"
            onClick={() =>
              setEditando({
                ativo: true,
                unidade_cobranca: "kg",
                prazo_entrega_dias: null,
                aplicacoes: [],
              })
            }
          >
            <Plus aria-hidden />
            Novo substrato
          </Button>
        }
      />

      <DialogoFormulario
        aberto={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={editando?.id ? "Editar substrato" : "Novo substrato"}
        salvando={salvando}
        aoSalvar={salvar}
      >
        {editando ? (
          <div className="grid gap-4">
            <Field id="sub-nome" rotulo="Nome *">
              <Input
                value={editando.nome ?? ""}
                onChange={(e) => setEditando({ ...editando, nome: e.target.value })}
                placeholder="Ex.: Triplex 300g"
              />
            </Field>
            <Field id="sub-cat" rotulo="Categoria">
              <Input
                list="substrato-categorias"
                value={editando.categoria ?? ""}
                onChange={(e) => setEditando({ ...editando, categoria: e.target.value })}
                placeholder="Papel, Papelão, Plástico, EVA…"
              />
            </Field>
            <datalist id="substrato-categorias">
              {SUBSTRATO_CATEGORIAS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <div className="grid grid-cols-2 gap-4">
              <Field id="sub-gram" rotulo="Gramatura (g/m²)">
                <Input
                  type="number"
                  min="0"
                  value={editando.gramatura_g ?? ""}
                  onChange={(e) =>
                    setEditando({ ...editando, gramatura_g: numeroOuNulo(e.target.value) })
                  }
                />
              </Field>
              <Field id="sub-esp" rotulo="Espessura (mm)">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editando.espessura_mm ?? ""}
                  onChange={(e) =>
                    setEditando({ ...editando, espessura_mm: numeroOuNulo(e.target.value) })
                  }
                />
              </Field>
              <Field id="sub-cob" rotulo="Unidade de cobrança">
                <SelectNativo
                  value={editando.unidade_cobranca ?? "kg"}
                  onChange={(e) =>
                    setEditando({
                      ...editando,
                      unidade_cobranca: e.target.value as Substrato["unidade_cobranca"],
                    })
                  }
                >
                  {UNIDADES.map((u) => (
                    <option key={u.valor} value={u.valor}>
                      {u.rotulo}
                    </option>
                  ))}
                </SelectNativo>
              </Field>
              <Field id="sub-valor" rotulo="Valor unitário (R$)">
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
              <Field id="sub-prazo" rotulo="Prazo de entrega (dias)">
                <Input
                  type="number"
                  step="1"
                  min="0"
                  placeholder="Não informado"
                  value={editando.prazo_entrega_dias ?? ""}
                  onChange={(e) =>
                    setEditando({ ...editando, prazo_entrega_dias: numeroOuNulo(e.target.value) })
                  }
                />
              </Field>
            </div>
            <div className="flex flex-col gap-2">
              <span className="texto-rotulo">Aplicações / linhas permitidas</span>
              <Chips
                opcoes={[...APLICACOES]}
                selecionadas={editando.aplicacoes ?? []}
                aoMudar={(aplicacoes) => setEditando({ ...editando, aplicacoes })}
                dica={(v) => APLICACAO_DICA[v]}
              />
              {(editando.aplicacoes ?? []).some((a) => APLICACAO_DICA[a]) ? (
                <span className="texto-small text-muted-foreground">
                  {(editando.aplicacoes ?? [])
                    .filter((a) => APLICACAO_DICA[a])
                    .map((a) => `${rotuloAplicacao(a)}: ${APLICACAO_DICA[a]}`)
                    .join(" · ")}
                </span>
              ) : null}
            </div>
            <Interruptor
              ligado={editando.ativo ?? true}
              aoMudar={(ativo) => setEditando({ ...editando, ativo })}
              rotulo="Ativo (aparece na Ficha Técnica)"
            />
          </div>
        ) : null}
      </DialogoFormulario>
    </>
  );
}
