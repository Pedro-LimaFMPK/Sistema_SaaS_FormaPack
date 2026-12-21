import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { Field } from "@/components/ds/Field";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { Input } from "@/components/ui/input";
import { exigirBanco } from "@/lib/gravacao";
import { MODO_PREVIA } from "@/lib/previa";
import { formatDateTime } from "@/lib/s2/logistica";
import type { PropsTela } from "@/telas/registro";

type Detalhes = {
  texto?: string;
  nome?: string;
  email?: string;
  ip?: string;
  dispositivo?: string;
};
type Registro = {
  id: number;
  user_id: string | null;
  acao: string;
  entidade: string | null;
  detalhes: Detalhes | null;
  criado_em: string;
};

const LIMITE = 500;
const tomAcao = (a: string) =>
  a === "EXCLUIU" || a === "DESATIVOU"
    ? "laranja"
    : a === "CRIOU" || a === "REATIVOU"
      ? "verde"
      : "neutro";

/** Porte da aba Auditoria de /configuracoes do S2 (só administrador lê, pelo RLS). */
export default function TelaAuditoria({ modulo, secao }: PropsTela) {
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");

  const registrosQ = useQuery({
    queryKey: ["s2", "auditoria", de, ate],
    enabled: !MODO_PREVIA,
    queryFn: async () => {
      const db = exigirBanco();
      let q = db
        .from("auditoria")
        .select("id, user_id, acao, entidade, detalhes, criado_em")
        .order("criado_em", { ascending: false })
        .limit(LIMITE);
      if (de) q = q.gte("criado_em", new Date(`${de}T00:00:00`).toISOString());
      if (ate) q = q.lte("criado_em", new Date(`${ate}T23:59:59`).toISOString());
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Registro[];
    },
  });
  const perfisQ = useQuery({
    queryKey: ["s2", "perfis-nomes"],
    enabled: !MODO_PREVIA,
    queryFn: async () => {
      const { data, error } = await exigirBanco().from("perfis").select("id, nome, email");
      if (error) throw error;
      return new Map(
        (data ?? []).map((p) => [
          p.id as string,
          p as { nome: string | null; email: string | null },
        ]),
      );
    },
  });

  const linhas = useMemo(
    () =>
      (registrosQ.data ?? []).map((r) => {
        const p = r.user_id ? perfisQ.data?.get(r.user_id) : undefined;
        return {
          ...r,
          nome: p?.nome ?? r.detalhes?.nome ?? "—",
          email: p?.email ?? r.detalhes?.email ?? "",
        };
      }),
    [registrosQ.data, perfisQ.data],
  );
  type Linha = (typeof linhas)[number];

  const colunas: Coluna<Linha>[] = [
    { chave: "data", titulo: "Data e hora", valor: (r) => formatDateTime(r.criado_em) },
    { chave: "usuario", titulo: "Usuário", valor: (r) => r.nome, busca: (r) => r.nome },
    { chave: "login", titulo: "Login", valor: (r) => r.email, busca: (r) => r.email },
    {
      chave: "acao",
      titulo: "Ação",
      valor: (r) => <Selo tom={tomAcao(r.acao)}>{r.acao}</Selo>,
      busca: (r) => r.acao,
    },
    { chave: "item", titulo: "Item", valor: (r) => r.entidade ?? "—", busca: (r) => r.entidade },
    {
      chave: "detalhes",
      titulo: "Detalhes",
      valor: (r) => r.detalhes?.texto ?? "—",
      busca: (r) => r.detalhes?.texto,
    },
    {
      chave: "origem",
      titulo: "IP / dispositivo",
      valor: (r) => (
        <span className="flex flex-col texto-small text-muted-foreground">
          <span className="texto-codigo">{r.detalhes?.ip ?? "—"}</span>
          {r.detalhes?.dispositivo ? <span>{r.detalhes.dispositivo}</span> : null}
        </span>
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
        linhas={linhas}
        carregando={registrosQ.isLoading}
        erro={
          registrosQ.error
            ? "Não foi possível carregar a auditoria (somente administradores)."
            : null
        }
        chaveLinha={(r) => String(r.id)}
        placeholderBusca="Buscar por usuário, ação, item ou detalhe"
        vazio="Nenhum registro no período."
        unidade="registro(s)"
        barra={
          <div className="flex flex-wrap items-end gap-2">
            <Field id="aud-de" rotulo="De">
              <Input type="date" value={de} onChange={(e) => setDe(e.target.value)} />
            </Field>
            <Field id="aud-ate" rotulo="Até">
              <Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
            </Field>
          </div>
        }
      />
      {(registrosQ.data?.length ?? 0) >= LIMITE ? (
        <p className="texto-small text-muted-foreground">
          Mostrando os {LIMITE} registros mais recentes. Use o período para refinar.
        </p>
      ) : null}
    </Pagina>
  );
}
