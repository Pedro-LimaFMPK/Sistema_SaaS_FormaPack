/**
 * Conferência da chave das APIs públicas (robôs de notas).
 * No S2 a API de faturamento aceitava uma chave escrita no código quando a
 * variável faltava; aqui a variável é obrigatória e a comparação é em tempo
 * constante (os dois lados passam por SHA-256, então o tamanho não vaza).
 */
export type ResultadoChave = "ok" | "invalida" | "sem-configuracao";

async function digest(texto: string): Promise<Uint8Array> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return new Uint8Array(buf);
}

/** Compara em tempo constante; vazio nunca confere. */
export async function chavesIguais(fornecida: string, esperada: string): Promise<boolean> {
  const [a, b] = await Promise.all([digest(fornecida), digest(esperada)]);
  let diferenca = fornecida.length === 0 ? 1 : 0;
  for (let i = 0; i < a.length; i += 1) diferenca |= a[i]! ^ b[i]!;
  return diferenca === 0;
}

/** Lê a variável de ambiente `nomeVariavel` e confere a chave recebida. */
export async function conferirChave(
  fornecida: string | null | undefined,
  nomeVariavel: string,
): Promise<ResultadoChave> {
  const esperada = process.env[nomeVariavel];
  if (!esperada) return "sem-configuracao";
  return (await chavesIguais(fornecida ?? "", esperada)) ? "ok" : "invalida";
}
