import type { RequestItem } from "@/lib/s1/requests";

/** Itens sem Quantidade confirmada (> 0): bloqueiam salvar e exportar o pedido. */
export function itensSemQuantidade(items: RequestItem[]): string[] {
  return items.flatMap((item, index) =>
    typeof item.quantidadeConfirmada !== "number" || item.quantidadeConfirmada <= 0
      ? [
          `Item #${index + 1} (${item.nomeProduto?.trim() || item.codigoItem?.trim() || "sem nome"})`,
        ]
      : [],
  );
}
