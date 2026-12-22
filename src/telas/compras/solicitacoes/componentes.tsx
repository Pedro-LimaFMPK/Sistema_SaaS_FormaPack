import { useEffect, useState, type ReactNode } from "react";
import { Field } from "@/components/ds/Field";
import { Interruptor } from "@/components/ds/Interruptor";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import { caminhoGrupo, useGruposInsumo, useInsumos } from "@/lib/cadastros/insumos";
import {
  PRIORIDADES,
  ROTULO_STATUS,
  UNIDADES,
  dataSimples,
  rotuloPrioridade,
  textoQuantidade,
  lerQuantidade,
  type ErrosRascunho,
  type Prioridade,
  type Rascunho,
  type StatusSolicitacao,
  type TipoSolicitacao,
} from "@/lib/compras/solicitacoes";
import { cn } from "@/lib/utils";

// ---------- Status e prioridade (sempre com a palavra) ----------
const COR_STATUS: Record<StatusSolicitacao, string> = {
  aguardando_aprovacao: "bg-status-aguardando-bg text-status-aguardando-fg",
  em_andamento: "bg-status-producao-bg text-status-producao-fg",
  aguardando_pagamento: "bg-status-setup-bg text-status-setup-fg",
  aguardando_chegada: "bg-status-setup-bg text-status-setup-fg",
  finalizado: "bg-status-concluida-bg text-status-concluida-fg",
  cancelado: "bg-status-parada-bg text-status-parada-fg",
};

export function SeloStatus({ status, grande }: { status: StatusSolicitacao; grande?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm texto-rotulo",
        grande ? "h-9 px-3" : "h-6 px-2",
        COR_STATUS[status],
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-2 shrink-0 rounded-full",
          status === "aguardando_aprovacao" ? "border-2 border-current" : "bg-current",
        )}
      />
      {ROTULO_STATUS[status]}
    </span>
  );
}

const COR_PRIORIDADE: Record<Prioridade, string> = {
  baixa: "bg-muted text-muted-foreground",
  media: "bg-secondary text-secondary-foreground",
  alta: "bg-accent text-accent-foreground",
  urgente: "bg-destructive text-destructive-foreground",
};

export function SeloPrioridade({ prioridade }: { prioridade: Prioridade }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 texto-small whitespace-nowrap",
        COR_PRIORIDADE[prioridade],
      )}
    >
      {rotuloPrioridade(prioridade)}
    </span>
  );
}

// ---------- Campos do formulário ----------
export function CamposSolicitacao({
  tipo,
  valor,
  erros,
  aoMudar,
}: {
  tipo: TipoSolicitacao;
  valor: Rascunho;
  erros: ErrosRascunho;
  aoMudar: (r: Rascunho) => void;
}) {
  const set = <K extends keyof Rascunho>(k: K, v: Rascunho[K]) => aoMudar({ ...valor, [k]: v });

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {tipo === "producao" ? (
        <SeletorInsumo
          valor={valor.insumo_id}
          erro={erros.insumo_id}
          aoMudar={(id) => set("insumo_id", id)}
        />
      ) : (
        <Field
          id="sol-desc"
          rotulo="O que precisa comprar *"
          ajuda="Ex.: lâmpada LED 20 W, correia da guilhotina, conserto do ar-condicionado."
          erro={erros.descricao}
          className="sm:col-span-2"
        >
          <Input value={valor.descricao} onChange={(e) => set("descricao", e.target.value)} />
        </Field>
      )}

      <Field id="sol-qtd" rotulo="Quantidade *" erro={erros.quantidade}>
        <Input
          inputMode="decimal"
          value={valor.quantidade}
          onChange={(e) => set("quantidade", e.target.value)}
        />
      </Field>
      <Field id="sol-un" rotulo="Unidade *" erro={erros.unidade}>
        <SelectNativo value={valor.unidade} onChange={(e) => set("unidade", e.target.value)}>
          <option value="">Escolha</option>
          {UNIDADES.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </SelectNativo>
      </Field>
      <Field
        id="sol-medida"
        rotulo="Medida"
        ajuda="Ex.: 650 mm, 66 × 96 cm, 20 W."
        className="sm:col-span-2"
      >
        <Input value={valor.medida} onChange={(e) => set("medida", e.target.value)} />
      </Field>

      <div className="flex flex-col gap-2">
        <span className="texto-rotulo text-muted-foreground">Tem ordem de serviço?</span>
        <Interruptor
          ligado={valor.tem_os}
          aoMudar={(v) => aoMudar({ ...valor, tem_os: v, numero_os: v ? valor.numero_os : "" })}
          rotulo={valor.tem_os ? "Sim" : "Não"}
        />
      </div>
      {valor.tem_os ? (
        <Field id="sol-os" rotulo="Número da O.S. *" erro={erros.numero_os}>
          <Input value={valor.numero_os} onChange={(e) => set("numero_os", e.target.value)} />
        </Field>
      ) : (
        <span />
      )}

      <Field id="sol-prio" rotulo="Prioridade *" erro={erros.prioridade}>
        <SelectNativo
          value={valor.prioridade}
          onChange={(e) => set("prioridade", e.target.value as Prioridade | "")}
        >
          <option value="">Escolha</option>
          {PRIORIDADES.map((p) => (
            <option key={p.valor} value={p.valor}>
              {p.rotulo}
            </option>
          ))}
        </SelectNativo>
      </Field>
      <Field id="sol-data" rotulo="Data ideal" ajuda="Quando precisa estar na fábrica.">
        <Input
          type="date"
          value={valor.data_ideal}
          onChange={(e) => set("data_ideal", e.target.value)}
        />
      </Field>

      <Field id="sol-obs" rotulo="Observação" className="sm:col-span-2">
        <Textarea
          rows={4}
          value={valor.observacao}
          onChange={(e) => set("observacao", e.target.value)}
        />
      </Field>
    </div>
  );
}

/** Grupo e insumo: o grupo filtra a lista de insumos. */
function SeletorInsumo({
  valor,
  erro,
  aoMudar,
}: {
  valor: string;
  erro?: string;
  aoMudar: (id: string) => void;
}) {
  const grupos = useGruposInsumo();
  const insumos = useInsumos();
  const lista = grupos.data ?? [];
  const todos = insumos.data ?? [];
  const atual = todos.find((i) => i.id === valor);
  const [grupoEscolhido, setGrupo] = useGrupoInicial(atual?.grupo_id ?? "");

  const comInsumo = new Set(todos.map((i) => i.grupo_id).filter(Boolean));
  const opcoesGrupo = lista
    .filter((g) => comInsumo.has(g.id))
    .map((g) => ({ id: g.id, rotulo: caminhoGrupo(lista, g.id) ?? g.nome }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR"));
  const doGrupo = todos.filter((i) => i.grupo_id === grupoEscolhido);

  return (
    <>
      <Field id="sol-grupo" rotulo="Grupo *">
        <SelectNativo
          value={grupoEscolhido}
          onChange={(e) => {
            setGrupo(e.target.value);
            aoMudar("");
          }}
        >
          <option value="">{grupos.isLoading ? "Carregando…" : "Escolha o grupo"}</option>
          {opcoesGrupo.map((g) => (
            <option key={g.id} value={g.id}>
              {g.rotulo}
            </option>
          ))}
        </SelectNativo>
      </Field>
      <Field id="sol-insumo" rotulo="Insumo *" erro={erro}>
        <SelectNativo
          value={valor}
          disabled={!grupoEscolhido}
          onChange={(e) => aoMudar(e.target.value)}
        >
          <option value="">{grupoEscolhido ? "Escolha o insumo" : "Escolha o grupo antes"}</option>
          {doGrupo.map((i) => (
            <option key={i.id} value={i.id}>
              {i.nome ?? "Sem nome"}
            </option>
          ))}
        </SelectNativo>
      </Field>
    </>
  );
}

/** Grupo escolhido; ao editar, começa no grupo do insumo já salvo. */
function useGrupoInicial(inicial: string) {
  const [g, setG] = useState(inicial);
  useEffect(() => {
    if (inicial && !g) setG(inicial);
  }, [inicial, g]);
  return [g, setG] as const;
}

// ---------- Resumo ----------
export function LinhaResumo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="texto-rotulo text-muted-foreground">{rotulo}</dt>
      <dd className="text-foreground">{children ?? "—"}</dd>
    </div>
  );
}

export function ResumoRascunho({
  tipo,
  valor,
  nomeInsumo,
}: {
  tipo: TipoSolicitacao;
  valor: Rascunho;
  nomeInsumo: string | null;
}) {
  const q = lerQuantidade(valor.quantidade);
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <LinhaResumo rotulo="Produto">
        {tipo === "producao" ? nomeInsumo : valor.descricao}
      </LinhaResumo>
      <LinhaResumo rotulo="Quantidade">
        {q !== null ? textoQuantidade(q, valor.unidade, valor.medida.trim() || null) : null}
      </LinhaResumo>
      <LinhaResumo rotulo="Ordem de serviço">
        {valor.tem_os ? `Sim · O.S. ${valor.numero_os}` : "Não"}
      </LinhaResumo>
      <LinhaResumo rotulo="Prioridade">
        {valor.prioridade ? <SeloPrioridade prioridade={valor.prioridade} /> : null}
      </LinhaResumo>
      <LinhaResumo rotulo="Data ideal">{dataSimples(valor.data_ideal || null)}</LinhaResumo>
      <LinhaResumo rotulo="Status ao enviar">
        <SeloStatus status="aguardando_aprovacao" />
      </LinhaResumo>
      {valor.observacao.trim() ? (
        <div className="sm:col-span-2">
          <LinhaResumo rotulo="Observação">
            <span className="whitespace-pre-wrap">{valor.observacao}</span>
          </LinhaResumo>
        </div>
      ) : null}
    </dl>
  );
}
