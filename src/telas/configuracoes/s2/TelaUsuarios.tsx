import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, KeyRound, Mail, Pencil, Shield, X } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { DialogoConfirmar, DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { Field } from "@/components/ds/Field";
import { Selo, SeloAtivo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { ROTULO_PAPEL, type Papel } from "@/lib/acesso";
import { textoErro } from "@/lib/gravacao";
import { MODULOS } from "@/lib/modulos";
import { MODO_PREVIA } from "@/lib/previa";
import { logAudit } from "@/lib/s2/auditoria";
import {
  PAPEIS,
  modulosDoSetor,
  regrasSenha,
  senhaValida,
  traduzErroAuth,
} from "@/lib/s2/configuracoes";
import {
  alterarAtivoFn,
  atualizarUsuarioFn,
  convidarUsuarioFn,
  listarUsuariosFn,
  redefinirSenhaFn,
  type UsuarioLista,
} from "@/lib/s2/usuarios.functions";
import { supabase } from "@/lib/supabase/client";
import type { PropsTela } from "@/telas/registro";

type Setor = { id: string; nome: string; ativo: boolean };
type SetorModulo = { setor_id: string; modulo_slug: string };

type Rascunho = {
  id?: string;
  nome: string;
  email: string;
  setorId: string | null;
  personalizar: boolean;
  modulos: string[];
  papeis: Papel[];
};

const erroAuth = (e: unknown) => traduzErroAuth(textoErro(e));

/** Lista de setores e módulos padrão por setor (leitura liberada a logados). */
function useSetores() {
  return useQuery({
    queryKey: ["s2", "setores-acesso"],
    enabled: !MODO_PREVIA,
    queryFn: async () => {
      const db = supabase();
      const [s, sm] = await Promise.all([
        db.from("setores_acesso").select("id, nome, ativo").order("nome"),
        db.from("setor_modulos").select("setor_id, modulo_slug"),
      ]);
      if (s.error || sm.error) throw new Error("Não foi possível carregar os setores.");
      return { setores: (s.data ?? []) as Setor[], setorModulos: (sm.data ?? []) as SetorModulo[] };
    },
  });
}

/**
 * Porte da aba Usuários de /configuracoes do S2: convite por e-mail, edição de
 * setor, módulos e papéis, redefinição de senha e desativação. Tudo passa por
 * funções de servidor que conferem se quem pede é administrador.
 */
export default function TelaUsuarios({ modulo, secao }: PropsTela) {
  const qc = useQueryClient();
  const usuariosQ = useQuery({
    queryKey: ["s2", "usuarios"],
    enabled: !MODO_PREVIA,
    queryFn: () => listarUsuariosFn(),
  });
  const setoresQ = useSetores();
  const setores = setoresQ.data?.setores ?? [];
  const setorModulos = setoresQ.data?.setorModulos ?? [];
  const meuId = usuariosQ.data?.meuId;
  const d024 = usuariosQ.data?.d024 ?? false;

  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [senhaDe, setSenhaDe] = useState<UsuarioLista | null>(null);
  const [senha, setSenha] = useState("");
  const [ativando, setAtivando] = useState<UsuarioLista | null>(null);

  const recarregar = () => qc.invalidateQueries({ queryKey: ["s2", "usuarios"] });
  const proprio = !!rascunho?.id && rascunho.id === meuId;
  const nomeSetor = (id: string | null) => setores.find((s) => s.id === id)?.nome ?? "—";

  function abrirNovo() {
    setRascunho({
      nome: "",
      email: "",
      setorId: null,
      personalizar: false,
      modulos: [],
      papeis: ["usuario"],
    });
  }

  function abrirEdicao(u: UsuarioLista) {
    setRascunho({
      id: u.id,
      nome: u.nome ?? "",
      email: u.email ?? "",
      setorId: u.setor_id,
      personalizar: !!u.modulos_liberados,
      modulos: u.modulos_liberados ?? modulosDoSetor(u.setor_id, setorModulos),
      papeis: u.papeis.length ? u.papeis : ["usuario"],
    });
  }

  function escolherSetor(setorId: string | null) {
    if (!rascunho) return;
    setRascunho({
      ...rascunho,
      setorId,
      modulos: rascunho.personalizar ? rascunho.modulos : modulosDoSetor(setorId, setorModulos),
    });
  }

  const alternar = <T,>(lista: T[], v: T) =>
    lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v];

  async function salvar() {
    if (!rascunho) return;
    if (!rascunho.id && !rascunho.email.trim())
      return void toast.error("Informe o e-mail do usuário.");
    setSalvando(true);
    const modulos = rascunho.personalizar ? rascunho.modulos : null;
    try {
      if (rascunho.id) {
        await atualizarUsuarioFn({
          data: {
            userId: rascunho.id,
            nome: rascunho.nome,
            setorId: rascunho.setorId,
            modulos,
            papeis: rascunho.papeis,
          },
        });
        await logAudit(
          "EDITOU",
          `Usuário: ${rascunho.nome || rascunho.email}`,
          "Dados de acesso alterados.",
        );
        toast.success("Usuário atualizado.");
      } else {
        await convidarUsuarioFn({
          data: {
            nome: rascunho.nome,
            email: rascunho.email,
            setorId: rascunho.setorId,
            modulos,
            papeis: rascunho.papeis,
          },
        });
        await logAudit("CONVIDOU", `Usuário: ${rascunho.email}`, "Convite enviado por e-mail.");
        toast.success("Convite enviado por e-mail.");
      }
      setRascunho(null);
      await recarregar();
    } catch (e) {
      toast.error(erroAuth(e));
    } finally {
      setSalvando(false);
    }
  }

  async function salvarSenha() {
    if (!senhaDe) return;
    if (!senhaValida(senha, senhaDe.nome ?? "", senhaDe.email ?? ""))
      return void toast.error("A nova senha não atende às regras.");
    setSalvando(true);
    try {
      await redefinirSenhaFn({
        data: { userId: senhaDe.id, senha, nome: senhaDe.nome ?? "", email: senhaDe.email ?? "" },
      });
      await logAudit("EDITOU", `Usuário: ${senhaDe.nome ?? senhaDe.email}`, "Senha redefinida.");
      toast.success("Senha redefinida.");
      setSenhaDe(null);
      setSenha("");
    } catch (e) {
      toast.error(erroAuth(e));
    } finally {
      setSalvando(false);
    }
  }

  async function alterarAtivo() {
    const u = ativando;
    setAtivando(null);
    if (!u) return;
    try {
      await alterarAtivoFn({ data: { userId: u.id, ativo: !u.ativo } });
      await logAudit(
        u.ativo ? "DESATIVOU" : "REATIVOU",
        `Usuário: ${u.nome ?? u.email}`,
        "Acesso ao sistema.",
      );
      toast.success(u.ativo ? "Usuário desativado." : "Usuário reativado.");
      await recarregar();
    } catch (e) {
      toast.error(erroAuth(e));
    }
  }

  const colunas: Coluna<UsuarioLista>[] = [
    {
      chave: "nome",
      titulo: "Nome",
      valor: (u) => (
        <span className="flex flex-col">
          <span className="peso-medio">
            {u.nome ?? "—"}
            {u.id === meuId ? (
              <span className="texto-small text-muted-foreground"> (você)</span>
            ) : null}
          </span>
          <span className="texto-small text-muted-foreground">{u.email}</span>
        </span>
      ),
      busca: (u) => `${u.nome ?? ""} ${u.email ?? ""}`,
    },
    {
      chave: "setor",
      titulo: "Setor",
      valor: (u) => nomeSetor(u.setor_id),
      busca: (u) => nomeSetor(u.setor_id),
    },
    {
      chave: "modulos",
      titulo: "Módulos",
      valor: (u) =>
        u.modulos_liberados ? `${u.modulos_liberados.length} personalizado(s)` : "Padrão do setor",
    },
    {
      chave: "papeis",
      titulo: "Papéis",
      valor: (u) => (
        <span className="flex flex-wrap gap-1">
          {u.papeis.map((p) => (
            <Selo key={p} tom={p === "admin" ? "marinho" : "neutro"}>
              {ROTULO_PAPEL[p]}
            </Selo>
          ))}
        </span>
      ),
    },
    {
      chave: "ativo",
      titulo: "Situação",
      valor: (u) => (
        <SeloAtivo ativo={u.ativo} aoAlternar={u.id === meuId ? undefined : () => setAtivando(u)} />
      ),
    },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (u) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="ghost" onClick={() => abrirEdicao(u)}>
            <Pencil aria-hidden /> Editar
          </Button>
          <Button size="sm" variant="ghost" onClick={() => (setSenha(""), setSenhaDe(u))}>
            <KeyRound aria-hidden /> Senha
          </Button>
        </div>
      ),
    },
  ];

  const regras = senhaDe ? regrasSenha(senha, senhaDe.nome ?? "", senhaDe.email ?? "") : [];

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao={secao.descricao}
    >
      {d024 ? (
        <p className="flex items-center gap-2 rounded-md bg-muted p-3 texto-small text-muted-foreground">
          <Shield aria-hidden className="size-icone-sm shrink-0" />
          Provisório (D-024): todos os usuários recebem também o papel Administrador até a matriz de
          permissões (D-009) ser ativada. Os demais papéis escolhidos ficam gravados.
        </p>
      ) : null}

      <DataTable
        colunas={colunas}
        linhas={usuariosQ.data?.usuarios ?? []}
        carregando={usuariosQ.isLoading}
        erro={usuariosQ.error ? erroAuth(usuariosQ.error) : null}
        chaveLinha={(u) => u.id}
        placeholderBusca="Buscar por nome, e-mail ou setor"
        vazio="Nenhum usuário encontrado."
        unidade="usuário(s)"
        barra={
          <Button variant="destaque" onClick={abrirNovo}>
            <Mail aria-hidden /> Convidar usuário
          </Button>
        }
      />

      <DialogoFormulario
        aberto={!!rascunho}
        aoFechar={() => setRascunho(null)}
        titulo={rascunho?.id ? "Editar usuário" : "Convidar usuário"}
        descricao={
          rascunho?.id
            ? "Setor, módulos e papéis definem o que a pessoa acessa."
            : "A pessoa recebe um e-mail para criar a senha e entrar no sistema."
        }
        rotuloSalvar={rascunho?.id ? "Salvar usuário" : "Enviar convite"}
        salvando={salvando}
        aoSalvar={salvar}
        largo
      >
        {rascunho ? (
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="usu-nome" rotulo="Nome">
                <Input
                  value={rascunho.nome}
                  onChange={(e) => setRascunho({ ...rascunho, nome: e.target.value })}
                />
              </Field>
              <Field id="usu-email" rotulo="E-mail *">
                <Input
                  type="email"
                  value={rascunho.email}
                  disabled={!!rascunho.id}
                  onChange={(e) => setRascunho({ ...rascunho, email: e.target.value })}
                />
              </Field>
              <Field
                id="usu-setor"
                rotulo="Setor"
                ajuda={proprio ? "Você não pode alterar o próprio setor." : undefined}
                className="sm:col-span-2"
              >
                <SelectNativo
                  value={rascunho.setorId ?? ""}
                  disabled={proprio}
                  onChange={(e) => escolherSetor(e.target.value || null)}
                >
                  <option value="">Sem setor</option>
                  {setores
                    .filter((s) => s.ativo || s.id === rascunho.setorId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome}
                      </option>
                    ))}
                </SelectNativo>
              </Field>
            </div>

            <fieldset className="flex flex-col gap-2" disabled={proprio}>
              <legend className="texto-rotulo text-muted-foreground">Módulos</legend>
              <label className="flex items-center gap-2 texto-body">
                <input
                  type="checkbox"
                  checked={rascunho.personalizar}
                  onChange={(e) =>
                    setRascunho({
                      ...rascunho,
                      personalizar: e.target.checked,
                      modulos: e.target.checked
                        ? rascunho.modulos
                        : modulosDoSetor(rascunho.setorId, setorModulos),
                    })
                  }
                />
                Personalizar módulos (substitui os do setor)
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                {MODULOS.map((m) => (
                  <label key={m.slug} className="flex items-center gap-2 texto-body">
                    <input
                      type="checkbox"
                      disabled={!rascunho.personalizar}
                      checked={rascunho.modulos.includes(m.slug)}
                      onChange={() =>
                        setRascunho({ ...rascunho, modulos: alternar(rascunho.modulos, m.slug) })
                      }
                    />
                    {m.nome}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-2" disabled={proprio}>
              <legend className="texto-rotulo text-muted-foreground">Papéis</legend>
              <div className="flex flex-wrap gap-4">
                {PAPEIS.map((p) => (
                  <label key={p} className="flex items-center gap-2 texto-body">
                    <input
                      type="checkbox"
                      checked={rascunho.papeis.includes(p) || (d024 && p === "admin")}
                      disabled={d024 && p === "admin"}
                      onChange={() =>
                        setRascunho({ ...rascunho, papeis: alternar(rascunho.papeis, p) })
                      }
                    />
                    {ROTULO_PAPEL[p]}
                  </label>
                ))}
              </div>
              {proprio ? (
                <p className="texto-small text-muted-foreground">
                  Você não pode alterar os próprios módulos e papéis. Peça a outro administrador.
                </p>
              ) : null}
            </fieldset>
          </div>
        ) : null}
      </DialogoFormulario>

      <DialogoFormulario
        aberto={!!senhaDe}
        aoFechar={() => setSenhaDe(null)}
        titulo="Redefinir senha"
        descricao={senhaDe ? `Nova senha para ${senhaDe.nome ?? senhaDe.email}.` : undefined}
        rotuloSalvar="Redefinir senha"
        salvando={salvando}
        aoSalvar={salvarSenha}
      >
        <div className="flex flex-col gap-3">
          <Field id="usu-senha" rotulo="Nova senha">
            <Input
              type="password"
              autoComplete="new-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
            />
          </Field>
          <ul className="flex flex-col gap-1">
            {regras.map((r) => (
              <li
                key={r.rotulo}
                className={
                  r.ok
                    ? "flex items-center gap-2 texto-small text-foreground"
                    : "flex items-center gap-2 texto-small text-muted-foreground"
                }
              >
                {r.ok ? (
                  <Check aria-hidden className="size-icone-sm text-primary" />
                ) : (
                  <X aria-hidden className="size-icone-sm" />
                )}
                {r.rotulo}
                <span className="sr-only">{r.ok ? "(atendida)" : "(pendente)"}</span>
              </li>
            ))}
          </ul>
        </div>
      </DialogoFormulario>

      <DialogoConfirmar
        aberto={!!ativando}
        aoFechar={() => setAtivando(null)}
        titulo={ativando?.ativo ? "Desativar usuário?" : "Reativar usuário?"}
        texto={
          ativando
            ? ativando.ativo
              ? `${ativando.nome ?? ativando.email} perde o acesso ao sistema até ser reativado.`
              : `${ativando.nome ?? ativando.email} volta a acessar o sistema.`
            : ""
        }
        rotulo={ativando?.ativo ? "Desativar" : "Reativar"}
        aoConfirmar={alterarAtivo}
      />
    </Pagina>
  );
}
