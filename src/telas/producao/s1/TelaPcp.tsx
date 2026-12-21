/** Porte de S1 /pcp (índice) e /pcp/ordens — cartões do PCP e Ordens de Produção. */
import { Link } from "@tanstack/react-router";
import { ArrowRight, BarChart3, ClipboardList, Monitor, Ruler } from "lucide-react";
import { Pagina } from "@/components/layout/Pagina";
import { Selo } from "@/components/ds/Selo";
import type { PropsTela } from "@/telas/registro";
import { OrdensProducaoList } from "./OrdensProducao";

const pcpLinks = [
  {
    secao: "#ordens",
    title: "Ordens de Produção",
    subtitle: "Subelementos da OP",
    description: "Matéria-prima, faca, tintas e acabamentos de cada OP, gerados da F8.",
    icon: ClipboardList,
  },
  {
    secao: "catalogo-facas",
    title: "Catálogo de Facas",
    subtitle: "FormaFinder",
    description: "Pesquise medidas e reutilize moldes disponíveis para novos projetos.",
    icon: Ruler,
  },
  {
    secao: "tv-pcp",
    title: "TV PCP",
    subtitle: "Monitor em tempo real",
    description: "Acompanhe as ordens em andamento no chão de fábrica.",
    icon: Monitor,
  },
  {
    secao: null,
    title: "Métricas e Programação",
    subtitle: "Produção",
    description: "Consulte indicadores e organize a programação produtiva.",
    icon: BarChart3,
  },
] as const;

const cartao =
  "group flex min-h-64 flex-col rounded-lg border border-border bg-card p-6 fluido hover:-translate-y-1 hover:border-primary/40 hover:shadow-md";

export default function TelaPcp({ modulo }: PropsTela) {
  return (
    <Pagina
      sobretitulo="Planejamento e Controle de Produção"
      modulo={modulo}
      titulo="PCP"
      descricao="Ferramentas de programação, consulta técnica e acompanhamento da operação."
    >
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {pcpLinks.map(({ secao, title, subtitle, description, icon: Icon }) => {
          const corpo = (
            <>
              <div className="flex size-14 items-center justify-center rounded-lg bg-secondary text-primary">
                <Icon className="size-7" aria-hidden />
              </div>
              <p className="mt-7 texto-rotulo text-primary">{subtitle}</p>
              <h2 className="mt-2 texto-h3">{title}</h2>
              <p className="mt-3 text-muted-foreground">{description}</p>
              <span className="mt-auto flex items-center gap-1 pt-6 peso-titulo text-primary">
                {secao ? (
                  <>
                    Acessar <ArrowRight aria-hidden className="size-icone-sm" />
                  </>
                ) : (
                  <Selo>Em preparação</Selo>
                )}
              </span>
            </>
          );
          if (!secao)
            return (
              <div key={title} className={cartao} aria-disabled>
                {corpo}
              </div>
            );
          if (secao.startsWith("#"))
            return (
              <a key={title} href={secao} className={cartao}>
                {corpo}
              </a>
            );
          return (
            <Link
              key={title}
              to="/$modulo/$secao"
              params={{ modulo: "producao", secao }}
              className={cartao}
            >
              {corpo}
            </Link>
          );
        })}
      </div>

      <section id="ordens" className="flex flex-col gap-1" aria-label="Ordens de Produção">
        <h2 className="texto-h2">Ordens de Produção</h2>
        <p className="mb-3 text-muted-foreground">
          Cada linha é um produto / Guia O.P. Expanda para ver subelementos e arquivos.
        </p>
        <OrdensProducaoList />
      </section>
    </Pagina>
  );
}
