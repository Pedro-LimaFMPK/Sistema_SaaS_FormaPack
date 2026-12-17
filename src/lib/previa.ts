/**
 * Modo prévia: só no `npm run dev`, com VITE_MODO_PREVIA=1 no .env.local.
 * Mostra as telas sem um projeto Supabase configurado (acesso de administrador
 * fictício e cadastros lidos dos CSVs de docs/dados/seeds). Em build de
 * produção `import.meta.env.DEV` é falso e todo este caminho é removido.
 */
export const MODO_PREVIA = import.meta.env.DEV && import.meta.env.VITE_MODO_PREVIA === "1";

const CHAVE = "fp-previa-sessao";

export function previaLogada(): boolean {
  return MODO_PREVIA && typeof window !== "undefined" && sessionStorage.getItem(CHAVE) === "1";
}

export function previaEntrar(): void {
  sessionStorage.setItem(CHAVE, "1");
}

export function previaSair(): void {
  sessionStorage.removeItem(CHAVE);
}
