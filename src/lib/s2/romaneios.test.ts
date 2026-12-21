import { describe, expect, it } from "vitest";
import {
  agruparRomaneiosPorCliente,
  compararRomaneiosRecentes,
  filtrarRomaneios,
  filtrarRomaneiosPorStatus,
  type RomaneioAgrupavel,
} from "./romaneios";

function makeRomaneio(overrides: Partial<RomaneioAgrupavel> = {}): RomaneioAgrupavel {
  return {
    id: "1",
    number: "ROM-001",
    issue_date: "2026-12-01",
    receiver_name: "LUMIX INDUSTRIA LTDA",
    receiver_cnpj: "12.345.678/0001-90",
    invoice_number: "10482",
    invoices: [{ type: "Venda", number: "10482" }],
    issuer_name: "FORMA PACK",
    status: "Pendente Assinatura",
    ...overrides,
  };
}

describe("organização dos romaneios por cliente", () => {
  it("reúne na mesma pasta nomes com diferenças de maiúsculas, acentos e espaços", () => {
    const pastas = agruparRomaneiosPorCliente([
      makeRomaneio({ id: "1", receiver_name: "LUMIX  INDUSTRIA LTDA" }),
      makeRomaneio({ id: "2", receiver_name: "  lumix industria ltda " }),
      makeRomaneio({ id: "3", receiver_name: "AÇÚCAR  DOCE", number: "ROM-003" }),
      makeRomaneio({ id: "4", receiver_name: "acucar doce", number: "ROM-004" }),
    ]);

    expect(pastas).toHaveLength(2);
    expect(pastas.find((pasta) => pasta.key === "lumix industria ltda")?.romaneios).toHaveLength(2);
    expect(pastas.find((pasta) => pasta.key === "acucar doce")?.romaneios).toHaveLength(2);
  });

  it("filtra por cliente, número do romaneio, NF principal e NF adicional", () => {
    const romaneios = [
      makeRomaneio(),
      makeRomaneio({
        id: "2",
        number: "ROM-032",
        receiver_name: "OUTRO CLIENTE",
        invoice_number: "10484",
        invoices: [
          { type: "Venda", number: "10484" },
          { type: "Remessa", number: "99881" },
        ],
      }),
    ];

    expect(filtrarRomaneios(romaneios, "lumix").map((r) => r.id)).toEqual(["1"]);
    expect(filtrarRomaneios(romaneios, "rom-032").map((r) => r.id)).toEqual(["2"]);
    expect(filtrarRomaneios(romaneios, "10482").map((r) => r.id)).toEqual(["1"]);
    expect(filtrarRomaneios(romaneios, "99881").map((r) => r.id)).toEqual(["2"]);
    expect(filtrarRomaneios(romaneios, "cliente inexistente")).toEqual([]);
  });

  it("filtra todos, pendentes e concluídos sem alterar os registros", () => {
    const romaneios = [
      makeRomaneio({ id: "1", status: "Pendente Assinatura" }),
      makeRomaneio({ id: "2", status: "Concluído" }),
    ];

    expect(filtrarRomaneiosPorStatus(romaneios, "todos")).toHaveLength(2);
    expect(filtrarRomaneiosPorStatus(romaneios, "pendentes").map((r) => r.id)).toEqual(["1"]);
    expect(filtrarRomaneiosPorStatus(romaneios, "concluidos").map((r) => r.id)).toEqual(["2"]);
    expect(romaneios.map((r) => r.status)).toEqual(["Pendente Assinatura", "Concluído"]);
  });

  it("ordena cada pasta do romaneio mais recente para o mais antigo", () => {
    const romaneios = [
      makeRomaneio({ id: "1", number: "ROM-009", issue_date: "2026-11-30" }),
      makeRomaneio({ id: "2", number: "ROM-010", issue_date: "2026-12-01" }),
      makeRomaneio({ id: "3", number: "ROM-011", issue_date: "2026-12-01" }),
    ];
    const [pasta] = agruparRomaneiosPorCliente(romaneios);

    expect(pasta?.romaneios.map((r) => r.number)).toEqual(["ROM-011", "ROM-010", "ROM-009"]);
    expect([...romaneios].sort(compararRomaneiosRecentes)[0]?.id).toBe("3");
  });
});
