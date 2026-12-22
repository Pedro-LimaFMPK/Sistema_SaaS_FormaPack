import { useMemo, useState } from "react";
import { ArrowLeft, ChevronRight, Search } from "lucide-react";
import { Card } from "@/components/ds/Card";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  caminhoGrupo,
  semAcento,
  useGruposInsumo,
  useInsumos,
  type GrupoInsumo,
  type Insumo,
} from "@/lib/cadastros/insumos";

const SEM_GRUPO = "sem-grupo";

/**
 * Insumos por grupo (D-030): um botão por grupo; ao clicar, abre o que há dentro
 * (separado por tipo, quando houver, ex.: Plastificação › BOPP). A busca procura
 * em todos os grupos, por nome ou código. Fornecedor não aparece aqui: é escolhido
 * na solicitação de compra.
 */
export function TelaInsumos() {
  const grupos = useGruposInsumo();
  const insumos = useInsumos();
  const [aberto, setAberto] = useState<string | null>(null);
  const [busca, setBusca] = useState("");

  const lista = useMemo(() => grupos.data ?? [], [grupos.data]);
  const todos = useMemo(() => insumos.data ?? [], [insumos.data]);

  /** Grupo de primeiro nível de cada insumo (o tipo sobe para o grupo pai). */
  const principalDe = useMemo(() => {
    const porId = new Map(lista.map((g) => [g.id, g]));
    return (i: Insumo) => {
      const g = i.grupo_id ? porId.get(i.grupo_id) : undefined;
      if (!g) return SEM_GRUPO;
      return g.grupo_pai_id ?? g.id;
    };
  }, [lista]);

  const contagem = useMemo(() => {
    const c = new Map<string, number>();
    for (const i of todos) c.set(principalDe(i), (c.get(principalDe(i)) ?? 0) + 1);
    return c;
  }, [todos, principalDe]);

  if (insumos.isLoading || grupos.isLoading)
    return <p className="text-muted-foreground">Carregando insumos…</p>;
  if (insumos.error || grupos.error)
    return <p className="text-destructive">Não foi possível carregar os insumos.</p>;

  const termo = semAcento(busca.trim());
  const principais = lista.filter((g) => !g.grupo_pai_id && (contagem.get(g.id) ?? 0) > 0);
  const semGrupo = contagem.get(SEM_GRUPO) ?? 0;
  const grupoAberto = lista.find((g) => g.id === aberto);

  const campoBusca = (
    <div className="relative max-w-md">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
      />
      <Input
        aria-label="Buscar insumo"
        placeholder="Buscar insumo por nome ou código"
        className="pl-9"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />
    </div>
  );

  // Busca: procura em todos os grupos
  if (termo) {
    const achados = todos.filter((i) => semAcento(i.nome ?? "").includes(termo));
    return (
      <div className="flex flex-col gap-4">
        {campoBusca}
        {achados.length ? (
          <ListaInsumos
            itens={achados}
            subtitulo={(i) => caminhoGrupo(lista, i.grupo_id) ?? "Sem grupo"}
          />
        ) : (
          <EstadoVazio
            titulo="Nenhum insumo encontrado"
            texto="Confira o nome ou o código digitado."
          />
        )}
      </div>
    );
  }

  // Grupo aberto: o que há dentro, separado por tipo
  if (aberto) {
    const doGrupo = todos.filter((i) => principalDe(i) === aberto);
    const tipos = lista.filter((g) => g.grupo_pai_id === aberto);
    const nome = aberto === SEM_GRUPO ? "Sem grupo" : (grupoAberto?.nome ?? "");
    return (
      <div className="flex flex-col gap-4">
        {campoBusca}
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => setAberto(null)}>
            <ArrowLeft aria-hidden />
            Grupos
          </Button>
          <h2 className="texto-h3">{nome}</h2>
          <span className="text-muted-foreground">{rotuloQtd(doGrupo.length)}</span>
        </div>
        {tipos.length ? (
          <>
            {tipos.map((t) => {
              const itens = doGrupo.filter((i) => i.grupo_id === t.id);
              return itens.length ? (
                <section key={t.id} className="flex flex-col gap-2">
                  <h3 className="peso-titulo">{t.nome}</h3>
                  <ListaInsumos itens={itens} />
                </section>
              ) : null;
            })}
            {/* Itens do grupo que não estão em nenhum tipo (ex.: Teflon no Hot Stamping) */}
            {doGrupo.some((i) => i.grupo_id === aberto) ? (
              <section className="flex flex-col gap-2">
                <h3 className="peso-titulo">Outros</h3>
                <ListaInsumos itens={doGrupo.filter((i) => i.grupo_id === aberto)} />
              </section>
            ) : null}
          </>
        ) : (
          <ListaInsumos itens={doGrupo} />
        )}
      </div>
    );
  }

  // Início: um botão por grupo
  return (
    <div className="flex flex-col gap-4">
      {campoBusca}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {principais.map((g) => (
          <BotaoGrupo
            key={g.id}
            grupo={g}
            tipos={lista.filter((t) => t.grupo_pai_id === g.id)}
            qtd={contagem.get(g.id) ?? 0}
            aoAbrir={() => setAberto(g.id)}
          />
        ))}
        {semGrupo ? (
          <BotaoGrupo
            grupo={{ id: SEM_GRUPO, nome: "Sem grupo", grupo_pai_id: null, ordem: 99 }}
            tipos={[]}
            qtd={semGrupo}
            aoAbrir={() => setAberto(SEM_GRUPO)}
          />
        ) : null}
      </div>
    </div>
  );
}

const rotuloQtd = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "insumo" : "insumos"}`;

function BotaoGrupo({
  grupo,
  tipos,
  qtd,
  aoAbrir,
}: {
  grupo: GrupoInsumo;
  tipos: GrupoInsumo[];
  qtd: number;
  aoAbrir: () => void;
}) {
  return (
    <button
      type="button"
      onClick={aoAbrir}
      className="group flex min-h-alvo-toque items-center gap-3 rounded-md border border-border bg-card p-4 text-left fluido hover:border-input hover:bg-muted active:scale-98"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="peso-titulo text-foreground">{grupo.nome}</span>
        <span className="texto-small text-muted-foreground">
          {rotuloQtd(qtd)}
          {tipos.length ? ` · ${tipos.map((t) => t.nome).join(", ")}` : ""}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-icone-sm shrink-0 text-muted-foreground" />
    </button>
  );
}

function ListaInsumos({
  itens,
  subtitulo,
}: {
  itens: Insumo[];
  subtitulo?: (i: Insumo) => string;
}) {
  return (
    <Card className="gap-0 p-0">
      <ul className="divide-y divide-border">
        {itens.map((i) => (
          <li key={i.id} className="flex flex-col gap-0.5 px-4 py-3">
            <span className="text-foreground">{i.nome ?? "Sem nome"}</span>
            {subtitulo ? (
              <span className="texto-small text-muted-foreground">{subtitulo(i)}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}
