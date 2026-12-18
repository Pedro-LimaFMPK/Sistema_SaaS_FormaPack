export interface ItemConjugado { produto_nome: string; poses: number; tipo?: string }

export function posesDistribuidas(items: ItemConjugado[]): number {
  return items.reduce((sum, item) => sum + item.poses, 0);
}

export function validarConjugacao(items: ItemConjugado[], total: number | null): string | null {
  if (!total || !Number.isInteger(total) || total < 1) return "Cadastre o total de poses da faca no Catálogo de Facas.";
  if (items.length < 2) return "Adicione pelo menos dois produtos.";
  if (items.some((item) => !item.produto_nome.trim() || !Number.isInteger(item.poses) || item.poses < 1)) return "Informe os produtos e poses inteiras positivas.";
  if (posesDistribuidas(items) !== total) return "A soma das poses deve ser igual ao total da faca.";
  return null;
}

export function instrucaoConjugada(items: ItemConjugado[]): string {
  return `CONJUGADO - ${items.map((item) => `${item.poses}X ${item.produto_nome.trim().toUpperCase()}`).join(" / ")}`;
}

export function nomeConjugacao(items: ItemConjugado[]): string {
  return `F_${items.map((item) => item.produto_nome.trim().toUpperCase().replace(/\s+/g, "")).join("_")}`;
}