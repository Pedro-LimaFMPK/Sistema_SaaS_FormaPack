import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, Pencil, Phone, Plus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DialogoConfirmar, DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { Field } from "@/components/ds/Field";
import { Selo } from "@/components/ds/Selo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import { MODO_PREVIA } from "@/lib/previa";
import { exigirBanco } from "@/lib/gravacao";
import type { ClienteConta } from "./contas";
import { Bloco, SemDados } from "./ui";

/**
 * Matriz de Contatos por Função da marca (porte de BrandContacts do MVP Hub
 * Comercial do S1). Comercial/Compras recebe propostas; Marketing/Agência recebe
 * o link do Portal de Aprovação de Arte; Financeiro recebe boletos e cobrança.
 * Base para os disparos automáticos de e-mail (D-026: ainda não ligados).
 */
export const FUNCOES = [
  {
    id: "comercial_compras",
    rotulo: "Comercial / Compras",
    ajuda: "Recebe propostas e fecha pedidos.",
  },
  {
    id: "marketing_agencia",
    rotulo: "Marketing / Agência",
    ajuda: "Recebe o link do Portal de Aprovação de Arte da F8.",
  },
  { id: "financeiro", rotulo: "Financeiro", ajuda: "Recebe boletos e cobrança." },
] as const;
type Funcao = (typeof FUNCOES)[number]["id"];

interface Contato {
  id: string;
  marca: string;
  cliente_id: string | null;
  nome: string;
  funcao: Funcao;
  email: string | null;
  telefone: string | null;
  principal: boolean;
  observacoes: string | null;
}
type Rascunho = Omit<Contato, "id" | "marca"> & { id?: string };

const vazio = (): Rascunho => ({
  cliente_id: null,
  nome: "",
  funcao: "comercial_compras",
  email: "",
  telefone: "",
  principal: false,
  observacoes: "",
});

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ContatosMarca({ marca, clientes }: { marca: string; clientes: ClienteConta[] }) {
  const qc = useQueryClient();
  const queryKey = ["contas", "contatos", marca];
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [excluindo, setExcluindo] = useState<Contato | null>(null);

  const q = useQuery({
    queryKey,
    enabled: !MODO_PREVIA,
    queryFn: async () => {
      const { data, error } = await exigirBanco()
        .from("cliente_contatos")
        .select("id, marca, cliente_id, nome, funcao, email, telefone, principal, observacoes")
        .eq("marca", marca)
        .order("principal", { ascending: false })
        .order("nome");
      if (error) throw new Error("Não foi possível carregar os contatos.");
      return (data ?? []) as Contato[];
    },
  });

  const salvar = useMutation({
    mutationFn: async (d: Rascunho) => {
      const payload = {
        marca,
        cliente_id: d.cliente_id || null,
        nome: d.nome.trim(),
        funcao: d.funcao,
        email: d.email?.trim().toLowerCase() || null,
        telefone: d.telefone?.trim() || null,
        principal: d.principal,
        observacoes: d.observacoes?.trim() || null,
      };
      const db = exigirBanco();
      const res = d.id
        ? await db.from("cliente_contatos").update(payload).eq("id", d.id)
        : await db.from("cliente_contatos").insert(payload);
      if (res.error) throw new Error("Não foi possível salvar o contato.");
    },
    onSuccess: () => {
      toast.success("Contato salvo.");
      setRascunho(null);
      void qc.invalidateQueries({ queryKey });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha ao salvar."),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await exigirBanco().from("cliente_contatos").delete().eq("id", id);
      if (error) throw new Error("Não foi possível excluir o contato.");
    },
    onSuccess: () => {
      toast.success("Contato excluído.");
      void qc.invalidateQueries({ queryKey });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha ao excluir."),
    onSettled: () => setExcluindo(null),
  });

  function enviar() {
    if (!rascunho) return;
    if (!rascunho.nome.trim()) return void toast.error("Informe o nome do contato.");
    if (rascunho.email?.trim() && !EMAIL.test(rascunho.email.trim()))
      return void toast.error("Informe um e-mail válido, ex.: nome@empresa.com.br.");
    salvar.mutate(rascunho);
  }

  const contatos = q.data ?? [];
  const set = <K extends keyof Rascunho>(k: K, v: Rascunho[K]) =>
    setRascunho((r) => (r ? { ...r, [k]: v } : r));

  return (
    <Bloco
      titulo="Matriz de contatos por função"
      descricao="Quem recebe propostas, o link de aprovação de arte e a cobrança desta marca."
      acoes={
        <Button size="sm" onClick={() => setRascunho(vazio())} disabled={MODO_PREVIA}>
          <Plus aria-hidden />
          Adicionar contato
        </Button>
      }
    >
      {MODO_PREVIA ? (
        <SemDados>Contatos ficam no banco: indisponíveis no modo prévia.</SemDados>
      ) : q.isLoading ? (
        <p className="texto-small text-muted-foreground">Carregando contatos…</p>
      ) : q.isError ? (
        <SemDados>Não foi possível carregar os contatos.</SemDados>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {FUNCOES.map((f) => {
            const itens = contatos.filter((c) => c.funcao === f.id);
            return (
              <div key={f.id} className="flex min-w-0 flex-col gap-2">
                <div className="flex flex-col">
                  <span className="texto-rotulo text-foreground">{f.rotulo}</span>
                  <span className="texto-small text-muted-foreground">{f.ajuda}</span>
                </div>
                {itens.length === 0 ? (
                  <p className="rounded-md border border-dashed border-border px-3 py-2 texto-small text-muted-foreground">
                    Nenhum contato com esta função.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {itens.map((c) => (
                      <li
                        key={c.id}
                        className="flex items-start justify-between gap-2 rounded-md border border-border p-3"
                      >
                        <div className="flex min-w-0 flex-col gap-0.5 texto-small">
                          <span className="flex flex-wrap items-center gap-1.5 peso-titulo text-foreground">
                            <span className="truncate">{c.nome}</span>
                            {c.principal ? (
                              <Selo tom="verde">
                                <Star aria-hidden className="mr-1 size-3" />
                                Principal
                              </Selo>
                            ) : null}
                          </span>
                          {c.email ? (
                            <a
                              href={`mailto:${c.email}`}
                              className="flex items-center gap-1.5 text-muted-foreground hover:text-primary"
                            >
                              <Mail aria-hidden className="size-3 shrink-0" />
                              <span className="truncate">{c.email}</span>
                            </a>
                          ) : null}
                          {c.telefone ? (
                            <span className="flex items-center gap-1.5 text-muted-foreground">
                              <Phone aria-hidden className="size-3 shrink-0" />
                              {c.telefone}
                            </span>
                          ) : null}
                          {c.cliente_id ? (
                            <span className="text-muted-foreground">
                              {clientes.find((x) => x.clienteId === c.cliente_id)?.name ?? ""}
                            </span>
                          ) : null}
                          {c.observacoes ? (
                            <span className="text-foreground">{c.observacoes}</span>
                          ) : null}
                        </div>
                        <div className="flex shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Editar ${c.nome}`}
                            onClick={() =>
                              setRascunho({
                                id: c.id,
                                cliente_id: c.cliente_id,
                                nome: c.nome,
                                funcao: c.funcao,
                                email: c.email ?? "",
                                telefone: c.telefone ?? "",
                                principal: c.principal,
                                observacoes: c.observacoes ?? "",
                              })
                            }
                          >
                            <Pencil aria-hidden />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive"
                            aria-label={`Excluir ${c.nome}`}
                            onClick={() => setExcluindo(c)}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      <DialogoFormulario
        aberto={!!rascunho}
        aoFechar={() => setRascunho(null)}
        titulo={rascunho?.id ? "Editar contato" : "Novo contato"}
        salvando={salvar.isPending}
        aoSalvar={enviar}
      >
        {rascunho ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="ct-nome" rotulo="Nome *" className="sm:col-span-2">
              <Input
                maxLength={120}
                value={rascunho.nome}
                onChange={(e) => set("nome", e.target.value)}
              />
            </Field>
            <Field
              id="ct-funcao"
              rotulo="Função"
              ajuda={FUNCOES.find((f) => f.id === rascunho.funcao)?.ajuda}
            >
              <SelectNativo
                value={rascunho.funcao}
                onChange={(e) => set("funcao", e.target.value as Funcao)}
              >
                {FUNCOES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.rotulo}
                  </option>
                ))}
              </SelectNativo>
            </Field>
            <Field id="ct-cliente" rotulo="Razão social (opcional)">
              <SelectNativo
                value={rascunho.cliente_id ?? ""}
                onChange={(e) => set("cliente_id", e.target.value || null)}
              >
                <option value="">Toda a marca</option>
                {clientes.map((c) => (
                  <option key={c.clienteId} value={c.clienteId}>
                    {c.name}
                  </option>
                ))}
              </SelectNativo>
            </Field>
            <Field id="ct-email" rotulo="E-mail">
              <Input
                type="email"
                maxLength={200}
                value={rascunho.email ?? ""}
                onChange={(e) => set("email", e.target.value)}
              />
            </Field>
            <Field id="ct-tel" rotulo="Telefone / WhatsApp">
              <Input
                maxLength={40}
                value={rascunho.telefone ?? ""}
                onChange={(e) => set("telefone", e.target.value)}
              />
            </Field>
            <Field id="ct-obs" rotulo="Observações" className="sm:col-span-2">
              <Textarea
                maxLength={500}
                value={rascunho.observacoes ?? ""}
                onChange={(e) => set("observacoes", e.target.value)}
              />
            </Field>
            <label className="flex items-center gap-2 texto-body sm:col-span-2">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={rascunho.principal}
                onChange={(e) => set("principal", e.target.checked)}
              />
              Contato principal desta função
            </label>
          </div>
        ) : null}
      </DialogoFormulario>

      <DialogoConfirmar
        aberto={!!excluindo}
        aoFechar={() => setExcluindo(null)}
        titulo="Excluir contato"
        texto={`${excluindo?.nome ?? ""} será removido da matriz de contatos desta marca.`}
        rotulo="Sim, excluir"
        aoConfirmar={() => excluindo && excluir.mutate(excluindo.id)}
      />
    </Bloco>
  );
}
