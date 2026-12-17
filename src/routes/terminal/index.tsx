import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/ds/Logo";
import { Button } from "@/components/ui/button";
import { CADASTROS, carregarCadastro } from "@/lib/cadastros";
import { acharModulo } from "@/lib/modulos";

export const Route = createFileRoute("/terminal/")({
  component: EscolhaSetor,
});

/** Setores com apontamento: os setores produtivos de Produção. */
const SETORES_APONTAMENTO =
  acharModulo("producao")?.secoes.filter((s) => s.grupo === "Setores produtivos") ?? [];

function EscolhaSetor() {
  // Confere com a tabela setores_produtivos (cadastro mestre); a lista do menu é a referência.
  useQuery({
    queryKey: ["cadastro", "setores-produtivos"],
    queryFn: () => carregarCadastro(CADASTROS["setores-produtivos"]!),
  });

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 p-6 md:p-12">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Logo variante="simbolo" className="h-12" />
          <h1 className="texto-chao-titulo">Terminal de apontamento</h1>
        </div>
        <Button asChild variant="ghost">
          <Link to="/hub">
            <ArrowLeft aria-hidden />
            Voltar ao HUB
          </Link>
        </Button>
      </header>
      <p className="texto-chao-corpo text-muted-foreground">Escolha o setor deste terminal.</p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SETORES_APONTAMENTO.map((s) => (
          <li key={s.slug}>
            <Button asChild variant="outline" size="chao" className="w-full normal-case">
              <Link to="/terminal/$setor" params={{ setor: s.slug }}>
                {s.nome}
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
