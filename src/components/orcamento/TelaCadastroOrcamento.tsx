import { useMemo, useState } from "react";
import { Pencil, Plus, Save, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardDescricao, CardTitulo } from "@/components/ds/Card";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Field } from "@/components/ds/Field";
import { SeloAtivo } from "@/components/ds/Selo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exigirBanco, mensagemErro, textoErro } from "@/lib/gravacao";
import { SelectNativo } from "@/components/ui/select-nativo";
import {
  calcularMarkup,
  ETAPAS_MAQUINA,
  n,
  type Etapa,
  type Markup,
  type TipoMaterial,
} from "@/lib/orcamento/motor";
import {
  usePrecos,
  useRecarregarPrecos,
  type EquipamentoLinha,
  type FaixaLinha,
  type MaquinasPadrao,
  type MaterialLinha,
  type Parametro,
} from "@/lib/orcamento/precos";
import { cn } from "@/lib/utils";
import { CampoNumero, fmt } from "./CampoNumero";

/**
 * Cadastros › Orçamentos (D-035): todos os preços e parâmetros do cálculo do
 * orçamento, editáveis. Cada alteração fica na auditoria.
 */
const ABAS = [
  { id: "maquinas", rotulo: "Máquinas" },
  { id: "velocidades", rotulo: "Velocidades por tiragem" },
  { id: "parametros", rotulo: "Acertos, chapas e serviços" },
  { id: "materiais", rotulo: "Tintas, vernizes e plásticos" },
  { id: "markup", rotulo: "Mark-up e impostos" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

export function TelaCadastroOrcamento() {
  const [aba, setAba] = useState<Aba>("maquinas");
  const q = usePrecos();
  return (
    <div className="flex flex-col gap-6">
      <div role="tablist" aria-label="Partes do cadastro" className="flex flex-wrap gap-2">
        {ABAS.map((a) => (
          <Button
            key={a.id}
            role="tab"
            aria-selected={aba === a.id}
            variant={aba === a.id ? "primary" : "outline"}
            onClick={() => setAba(a.id)}
          >
            {a.rotulo}
          </Button>
        ))}
      </div>
      {q.isLoading ? (
        <p className="texto-body text-muted-foreground">Carregando preços…</p>
      ) : q.error || !q.data ? (
        <EstadoVazio
          titulo="Não foi possível carregar os preços do orçamento."
          texto="Tente de novo em instantes."
        />
      ) : aba === "maquinas" ? (
        <Maquinas lista={q.data.equipamentos} padrao={q.data.maquinasPadrao} />
      ) : aba === "parametros" ? (
        <Parametros lista={q.data.parametros} />
      ) : aba === "velocidades" ? (
        <Velocidades lista={q.data.faixas} equipamentos={q.data.equipamentos} />
      ) : aba === "materiais" ? (
        <Materiais lista={q.data.materiais} />
      ) : (
        <MarkupPadrao inicial={q.data.markupPadrao} />
      )}
    </div>
  );
}

// ---------- Acertos, chapas e serviços ----------
function Parametros({ lista }: { lista: Parametro[] }) {
  const recarregar = useRecarregarPrecos();
  const [mudados, setMudados] = useState<Record<string, number>>({});
  const [salvando, setSalvando] = useState(false);
  const grupos = useMemo(() => {
    const g = new Map<string, Parametro[]>();
    for (const p of [...lista].sort((a, b) => a.ordem - b.ordem))
      g.set(p.grupo, [...(g.get(p.grupo) ?? []), p]);
    return [...g.entries()];
  }, [lista]);
  const qtd = Object.keys(mudados).length;

  async function salvar() {
    setSalvando(true);
    try {
      const db = exigirBanco();
      for (const [codigo, valor] of Object.entries(mudados)) {
        const { error } = await db
          .from("orcamento_parametros")
          .update({ valor })
          .eq("codigo", codigo);
        if (error) return void toast.error(mensagemErro(error));
      }
      toast.success(
        qtd === 1
          ? "Valor salvo. Os próximos cálculos já usam o novo valor."
          : `${qtd} valores salvos.`,
      );
      setMudados({});
      await recarregar();
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <BarraSalvar
        qtd={qtd}
        salvando={salvando}
        aoSalvar={salvar}
        aoDesfazer={() => setMudados({})}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {grupos.map(([grupo, itens]) => (
          <Card key={grupo} className="gap-3">
            <CardTitulo>{grupo}</CardTitulo>
            <div className="flex flex-col divide-y divide-border">
              {itens.map((p) => (
                <div key={p.codigo} className="flex items-center gap-4 py-2">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <label htmlFor={`par-${p.codigo}`} className="texto-body text-foreground">
                      {p.nome}
                    </label>
                    {p.ajuda ? (
                      <span className="texto-small text-muted-foreground">{p.ajuda}</span>
                    ) : null}
                  </div>
                  <CampoNumero
                    id={`par-${p.codigo}`}
                    className={cn("w-36", p.codigo in mudados && "border-destaque")}
                    casas={!p.unidade.startsWith("R$") ? 0 : p.unidade.includes("unidade") ? 4 : 2}
                    valor={mudados[p.codigo] ?? p.valor}
                    aoMudar={(v) => setMudados((m) => ({ ...m, [p.codigo]: v }))}
                  />
                  <span className="w-28 texto-small text-muted-foreground">{p.unidade}</span>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function BarraSalvar({
  qtd,
  salvando,
  aoSalvar,
  aoDesfazer,
}: {
  qtd: number;
  salvando: boolean;
  aoSalvar: () => void;
  aoDesfazer: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="texto-small text-muted-foreground">
        {qtd
          ? `${qtd} ${qtd === 1 ? "valor alterado" : "valores alterados"}, ainda não salvo${qtd === 1 ? "" : "s"}.`
          : "Altere os valores e salve. Orçamentos já salvos só mudam quando forem recalculados."}
      </p>
      <div className="flex gap-2">
        <Button variant="outline" disabled={!qtd || salvando} onClick={aoDesfazer}>
          <Undo2 aria-hidden />
          Desfazer
        </Button>
        <Button variant="destaque" disabled={!qtd || salvando} onClick={aoSalvar}>
          <Save aria-hidden />
          {salvando ? "Salvando…" : "Salvar alterações"}
        </Button>
      </div>
    </div>
  );
}

// ---------- Máquinas ----------
/** Setores das máquinas que o orçamento usa. */
const SETORES_ORCAMENTO = [...new Set(ETAPAS_MAQUINA.flatMap((e) => e.setores))];
/** Máquinas do orçamento na ordem das etapas (impressão, corte e vinco, hot, colagem). */
const maquinasDoOrcamento = (lista: EquipamentoLinha[]) =>
  lista
    .filter((e) => SETORES_ORCAMENTO.includes(e.setor_slug))
    .sort(
      (a, b) =>
        SETORES_ORCAMENTO.indexOf(a.setor_slug) - SETORES_ORCAMENTO.indexOf(b.setor_slug) ||
        a.nome.localeCompare(b.nome, "pt-BR"),
    );

type MudancaMaquina = Partial<
  Pick<
    EquipamentoLinha,
    "produtividade_hora" | "custo_hora" | "cores_por_passada" | "unidade_produtividade"
  >
>;

function Maquinas({ lista, padrao }: { lista: EquipamentoLinha[]; padrao: MaquinasPadrao }) {
  const recarregar = useRecarregarPrecos();
  const [mudados, setMudados] = useState<Record<string, MudancaMaquina>>({});
  const [padroes, setPadroes] = useState<MaquinasPadrao>(padrao);
  const [salvando, setSalvando] = useState(false);
  const mudouPadrao = JSON.stringify(padroes) !== JSON.stringify(padrao);
  const qtd = Object.keys(mudados).length + (mudouPadrao ? 1 : 0);
  const maquinas = maquinasDoOrcamento(lista);
  const valor = <K extends keyof MudancaMaquina>(e: EquipamentoLinha, k: K) =>
    (mudados[e.id]?.[k] ?? e[k]) as EquipamentoLinha[K];
  const mudar = (id: string, campos: MudancaMaquina) =>
    setMudados((m) => ({ ...m, [id]: { ...m[id], ...campos } }));

  async function salvar() {
    setSalvando(true);
    try {
      const db = exigirBanco();
      for (const [id, campos] of Object.entries(mudados)) {
        const { error } = await db.from("equipamentos").update(campos).eq("id", id);
        if (error) return void toast.error(mensagemErro(error));
      }
      if (mudouPadrao) {
        const { error } = await db
          .from("orcamento_configuracao")
          .update({ maquinas_padrao: padroes })
          .eq("id", 1);
        if (error) return void toast.error(mensagemErro(error));
      }
      toast.success("Máquinas salvas. Os próximos cálculos já usam os novos valores.");
      setMudados({});
      await recarregar();
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <BarraSalvar
        qtd={qtd}
        salvando={salvando}
        aoSalvar={salvar}
        aoDesfazer={() => {
          setMudados({});
          setPadroes(padrao);
        }}
      />
      <Card className="gap-3">
        <CardTitulo>Máquina sugerida em cada etapa</CardTitulo>
        <CardDescricao>
          É a máquina que já vem escolhida num orçamento novo. No orçamento dá para trocar.
        </CardDescricao>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {ETAPAS_MAQUINA.map((et) => (
            <Field key={et.etapa} id={`padrao-${et.etapa}`} rotulo={et.nome}>
              <SelectNativo
                value={padroes[et.etapa] ?? ""}
                onChange={(ev) => setPadroes((p) => ({ ...p, [et.etapa]: ev.target.value }))}
              >
                <option value="">Nenhuma</option>
                {lista
                  .filter((q) => et.setores.includes(q.setor_slug) && q.ativo)
                  .map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.nome}
                    </option>
                  ))}
              </SelectNativo>
            </Field>
          ))}
        </div>
      </Card>
      <Card className="gap-3">
        <CardTitulo>Velocidade e custo-hora</CardTitulo>
        <CardDescricao>
          Mesmo cadastro de Cadastros › Equipamentos: mudar aqui muda lá. O custo-hora é só da
          máquina, sem o operador. Quando a máquina tem faixas na aba Velocidades, o orçamento usa a
          faixa da tiragem.
        </CardDescricao>
        <div className="overflow-x-auto">
          <table className="w-full texto-small">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-2 pr-3 font-normal">Máquina</th>
                <th className="py-2 pr-3 font-normal">Produção por hora</th>
                <th className="py-2 pr-3 font-normal">Conta</th>
                <th className="py-2 pr-3 font-normal">Custo-hora (R$)</th>
                <th className="py-2 font-normal">Cores por passada</th>
              </tr>
            </thead>
            <tbody>
              {maquinas.map((q) => (
                <tr key={q.id} className="border-t border-border">
                  <td className="py-2 pr-3">
                    <span className="texto-body text-foreground">{q.nome}</span>
                    {q.ativo ? null : <span className="ml-2 text-muted-foreground">(inativa)</span>}
                  </td>
                  <td className="py-2 pr-3">
                    <CampoNumero
                      aria-label={`Produção por hora da ${q.nome}`}
                      inteiro
                      vazioSeZero
                      className={cn(
                        "w-28",
                        mudados[q.id]?.produtividade_hora !== undefined && "border-destaque",
                      )}
                      valor={valor(q, "produtividade_hora") ?? 0}
                      aoMudar={(v) => mudar(q.id, { produtividade_hora: v || null })}
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <SelectNativo
                      aria-label={`O que a ${q.nome} conta`}
                      className="w-32"
                      value={valor(q, "unidade_produtividade")}
                      onChange={(ev) =>
                        mudar(q.id, {
                          unidade_produtividade: ev.target
                            .value as EquipamentoLinha["unidade_produtividade"],
                        })
                      }
                    >
                      <option value="folhas">folhas</option>
                      <option value="cartuchos">cartuchos</option>
                    </SelectNativo>
                  </td>
                  <td className="py-2 pr-3">
                    <CampoNumero
                      aria-label={`Custo-hora da ${q.nome}`}
                      className={cn(
                        "w-28",
                        mudados[q.id]?.custo_hora !== undefined && "border-destaque",
                      )}
                      valor={valor(q, "custo_hora")}
                      aoMudar={(v) => mudar(q.id, { custo_hora: v })}
                    />
                  </td>
                  <td className="py-2">
                    {q.setor_slug === "impressao-offset" ? (
                      <CampoNumero
                        aria-label={`Cores por passada da ${q.nome}`}
                        inteiro
                        vazioSeZero
                        className="w-20"
                        valor={valor(q, "cores_por_passada") ?? 0}
                        aoMudar={(v) => mudar(q.id, { cores_por_passada: v || null })}
                      />
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ---------- Velocidades por tiragem ----------
function Velocidades({
  lista,
  equipamentos,
}: {
  lista: FaixaLinha[];
  equipamentos: EquipamentoLinha[];
}) {
  const recarregar = useRecarregarPrecos();
  const [rascunho, setRascunho] = useState<FaixaLinha[]>(lista);
  const [salvando, setSalvando] = useState(false);
  const maquinas = maquinasDoOrcamento(equipamentos);
  const [maqId, setMaqId] = useState<string>(
    () => lista[0]?.equipamento_id ?? maquinas[0]?.id ?? "",
  );
  const maq = maquinas.find((q) => q.id === maqId);
  const etapas = ETAPAS_MAQUINA.filter(
    (e) => !e.informativa && maq && e.setores.includes(maq.setor_slug),
  );
  const original = useMemo(() => new Map(lista.map((f) => [f.id, f])), [lista]);
  const removidas = lista.filter((f) => !rascunho.some((r) => r.id === f.id));
  const alteradas = rascunho.filter((r) => {
    const o = original.get(r.id);
    return !o || o.ate_folhas !== r.ate_folhas || o.folhas_hora !== r.folhas_hora;
  });
  const qtd = alteradas.length + removidas.length;
  const nomeMaq = (id: string) => equipamentos.find((q) => q.id === id)?.nome ?? "Máquina";
  const set = (id: string, campo: "ate_folhas" | "folhas_hora", v: number | null) =>
    setRascunho((l) => l.map((f) => (f.id === id ? { ...f, [campo]: v } : f)));
  const comFaixa = [...new Set(rascunho.map((f) => f.equipamento_id))];

  async function salvar() {
    const grupos = new Map<string, FaixaLinha[]>();
    for (const f of rascunho)
      grupos.set(`${f.equipamento_id}|${f.etapa}`, [
        ...(grupos.get(`${f.equipamento_id}|${f.etapa}`) ?? []),
        f,
      ]);
    for (const fx of grupos.values()) {
      const rot = `${nomeMaq(fx[0]!.equipamento_id)} › ${ETAPAS_MAQUINA.find((e) => e.etapa === fx[0]!.etapa)?.nome}`;
      if (!fx.some((f) => f.ate_folhas == null))
        return void toast.error(`${rot}: deixe a última faixa sem limite ("acima").`);
      if (fx.some((f) => !(f.folhas_hora > 0)))
        return void toast.error(`${rot}: informe as folhas por hora.`);
      const ates = fx.map((f) => f.ate_folhas).filter((a) => a != null);
      if (new Set(ates).size !== ates.length)
        return void toast.error(`${rot}: há duas faixas com o mesmo limite.`);
    }
    setSalvando(true);
    try {
      const db = exigirBanco();
      if (removidas.length) {
        const { error } = await db
          .from("orcamento_faixas")
          .delete()
          .in(
            "id",
            removidas.map((f) => f.id),
          );
        if (error) return void toast.error(mensagemErro(error));
      }
      for (const f of alteradas) {
        const linha = {
          equipamento_id: f.equipamento_id,
          etapa: f.etapa,
          ate_folhas: f.ate_folhas,
          folhas_hora: f.folhas_hora,
        };
        const { error } = original.has(f.id)
          ? await db.from("orcamento_faixas").update(linha).eq("id", f.id)
          : await db.from("orcamento_faixas").insert(linha);
        if (error)
          return void toast.error(mensagemErro(error, "Já existe uma faixa com este limite."));
      }
      toast.success("Velocidades salvas.");
      await recarregar();
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <BarraSalvar
        qtd={qtd}
        salvando={salvando}
        aoSalvar={salvar}
        aoDesfazer={() => setRascunho(lista)}
      />
      <Card className="gap-3">
        <Field
          id="vel-maquina"
          rotulo="Máquina"
          ajuda={
            comFaixa.length
              ? `Com faixas: ${comFaixa.map(nomeMaq).join(", ")}.`
              : "Nenhuma máquina tem faixas: vale a produção por hora do cadastro."
          }
        >
          <SelectNativo value={maqId} onChange={(ev) => setMaqId(ev.target.value)}>
            {maquinas.map((q) => (
              <option key={q.id} value={q.id}>
                {q.nome}
              </option>
            ))}
          </SelectNativo>
        </Field>
      </Card>
      <div className="grid gap-4 2xl:grid-cols-2">
        {maq
          ? etapas.map((e) => {
              const fx = rascunho
                .filter((f) => f.equipamento_id === maq.id && f.etapa === e.etapa)
                .sort((a, b) => (a.ate_folhas ?? Infinity) - (b.ate_folhas ?? Infinity));
              return (
                <Card key={e.etapa} className="gap-3">
                  <CardTitulo>
                    {maq.nome} › {e.nome}
                  </CardTitulo>
                  <CardDescricao>
                    {fx.length
                      ? "Folhas por hora conforme o nº de folhas impressas do orçamento."
                      : `Sem faixas: o orçamento usa ${maq.produtividade_hora ? `${fmt(maq.produtividade_hora, 0)} por hora, do cadastro` : "a produção por hora do cadastro (vazia)"}.`}
                  </CardDescricao>
                  <div className="flex flex-col gap-2">
                    {fx.map((f) => (
                      <div key={f.id} className="flex items-center gap-2">
                        <span className="w-10 texto-small text-muted-foreground">
                          {f.ate_folhas == null ? "Acima" : "Até"}
                        </span>
                        {f.ate_folhas == null ? (
                          <span className="w-32 texto-small text-muted-foreground">
                            {fx.length > 1 ? "da última faixa" : "qualquer tiragem"}
                          </span>
                        ) : (
                          <CampoNumero
                            aria-label="Até quantas folhas"
                            inteiro
                            className="w-32"
                            valor={f.ate_folhas}
                            aoMudar={(v) => set(f.id, "ate_folhas", v || 1)}
                          />
                        )}
                        <span className="texto-small text-muted-foreground">folhas:</span>
                        <CampoNumero
                          aria-label="Folhas por hora"
                          inteiro
                          className="w-28"
                          valor={f.folhas_hora}
                          aoMudar={(v) => set(f.id, "folhas_hora", v)}
                        />
                        <span className="texto-small text-muted-foreground">fl/h</span>
                        {f.ate_folhas != null || fx.length === 1 ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Remover faixa"
                            onClick={() => setRascunho((l) => l.filter((x) => x.id !== f.id))}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                  <Button
                    variant="ghost"
                    className="self-start"
                    onClick={() => {
                      const maior = Math.max(0, ...fx.map((f) => f.ate_folhas ?? 0));
                      const aberta = fx.find((f) => f.ate_folhas == null);
                      const base = aberta?.folhas_hora ?? (n(maq.produtividade_hora) || 1000);
                      const nova = (ate: number | null): FaixaLinha => ({
                        id: `novo-${crypto.randomUUID()}`,
                        equipamento_id: maq.id,
                        etapa: e.etapa as Etapa,
                        ate_folhas: ate,
                        folhas_hora: base || 1000,
                      });
                      setRascunho((l) => [
                        ...l,
                        ...(aberta ? [] : [nova(null)]),
                        nova(maior ? maior * 2 : 5000),
                      ]);
                    }}
                  >
                    <Plus aria-hidden />
                    Nova faixa
                  </Button>
                </Card>
              );
            })
          : null}
      </div>
    </div>
  );
}

// ---------- Tintas, vernizes, plásticos e embalagens ----------
const TIPOS: {
  id: TipoMaterial;
  nome: string;
  unidade: string;
  ajudaPreco: string;
  comMinimo?: boolean;
}[] = [
  { id: "tinta", nome: "Tintas", unidade: "kg", ajudaPreco: "Preço do kg." },
  {
    id: "verniz",
    nome: "Vernizes",
    unidade: "m²",
    ajudaPreco: "Preço do m² aplicado.",
    comMinimo: true,
  },
  { id: "plastico", nome: "Plásticos", unidade: "m²", ajudaPreco: "Preço do m² laminado." },
  { id: "embalagem", nome: "Embalagens", unidade: "un", ajudaPreco: "Preço por unidade embalada." },
];

function Materiais({ lista }: { lista: MaterialLinha[] }) {
  const recarregar = useRecarregarPrecos();
  const [tipo, setTipo] = useState<TipoMaterial>("tinta");
  const [editando, setEditando] = useState<Partial<MaterialLinha> | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [alternando, setAlternando] = useState<string | null>(null);
  const def = TIPOS.find((t) => t.id === tipo)!;
  const set = <K extends keyof MaterialLinha>(k: K, v: MaterialLinha[K]) =>
    setEditando((r) => (r ? { ...r, [k]: v } : r));

  async function salvar() {
    if (!editando) return;
    const codigo = editando.codigo?.trim().toUpperCase();
    const nome = editando.nome?.trim().replace(/\s+/g, " ");
    if (!codigo) return void toast.error("Informe o código.");
    if (!nome) return void toast.error("Informe o nome.");
    const payload = {
      tipo,
      codigo,
      nome,
      unidade: editando.unidade?.trim() || def.unidade,
      preco: Number(editando.preco ?? 0),
      preco_minimo: Number(editando.preco_minimo ?? 0),
      ativo: editando.ativo ?? true,
    };
    setSalvando(true);
    try {
      const db = exigirBanco();
      const { error } = editando.id
        ? await db.from("orcamento_materiais").update(payload).eq("id", editando.id)
        : await db.from("orcamento_materiais").insert(payload);
      if (error)
        return void toast.error(
          mensagemErro(
            error,
            `Já existe ${def.nome.toLowerCase().slice(0, -1)} com o código ${codigo}.`,
          ),
        );
      toast.success("Salvo.");
      setEditando(null);
      await recarregar();
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  async function alternar(m: MaterialLinha) {
    setAlternando(m.id);
    try {
      const { error } = await exigirBanco()
        .from("orcamento_materiais")
        .update({ ativo: !m.ativo })
        .eq("id", m.id);
      if (error) return void toast.error(mensagemErro(error));
      await recarregar();
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setAlternando(null);
    }
  }

  const colunas: Coluna<MaterialLinha>[] = [
    { chave: "codigo", titulo: "Código", codigo: true, valor: (m) => m.codigo },
    {
      chave: "nome",
      titulo: "Nome",
      valor: (m) => <span className="text-foreground">{m.nome}</span>,
    },
    {
      chave: "preco",
      titulo: `Preço (R$/${def.unidade})`,
      numero: true,
      valor: (m) => fmt(m.preco, tipo === "tinta" ? 2 : 4),
    },
    ...(def.comMinimo
      ? [
          {
            chave: "min",
            titulo: "Mínimo por folha (R$)",
            numero: true,
            valor: (m: MaterialLinha) => fmt(m.preco_minimo, 4),
          },
        ]
      : []),
    {
      chave: "ativo",
      titulo: "Situação",
      valor: (m) => (
        <SeloAtivo
          ativo={m.ativo}
          ocupado={alternando === m.id}
          aoAlternar={() => void alternar(m)}
        />
      ),
    },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (m) => (
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => setEditando({ ...m })}>
            <Pencil aria-hidden />
            Editar
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <div role="tablist" aria-label="Tipo de material" className="flex flex-wrap gap-2">
        {TIPOS.map((t) => (
          <Button
            key={t.id}
            role="tab"
            aria-selected={tipo === t.id}
            variant={tipo === t.id ? "secondary" : "ghost"}
            onClick={() => setTipo(t.id)}
          >
            {t.nome}
          </Button>
        ))}
      </div>
      <DataTable
        colunas={colunas}
        linhas={lista.filter((m) => m.tipo === tipo)}
        chaveLinha={(m) => m.id}
        placeholderBusca="Buscar por código ou nome"
        filtro={(m, t) => `${m.codigo} ${m.nome}`.toLowerCase().includes(t.toLowerCase())}
        barra={
          <Button
            variant="destaque"
            onClick={() =>
              setEditando({ ativo: true, unidade: def.unidade, preco: 0, preco_minimo: 0 })
            }
          >
            <Plus aria-hidden />
            Novo
          </Button>
        }
      />
      <DialogoFormulario
        aberto={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={editando?.id ? `Editar ${editando.nome ?? ""}` : `Novo item em ${def.nome}`}
        descricao={def.ajudaPreco}
        salvando={salvando}
        aoSalvar={salvar}
      >
        {editando ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="mat-cod" rotulo="Código *">
              <Input
                value={editando.codigo ?? ""}
                onChange={(e) => set("codigo", e.target.value)}
              />
            </Field>
            <Field id="mat-un" rotulo="Unidade">
              <Input
                value={editando.unidade ?? ""}
                onChange={(e) => set("unidade", e.target.value)}
              />
            </Field>
            <Field id="mat-nome" rotulo="Nome *" className="sm:col-span-2">
              <Input value={editando.nome ?? ""} onChange={(e) => set("nome", e.target.value)} />
            </Field>
            <Field id="mat-preco" rotulo={`Preço (R$/${def.unidade})`} ajuda={def.ajudaPreco}>
              <CampoNumero casas={4} valor={editando.preco ?? 0} aoMudar={(v) => set("preco", v)} />
            </Field>
            {def.comMinimo ? (
              <Field
                id="mat-min"
                rotulo="Mínimo por folha (R$)"
                ajuda="Se o cálculo por m² der menos, vale este valor por folha."
              >
                <CampoNumero
                  casas={4}
                  valor={editando.preco_minimo ?? 0}
                  aoMudar={(v) => set("preco_minimo", v)}
                />
              </Field>
            ) : null}
          </div>
        ) : null}
      </DialogoFormulario>
    </>
  );
}

// ---------- Mark-up padrão ----------
function MarkupPadrao({ inicial }: { inicial: Markup }) {
  const recarregar = useRecarregarPrecos();
  const [m, setM] = useState<Markup>(inicial);
  const [salvando, setSalvando] = useState(false);
  const calc = calcularMarkup(m);
  const mudou = JSON.stringify(m) !== JSON.stringify(inicial);

  async function salvar() {
    if (m.encargos.some((e) => !e.nome.trim()))
      return void toast.error("Dê um nome a cada encargo.");
    if (!calc.fator)
      return void toast.error("A soma dos percentuais tem que ficar abaixo de 100%.");
    setSalvando(true);
    try {
      const limpo: Markup = {
        ...m,
        encargos: m.encargos.map((e) => ({ nome: e.nome.trim(), pct: e.pct })),
        prazos_dias: m.prazos_dias.filter((d) => d > 0),
      };
      const { error } = await exigirBanco()
        .from("orcamento_configuracao")
        .update({ markup: limpo })
        .eq("id", 1);
      if (error) return void toast.error(mensagemErro(error));
      toast.success("Mark-up padrão salvo. Vale para os orçamentos novos.");
      await recarregar();
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <Card className="gap-4">
        <CardTitulo>Encargos sobre o preço de venda</CardTitulo>
        <CardDescricao>
          Impostos e comissão, em % do preço de venda. Para trocar PIS e COFINS por IBS e CBS,
          renomeie ou acrescente uma linha. Cada orçamento guarda uma cópia e pode ser ajustado
          sozinho.
        </CardDescricao>
        <div className="flex flex-col gap-2">
          {m.encargos.map((e, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                aria-label="Nome do encargo"
                className="flex-1"
                value={e.nome}
                onChange={(ev) =>
                  setM({
                    ...m,
                    encargos: m.encargos.map((x, j) =>
                      j === i ? { ...x, nome: ev.target.value } : x,
                    ),
                  })
                }
              />
              <CampoNumero
                aria-label={`Percentual de ${e.nome}`}
                className="w-28"
                valor={e.pct}
                aoMudar={(v) =>
                  setM({
                    ...m,
                    encargos: m.encargos.map((x, j) => (j === i ? { ...x, pct: v } : x)),
                  })
                }
              />
              <span className="texto-small text-muted-foreground">%</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remover ${e.nome}`}
                onClick={() => setM({ ...m, encargos: m.encargos.filter((_, j) => j !== i) })}
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
          ))}
        </div>
        <Button
          variant="ghost"
          className="self-start"
          onClick={() => setM({ ...m, encargos: [...m.encargos, { nome: "", pct: 0 }] })}
        >
          <Plus aria-hidden />
          Novo encargo
        </Button>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="mk-lucro" rotulo="Lucro (%)">
            <CampoNumero valor={m.lucro_pct} aoMudar={(v) => setM({ ...m, lucro_pct: v })} />
          </Field>
          <Field id="mk-desp" rotulo="Despesa financeira a cada 30 dias (%)">
            <CampoNumero
              valor={m.desp_fin_30dd_pct}
              aoMudar={(v) => setM({ ...m, desp_fin_30dd_pct: v })}
            />
          </Field>
          <Field id="mk-prazos" rotulo="Prazos de pagamento (dias)" ajuda="Ex.: 30/60/90">
            <Input
              value={m.prazos_dias.join("/")}
              onChange={(e) =>
                setM({
                  ...m,
                  prazos_dias: e.target.value.split(/[\s/;,]+/).map((x) => parseInt(x, 10) || 0),
                })
              }
            />
          </Field>
        </div>
      </Card>
      <Card className="gap-3 self-start">
        <CardTitulo>Resultado</CardTitulo>
        <Linha rotulo="Encargos" valor={`${fmt(m.encargos.reduce((a, e) => a + e.pct, 0))}%`} />
        <Linha rotulo="Despesa financeira" valor={`${fmt(calc.desp_fin_pct)}%`} />
        <Linha rotulo="Lucro" valor={`${fmt(m.lucro_pct)}%`} />
        <Linha rotulo="Total sobre a venda" valor={`${fmt(calc.total_pct)}%`} forte />
        <Linha
          rotulo="Fator (custo × fator = venda)"
          valor={calc.fator ? fmt(calc.fator) : "—"}
          forte
        />
        <div className="flex gap-2 pt-2">
          <Button variant="outline" disabled={!mudou || salvando} onClick={() => setM(inicial)}>
            <Undo2 aria-hidden />
            Desfazer
          </Button>
          <Button variant="destaque" disabled={!mudou || salvando} onClick={salvar}>
            <Save aria-hidden />
            {salvando ? "Salvando…" : "Salvar"}
          </Button>
        </div>
      </Card>
    </div>
  );
}

export function Linha({
  rotulo,
  valor,
  forte,
}: {
  rotulo: string;
  valor: React.ReactNode;
  forte?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-4 texto-body",
        forte ? "peso-titulo text-foreground" : "text-muted-foreground",
      )}
    >
      <span>{rotulo}</span>
      <span className="tabular-nums text-foreground">{valor}</span>
    </div>
  );
}
