import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/s2/db", () => ({ db: () => ({}) }));

import {
  bancosSelecionaveis,
  contarUsoPorBanco,
  isNomeBancoDuplicado,
  matchesBancoFilter,
  type Banco,
} from "./bancos";

const banco = (id: string, nome: string, ativo = true): Banco => ({
  id,
  nome,
  ativo,
  created_at: "2026-01-01T00:00:00Z",
});

describe("bank registration", () => {
  const bancos = [banco("1", "Itaú"), banco("2", "New Trade")];

  it("blocks duplicated names regardless of case, accents and spaces", () => {
    expect(isNomeBancoDuplicado("itau", bancos)).toBe(true);
    expect(isNomeBancoDuplicado("  NEW   TRADE ", bancos)).toBe(true);
    expect(isNomeBancoDuplicado("Bradesco", bancos)).toBe(false);
  });

  it("offers active banks plus the inactive one already on the invoice", () => {
    const lista = [banco("1", "Olam"), banco("2", "Asaas", false)];
    expect(bancosSelecionaveis(lista, null).map((b) => b.id)).toEqual(["1"]);
    expect(bancosSelecionaveis(lista, "2").map((b) => b.id)).toEqual(["1", "2"]);
  });

  it("counts invoices per bank so a bank in use cannot be deleted", () => {
    expect(contarUsoPorBanco([{ banco_id: "1" }, { banco_id: "1" }, { banco_id: null }])).toEqual({
      "1": 2,
    });
  });

  it("filters invoices by bank, without bank or all", () => {
    expect(matchesBancoFilter({ banco_id: "1" }, "todos")).toBe(true);
    expect(matchesBancoFilter({ banco_id: null }, "sem")).toBe(true);
    expect(matchesBancoFilter({ banco_id: "1" }, "sem")).toBe(false);
    expect(matchesBancoFilter({ banco_id: "1" }, "1")).toBe(true);
    expect(matchesBancoFilter({ banco_id: "2" }, "1")).toBe(false);
  });
});
