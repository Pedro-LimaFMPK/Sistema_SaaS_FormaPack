import type { ComponentType } from "react";
import type { Modulo, ModuloSlug, Secao } from "@/lib/modulos";

/**
 * Registro das telas portadas dos legados. Cada módulo tem a sua pasta
 * (`src/telas/<modulo>/`) com um ou mais arquivos `*.registro.ts` que exportam
 * `default` com as telas por seção — use `lazy()` para cada tela, para o código
 * só carregar quando abrir. Vários arquivos do mesmo módulo são somados.
 *
 * - `secoes[slug]` substitui o frame "Em construção" de `/<modulo>/<slug>`.
 * - `detalhes[slug]` atende `/<modulo>/<slug>/<id>` (ex.: uma S.O.D. aberta).
 *
 * A tela desenha a própria página (use `<Pagina>`), recebendo módulo e seção.
 * O acesso ao módulo já foi conferido pela rota (ExigeModulo).
 */
export type PropsTela = { modulo: Modulo; secao: Secao };
export type PropsDetalhe = PropsTela & { id: string };

export type RegistroModulo = {
  secoes?: Record<string, ComponentType<PropsTela>>;
  detalhes?: Record<string, ComponentType<PropsDetalhe>>;
};

const arquivos = import.meta.glob<{ default: RegistroModulo }>("./*/*.registro.ts", {
  eager: true,
});

const porModulo = new Map<string, Required<RegistroModulo>>();
for (const [caminho, mod] of Object.entries(arquivos)) {
  const modulo = caminho.split("/")[1]!;
  const atual = porModulo.get(modulo) ?? { secoes: {}, detalhes: {} };
  Object.assign(atual.secoes, mod.default.secoes);
  Object.assign(atual.detalhes, mod.default.detalhes);
  porModulo.set(modulo, atual);
}

function registroDe(modulo: ModuloSlug): RegistroModulo | undefined {
  return porModulo.get(modulo);
}

export function telaDaSecao(modulo: ModuloSlug, secao: string) {
  return registroDe(modulo)?.secoes?.[secao];
}

export function telaDeDetalhe(modulo: ModuloSlug, secao: string) {
  return registroDe(modulo)?.detalhes?.[secao];
}
