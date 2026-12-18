import type { Romaneio } from "./gestao";

export type RomaneioAgrupavel = Pick<
  Romaneio,
  | "id"
  | "number"
  | "issue_date"
  | "receiver_name"
  | "receiver_cnpj"
  | "invoice_number"
  | "invoices"
  | "issuer_name"
  | "status"
>;

export type PastaCliente<T extends RomaneioAgrupavel = Romaneio> = {
  key: string;
  nome: string;
  romaneios: T[];
};

/** Normaliza o cliente para reunir variações de caixa, acentos e espaços. */
export function normalizarNomeCliente(value: string | null | undefined) {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase("pt-BR")
    .replace(/\s+/g, " ");
}

/** Busca simultânea por cliente/CNPJ, número do romaneio e qualquer NF vinculada. */
export function filtrarRomaneios<T extends RomaneioAgrupavel>(romaneios: T[], busca: string) {
  const termos = normalizarNomeCliente(busca).split(" ").filter(Boolean);
  if (!termos.length) return romaneios;

  return romaneios.filter((romaneio) => {
    const nfs = [
      romaneio.invoice_number,
      ...(romaneio.invoices ?? []).flatMap((nf) => [nf.number, nf.type]),
    ];
    const texto = normalizarNomeCliente(
      [
        romaneio.receiver_name,
        romaneio.receiver_cnpj,
        romaneio.number,
        romaneio.issuer_name,
        ...nfs,
      ]
        .filter(Boolean)
        .join(" "),
    );
    return termos.every((termo) => texto.includes(termo));
  });
}

export type FiltroStatusRomaneio = "todos" | "pendentes" | "concluidos";

/** Aplica o filtro rápido sem modificar o status salvo no banco. */
export function filtrarRomaneiosPorStatus<T extends Pick<RomaneioAgrupavel, "status">>(
  romaneios: T[],
  filtro: FiltroStatusRomaneio,
) {
  if (filtro === "todos") return romaneios;
  return romaneios.filter((romaneio) =>
    filtro === "concluidos" ? romaneio.status === "Concluído" : romaneio.status !== "Concluído",
  );
}

/** Ordena pela emissão mais recente e, na mesma data, pelo maior número do romaneio. */
export function compararRomaneiosRecentes(a: RomaneioAgrupavel, b: RomaneioAgrupavel) {
  return (
    b.issue_date.localeCompare(a.issue_date) ||
    b.number.localeCompare(a.number, "pt-BR", { numeric: true }) ||
    a.id.localeCompare(b.id)
  );
}

/** Cria as pastas sem alterar os objetos reais dos romaneios. */
export function agruparRomaneiosPorCliente<T extends RomaneioAgrupavel>(
  romaneios: T[],
): PastaCliente<T>[] {
  const pastas = new Map<string, PastaCliente<T>>();

  for (const romaneio of romaneios) {
    const nome = romaneio.receiver_name.trim().replace(/\s+/g, " ") || "Cliente não informado";
    const key = normalizarNomeCliente(nome) || "cliente-nao-informado";
    const pasta = pastas.get(key) ?? { key, nome, romaneios: [] };
    pasta.romaneios.push(romaneio);
    pastas.set(key, pasta);
  }

  return [...pastas.values()]
    .map((pasta) => ({
      ...pasta,
      romaneios: [...pasta.romaneios].sort(compararRomaneiosRecentes),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}
