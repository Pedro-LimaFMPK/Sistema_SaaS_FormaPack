import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { DialogoConfirmar, DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { Field } from "@/components/ds/Field";
import { Interruptor } from "@/components/ds/Interruptor";
import { Selo, SeloAtivo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { ROTULO_PAPEL, type Papel } from "@/lib/acesso";
import { exigirBanco, mensagemErro, textoErro } from "@/lib/gravacao";
import { MODULOS } from "@/lib/modulos";
import { MODO_PREVIA } from "@/lib/previa";
import { logAudit } from "@/lib/s2/auditoria";
import { PAPEIS, slugify } from "@/lib/s2/configuracoes";
import type { PropsTela } from "@/telas/registro";

type Setor = {
  id: string;
  nome: string;
  slug: string;
  papel_base: Papel;
  ativo: boolean;
  modulos: string[];
};
type Rascunho = Omit<Setor, "id"> & { id?: string };

const nomeModulo = (slug: string) => MODULOS.find((m) => m.slug === slug)?.nome ?? slug;

/** Porte da aba Setores de /configuracoes do S2 (setores com módulos padrão). */
export default function TelaSetores({ modulo, secao }: PropsTela) {
  const qc = useQueryClient();
  const setoresQ = useQuery({
    queryKey: ["s2", "setores-config"],
    enabled: !MODO_PREVIA,
    queryFn: async () => {
      const db = exigirBanco();
      const [s, sm] = await Promise.all([
        db.from("setores_acesso").select("id, nome, slug, papel_base, ativo").order("nome"),
        db.from("setor_modulos").select("setor_id, modulo_slug"),
      ]);
      if (s.error || sm.error) throw new Error("Não foi possível carregar os setores.");
      return (s.data ?? []).map((x) => ({
        ...x,
        modulos: (sm.data ?? [])
          .filter((m) => m.setor_id === x.id)
          .map((m) => m.modulo_slug as string),
      })) as Setor[];
    },
  });
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [excluindo, setExcluindo] = useState<Setor | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [slugManual, setSlugManual] = useState(false);

  const recarregar = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["s2", "setores-config"] }),
      qc.invalidateQueries({ queryKey: ["s2", "setores-acesso"] }),
    ]);

  async function salvar() {
    if (!rascunho) return;
    const nome = rascunho.nome.trim();
    const slug = rascunho.slug.trim() || slugify(nome);
    if (!nome) return void toast.error("Informe o nome do setor.");
    if (!/^[a-z0-9-]+$/.test(slug))
      return void toast.error("O identificador usa só letras minúsculas, números e hífen.");
    setSalvando(true);
    try {
      const db = exigirBanco();
      const dados = { nome, slug, papel_base: rascunho.papel_base, ativo: rascunho.ativo };
      let id = rascunho.id;
      if (id) {
        const { error } = await db.from("setores_acesso").update(dados).eq("id", id);
        if (error)
          return void toast.error(mensagemErro(error, "Já existe um setor com este nome."));
      } else {
        const { data, error } = await db.from("setores_acesso").insert(dados).select("id").single();
        if (error)
          return void toast.error(mensagemErro(error, "Já existe um setor com este nome."));
        id = data.id as string;
      }
      const { error: delErr } = await db.from("setor_modulos").delete().eq("setor_id", id);
      if (delErr) return void toast.error(mensagemErro(delErr));
      if (rascunho.modulos.length) {
        const { error: insErr } = await db
          .from("setor_modulos")
          .insert(rascunho.modulos.map((m) => ({ setor_id: id, modulo_slug: m })));
        if (insErr) return void toast.error(mensagemErro(insErr));
      }
      await logAudit(
        rascunho.id ? "EDITOU" : "CRIOU",
        `Setor: ${nome}`,
        `Módulos: ${rascunho.modulos.map(nomeModulo).join(", ") || "nenhum"}`,
      );
      toast.success(rascunho.id ? "Setor atualizado." : "Setor criado.");
      setRascunho(null);
      await recarregar();
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  async function alternarAtivo(s: Setor) {
    try {
      const { error } = await exigirBanco()
        .from("setores_acesso")
        .update({ ativo: !s.ativo })
        .eq("id", s.id);
      if (error) return void toast.error(mensagemErro(error));
      await logAudit(s.ativo ? "DESATIVOU" : "REATIVOU", `Setor: ${s.nome}`, "Situação do setor.");
      await recarregar();
    } catch (e) {
      toast.error(textoErro(e));
    }
  }

  async function excluir() {
    const s = excluindo;
    setExcluindo(null);
    if (!s) return;
    try {
      const { error } = await exigirBanco().from("setores_acesso").delete().eq("id", s.id);
      if (error) return void toast.error(mensagemErro(error));
      await logAudit("EXCLUIU", `Setor: ${s.nome}`, "Usuários do setor ficaram sem setor.");
      toast.success("Setor excluído.");
      await recarregar();
    } catch (e) {
      toast.error(textoErro(e));
    }
  }

  const colunas: Coluna<Setor>[] = [
    {
      chave: "nome",
      titulo: "Setor",
      valor: (s) => (
        <span className="flex flex-col">
          <span className="peso-medio">{s.nome}</span>
          <span className="texto-codigo texto-small text-muted-foreground">{s.slug}</span>
        </span>
      ),
      busca: (s) => `${s.nome} ${s.slug}`,
    },
    { chave: "papel", titulo: "Papel base", valor: (s) => ROTULO_PAPEL[s.papel_base] },
    {
      chave: "modulos",
      titulo: "Módulos padrão",
      valor: (s) =>
        s.modulos.length ? (
          <span className="flex flex-wrap gap-1">
            {s.modulos.map((m) => (
              <Selo key={m} tom="neutro">
                {nomeModulo(m)}
              </Selo>
            ))}
          </span>
        ) : (
          <span className="text-muted-foreground">Nenhum</span>
        ),
    },
    {
      chave: "ativo",
      titulo: "Situação",
      valor: (s) => <SeloAtivo ativo={s.ativo} aoAlternar={() => alternarAtivo(s)} />,
    },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (s) => (
        <div className="flex justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => (setSlugManual(true), setRascunho({ ...s }))}
          >
            <Pencil aria-hidden /> Editar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive"
            onClick={() => setExcluindo(s)}
          >
            <Trash2 aria-hidden /> Excluir
          </Button>
        </div>
      ),
    },
  ];

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao={secao.descricao}
    >
      <DataTable
        colunas={colunas}
        linhas={setoresQ.data ?? []}
        carregando={setoresQ.isLoading}
        erro={setoresQ.error ? "Não foi possível carregar os setores." : null}
        chaveLinha={(s) => s.id}
        placeholderBusca="Buscar setor"
        vazio="Nenhum setor cadastrado."
        unidade="setor(es)"
        barra={
          <Button
            variant="destaque"
            onClick={() => {
              setSlugManual(false);
              setRascunho({ nome: "", slug: "", papel_base: "usuario", ativo: true, modulos: [] });
            }}
          >
            <Plus aria-hidden /> Novo setor
          </Button>
        }
      />

      <DialogoFormulario
        aberto={!!rascunho}
        aoFechar={() => setRascunho(null)}
        titulo={rascunho?.id ? "Editar setor" : "Novo setor"}
        descricao="Os módulos marcados são liberados a quem estiver no setor, salvo módulos personalizados no usuário."
        rotuloSalvar="Salvar setor"
        salvando={salvando}
        aoSalvar={salvar}
        largo
      >
        {rascunho ? (
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="set-nome" rotulo="Nome *">
                <Input
                  value={rascunho.nome}
                  onChange={(e) =>
                    setRascunho({
                      ...rascunho,
                      nome: e.target.value,
                      slug: slugManual ? rascunho.slug : slugify(e.target.value),
                    })
                  }
                />
              </Field>
              <Field
                id="set-slug"
                rotulo="Identificador"
                ajuda="Letras minúsculas, números e hífen."
              >
                <Input
                  value={rascunho.slug}
                  onChange={(e) => (
                    setSlugManual(true),
                    setRascunho({ ...rascunho, slug: e.target.value })
                  )}
                />
              </Field>
              <Field id="set-papel" rotulo="Papel base">
                <SelectNativo
                  value={rascunho.papel_base}
                  onChange={(e) =>
                    setRascunho({ ...rascunho, papel_base: e.target.value as Papel })
                  }
                >
                  {PAPEIS.map((p) => (
                    <option key={p} value={p}>
                      {ROTULO_PAPEL[p]}
                    </option>
                  ))}
                </SelectNativo>
              </Field>
              <div className="flex items-end">
                <Interruptor
                  ligado={rascunho.ativo}
                  aoMudar={(v) => setRascunho({ ...rascunho, ativo: v })}
                  rotulo={rascunho.ativo ? "Ativo" : "Inativo"}
                />
              </div>
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="texto-rotulo text-muted-foreground">Módulos padrão</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {MODULOS.map((m) => (
                  <label key={m.slug} className="flex items-center gap-2 texto-body">
                    <input
                      type="checkbox"
                      checked={rascunho.modulos.includes(m.slug)}
                      onChange={() =>
                        setRascunho({
                          ...rascunho,
                          modulos: rascunho.modulos.includes(m.slug)
                            ? rascunho.modulos.filter((x) => x !== m.slug)
                            : [...rascunho.modulos, m.slug],
                        })
                      }
                    />
                    {m.nome}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        ) : null}
      </DialogoFormulario>

      <DialogoConfirmar
        aberto={!!excluindo}
        aoFechar={() => setExcluindo(null)}
        titulo="Excluir setor?"
        texto={excluindo ? `${excluindo.nome}: os usuários deste setor ficam sem setor.` : ""}
        rotulo="Excluir"
        aoConfirmar={excluir}
      />
    </Pagina>
  );
}
