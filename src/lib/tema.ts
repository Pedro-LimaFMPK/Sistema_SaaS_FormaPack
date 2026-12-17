import { useCallback, useSyncExternalStore } from "react";

export type Tema = "claro" | "escuro";
const CHAVE = "fp-tema";

/**
 * Script que roda antes da pintura, para não piscar o tema errado.
 * O terminal de chão de fábrica ignora o tema (sempre claro, D-018).
 */
export const SCRIPT_TEMA = `try{if(localStorage.getItem("${CHAVE}")==="escuro"&&!location.pathname.startsWith("/terminal"))document.documentElement.classList.add("dark")}catch(e){}`;

function ler(): Tema {
  return document.documentElement.classList.contains("dark") ? "escuro" : "claro";
}

const ouvintes = new Set<() => void>();
function assinar(cb: () => void) {
  ouvintes.add(cb);
  return () => ouvintes.delete(cb);
}

export function aplicarTema(tema: Tema, salvar = true) {
  document.documentElement.classList.toggle("dark", tema === "escuro");
  if (salvar) localStorage.setItem(CHAVE, tema);
  ouvintes.forEach((cb) => cb());
}

export function temaSalvo(): Tema {
  try {
    return localStorage.getItem(CHAVE) === "escuro" ? "escuro" : "claro";
  } catch {
    return "claro";
  }
}

export function useTema() {
  const tema = useSyncExternalStore(assinar, ler, () => "claro" as Tema);
  const alternar = useCallback(() => aplicarTema(tema === "escuro" ? "claro" : "escuro"), [tema]);
  return { tema, alternar };
}
