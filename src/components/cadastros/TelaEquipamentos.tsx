import { useMemo, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { Field } from "@/components/ds/Field";
import { Interruptor } from "@/components/ds/Interruptor";
import { Selo, SeloAtivo } from "@/components/ds/Selo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import { useRecarregar, useTabela } from "@/lib/cadastros/dados";
import {
  formatLimitesEquipamento,
  formatPerda,
  UNIDADES_PERDA,
  validateEquipamento,
  type CampoNumerico,
  type Equipamento,
  type EquipamentoDraft,
  type UnidadePerda,
  type UnidadeProducao,
} from "@/lib/cadastros/equipamentos";
import { exigirBanco, mensagemErro, numeroOuNulo, textoErro } from "@/lib/gravacao";

/** Porte de S1 EquipamentosTab: busca, filtro por setor, novo/editar, limites, ativo. */
type Setor = { slug: string; nome: string; ordem: number };
const TABELA = "equipamentos";
const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");

export function TelaEquipamentos() {
  const q = useTabela<Equipamento>(TABELA, { ordem: ["setor_slug", "nome"] });
  const setores = useTabela<Setor>("setores_produtivos", { ordem: ["ordem"] });
  const recarregar = useRecarregar();
  const [setor, setSetor] = useState("");
  const [editando, setEditando] = useState<EquipamentoDraft | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [alternando, setAlternando] = useState<string | null>(null);

  const nomeSetor = useMemo(() => {
    const m = new Map((setores.data ?? []).map((s) => [s.slug, s.nome]));
    return (slug: string) => m.get(slug) ?? slug;
  }, [setores.data]);
  const linhas = useMemo(
    () => (q.data ?? []).filter((e) => !setor || e.setor_slug === setor),
    [q.data, setor],
  );

  async function alternar(e: Equipamento) {
    setAlternando(e.id);
    try {
      const { error } = await exigirBanco().from(TABELA).update({ ativo: !e.ativo }).eq("id", e.id);
      if (error) toast.error("Não foi possível alterar o status.");
      else {
        toast.success(e.ativo ? "Equipamento desativado." : "Equipamento ativado.");
        await recarregar(TABELA);
      }
    } catch (err) {
      toast.error(textoErro(err));
    } finally {
      setAlternando(null);
    }
  }

  async function salvar() {
    if (!editando) return;
    const erro = validateEquipamento(editando);
    if (erro) return void toast.error(erro);
    const payload = {
      setor_slug: editando.setor_slug!.trim(),
      nome: editando.nome!.trim(),
      fabricante: editando.fabricante?.trim() || null,
      produtividade_hora: editando.produtividade_hora ?? null,
      comp_min_mm: editando.comp_min_mm ?? null,
      comp_max_mm: editando.comp_max_mm ?? null,
      larg_min_mm: editando.larg_min_mm ?? null,
      larg_max_mm: editando.larg_max_mm ?? null,
      alt_min_mm: editando.alt_min_mm ?? null,
      alt_max_mm: editando.alt_max_mm ?? null,
      custo_hora: editando.custo_hora ?? 0,
      tempo_acerto_min: editando.tempo_acerto_min ?? 0,
      unidade_produtividade: editando.unidade_produtividade ?? "folhas",
      cores_por_passada:
        editando.setor_slug === "impressao-offset" ? (editando.cores_por_passada ?? null) : null,
      perda_producao: editando.perda_producao ?? null,
      perda_producao_unidade:
        editando.perda_producao == null ? null : (editando.perda_producao_unidade ?? "pct"),
      perda_acerto: editando.perda_acerto ?? null,
      perda_acerto_unidade:
        editando.perda_acerto == null ? null : (editando.perda_acerto_unidade ?? "pct"),
      ativo: editando.ativo ?? true,
      observacoes: editando.observacoes?.trim() || null,
    };
    setSalvando(true);
    try {
      const db = exigirBanco();
      const { error } = editando.id
        ? await db.from(TABELA).update(payload).eq("id", editando.id)
        : await db.from(TABELA).insert(payload);
      if (error)
        return void toast.error(mensagemErro(error, "Já existe um equipamento com esse nome."));
      toast.success(editando.id ? "Equipamento atualizado." : "Equipamento cadastrado.");
      setEditando(null);
      await recarregar(TABELA);
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  const setNumero = (campo: CampoNumerico, valor: string) =>
    setEditando((atual) => (atual ? { ...atual, [campo]: numeroOuNulo(valor) } : atual));

  const colunas: Coluna<Equipamento>[] = [
    {
      chave: "setor",
      titulo: "Setor",
      valor: (e) => <Selo tom="verde">{nomeSetor(e.setor_slug)}</Selo>,
    },
    {
      chave: "nome",
      titulo: "Máquina",
      valor: (e) => <span className="text-foreground">{e.nome}</span>,
    },
    { chave: "fabricante", titulo: "Fabricante", valor: (e) => e.fabricante },
    {
      chave: "prod",
      titulo: "Produtividade",
      numero: true,
      valor: (e) =>
        e.produtividade_hora == null
          ? null
          : `${e.produtividade_hora.toLocaleString("pt-BR")} ${e.unidade_produtividade === "cartuchos" ? "cartuchos" : "folhas"}/h`,
    },
    {
      chave: "limites",
      titulo: "Limites de medida",
      valor: (e) => (
        <span className="texto-small text-muted-foreground">{formatLimitesEquipamento(e)}</span>
      ),
    },
    {
      chave: "custo",
      titulo: "Custo/hora",
      numero: true,
      valor: (e) => `${moeda(Number(e.custo_hora))}/h`,
    },
    {
      chave: "acerto",
      titulo: "Acerto",
      numero: true,
      valor: (e) => `${Number(e.tempo_acerto_min).toLocaleString("pt-BR")} min`,
    },
    {
      chave: "perdas",
      titulo: "Perdas (produção / acerto)",
      valor: (e) => (
        <span className="texto-small text-muted-foreground">
          {formatPerda(e.perda_producao, e.perda_producao_unidade)} /{" "}
          {formatPerda(e.perda_acerto, e.perda_acerto_unidade)}
        </span>
      ),
    },
    {
      chave: "ativo",
      titulo: "Status",
      valor: (e) => (
        <SeloAtivo
          ativo={e.ativo}
          ocupado={alternando === e.id}
          aoAlternar={() => void alternar(e)}
        />
      ),
    },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (e) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setEditando(e)}
          aria-label={`Editar ${e.nome}`}
        >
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
        linhas={linhas}
        carregando={q.isLoading}
        erro={q.error ? "Não foi possível carregar os equipamentos." : null}
        chaveLinha={(e) => e.id}
        placeholderBusca="Buscar máquina, fabricante ou observação"
        filtro={(e, t) =>
          semAcento(
            `${e.nome} ${e.fabricante ?? ""} ${nomeSetor(e.setor_slug)} ${e.observacoes ?? ""}`,
          ).includes(semAcento(t))
        }
        unidade="equipamento(s)"
        barra={
          <>
            <SelectNativo
              value={setor}
              onChange={(e) => setSetor(e.target.value)}
              aria-label="Filtrar por setor"
              className="w-56"
            >
              <option value="">Todos os setores</option>
              {(setores.data ?? []).map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.nome}
                </option>
              ))}
            </SelectNativo>
            <Button
              variant="destaque"
              onClick={() => setEditando({ ativo: true, custo_hora: 0, tempo_acerto_min: 0 })}
            >
              <Plus aria-hidden />
              Novo equipamento
            </Button>
          </>
        }
      />

      <DialogoFormulario
        aberto={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={editando?.id ? "Editar equipamento" : "Novo equipamento"}
        rotuloSalvar="Salvar equipamento"
        salvando={salvando}
        aoSalvar={salvar}
        largo
      >
        {editando ? (
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="eq-setor" rotulo="Setor *">
                <SelectNativo
                  value={editando.setor_slug ?? ""}
                  onChange={(e) => setEditando({ ...editando, setor_slug: e.target.value })}
                >
                  <option value="">Selecione</option>
                  {(setores.data ?? []).map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.nome}
                    </option>
                  ))}
                </SelectNativo>
              </Field>
              <Field id="eq-nome" rotulo="Nome / identificação *">
                <Input
                  value={editando.nome ?? ""}
                  onChange={(e) => setEditando({ ...editando, nome: e.target.value })}
                />
              </Field>
              <Field id="eq-fab" rotulo="Fabricante">
                <Input
                  value={editando.fabricante ?? ""}
                  onChange={(e) => setEditando({ ...editando, fabricante: e.target.value })}
                />
              </Field>
              <Field id="eq-prod" rotulo="Produtividade por hora">
                <div className="flex gap-2">
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    value={editando.produtividade_hora ?? ""}
                    onChange={(e) => setNumero("produtividade_hora", e.target.value)}
                  />
                  <SelectNativo
                    aria-label="O que a produtividade conta"
                    className="w-36 shrink-0"
                    value={editando.unidade_produtividade ?? "folhas"}
                    onChange={(e) =>
                      setEditando({
                        ...editando,
                        unidade_produtividade: e.target.value as UnidadeProducao,
                      })
                    }
                  >
                    <option value="folhas">folhas</option>
                    <option value="cartuchos">cartuchos</option>
                  </SelectNativo>
                </div>
              </Field>
              <Field
                id="eq-custo"
                rotulo="Custo por hora da máquina (R$)"
                ajuda="Só a máquina, sem o operador. É o valor que o orçamento usa."
              >
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editando.custo_hora ?? ""}
                  onChange={(e) => setNumero("custo_hora", e.target.value)}
                />
              </Field>
              <Field id="eq-acerto" rotulo="Tempo de acerto (minutos)">
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={editando.tempo_acerto_min ?? ""}
                  onChange={(e) => setNumero("tempo_acerto_min", e.target.value)}
                />
              </Field>
              {editando.setor_slug === "impressao-offset" ? (
                <Field
                  id="eq-cores"
                  rotulo="Cores por passada"
                  ajuda="Quantas cores a impressora põe numa passada (KBA 4, bicolor 2)."
                >
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    value={editando.cores_por_passada ?? ""}
                    onChange={(e) => setNumero("cores_por_passada", e.target.value)}
                  />
                </Field>
              ) : null}
            </div>
            <section className="flex flex-col gap-3">
              <h3 className="texto-h3">Perdas</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <Perda
                  id="eq-perda-prod"
                  rotulo="Durante a produção"
                  valor={editando.perda_producao}
                  unidade={editando.perda_producao_unidade}
                  aoMudarValor={(v) => setNumero("perda_producao", v)}
                  aoMudarUnidade={(u) => setEditando({ ...editando, perda_producao_unidade: u })}
                />
                <Perda
                  id="eq-perda-acerto"
                  rotulo="No acerto (perda inicial)"
                  valor={editando.perda_acerto}
                  unidade={editando.perda_acerto_unidade}
                  aoMudarValor={(v) => setNumero("perda_acerto", v)}
                  aoMudarUnidade={(u) => setEditando({ ...editando, perda_acerto_unidade: u })}
                />
              </div>
            </section>
            <section className="flex flex-col gap-3">
              <h3 className="texto-h3">Limites de medida (mm)</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <Dimensao
                  rotulo="Comprimento"
                  min="comp_min_mm"
                  max="comp_max_mm"
                  rascunho={editando}
                  aoMudar={setNumero}
                />
                <Dimensao
                  rotulo="Largura"
                  min="larg_min_mm"
                  max="larg_max_mm"
                  rascunho={editando}
                  aoMudar={setNumero}
                />
                <Dimensao
                  rotulo="Altura (Caixa Rígida)"
                  min="alt_min_mm"
                  max="alt_max_mm"
                  rascunho={editando}
                  aoMudar={setNumero}
                />
              </div>
            </section>
            <Field id="eq-obs" rotulo="Observações">
              <Textarea
                rows={3}
                value={editando.observacoes ?? ""}
                onChange={(e) => setEditando({ ...editando, observacoes: e.target.value })}
              />
            </Field>
            <Interruptor
              ligado={editando.ativo ?? true}
              aoMudar={(ativo) => setEditando({ ...editando, ativo })}
              rotulo="Equipamento ativo"
            />
          </div>
        ) : null}
      </DialogoFormulario>
    </>
  );
}

function Dimensao({
  rotulo,
  min,
  max,
  rascunho,
  aoMudar,
}: {
  rotulo: string;
  min: CampoNumerico;
  max: CampoNumerico;
  rascunho: EquipamentoDraft;
  aoMudar: (campo: CampoNumerico, valor: string) => void;
}) {
  return (
    <fieldset className="rounded-md border border-border p-3">
      <legend className="px-1 texto-small text-foreground">{rotulo}</legend>
      <div className="grid grid-cols-2 gap-2">
        <Field id={`${min}`} rotulo="Mínimo">
          <Input
            aria-label={`${rotulo} mínimo`}
            type="number"
            min="0"
            step="any"
            value={rascunho[min] ?? ""}
            onChange={(e) => aoMudar(min, e.target.value)}
          />
        </Field>
        <Field id={`${max}`} rotulo="Máximo">
          <Input
            aria-label={`${rotulo} máximo`}
            type="number"
            min="0"
            step="any"
            value={rascunho[max] ?? ""}
            onChange={(e) => aoMudar(max, e.target.value)}
          />
        </Field>
      </div>
    </fieldset>
  );
}

function Perda({
  id,
  rotulo,
  valor,
  unidade,
  aoMudarValor,
  aoMudarUnidade,
}: {
  id: string;
  rotulo: string;
  valor: number | null | undefined;
  unidade: UnidadePerda | null | undefined;
  aoMudarValor: (v: string) => void;
  aoMudarUnidade: (u: UnidadePerda) => void;
}) {
  return (
    <Field id={id} rotulo={rotulo}>
      <div className="flex gap-2">
        <Input
          type="number"
          min="0"
          step="any"
          value={valor ?? ""}
          onChange={(e) => aoMudarValor(e.target.value)}
        />
        <SelectNativo
          aria-label={`Unidade da perda ${rotulo.toLowerCase()}`}
          className="w-36 shrink-0"
          value={unidade ?? "pct"}
          onChange={(e) => aoMudarUnidade(e.target.value as UnidadePerda)}
        >
          {UNIDADES_PERDA.map((u) => (
            <option key={u.id} value={u.id}>
              {u.rotulo}
            </option>
          ))}
        </SelectNativo>
      </div>
    </Field>
  );
}
