/** Entrada (sinal) do pedido: valor = subtotal sem IPI × %/100; saldo = total com IPI − entrada. Vazio/0 → null. */
export function calcEntrada(subtotalSemIpi: number, totalComIpi: number, percentual: number | string | null | undefined) {
  const pct = Number(percentual);
  if (!Number.isFinite(pct) || pct <= 0) return { percentualEntrada: null, valorEntrada: null, saldoRestante: null };
  const valorEntrada = Math.round(subtotalSemIpi * (pct / 100) * 100) / 100;
  return { percentualEntrada: pct, valorEntrada, saldoRestante: Math.round((totalComIpi - valorEntrada) * 100) / 100 };
}
