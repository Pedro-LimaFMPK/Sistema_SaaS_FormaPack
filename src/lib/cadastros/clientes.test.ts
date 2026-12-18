import { describe, expect, test } from "vitest";
import {
  diasDaCondicao,
  formatarDocumento,
  interpretarFaturamento,
  lerDocumento,
  separarEmails,
  separarNegociante,
} from "./clientes";

describe("clientes", () => {
  test("e-mails separados por ; , e espaços, sem repetir", () => {
    expect(separarEmails("a@x.com; B@x.com, a@x.com\nc@y.com nada")).toEqual([
      "a@x.com",
      "b@x.com",
      "c@y.com",
    ]);
  });
  test("condição de pagamento simples vira dias", () => {
    expect(diasDaCondicao("28/35/45")).toEqual([28, 35, 45]);
    expect(diasDaCondicao("À vista")).toEqual([0]);
    expect(diasDaCondicao("28 dias")).toEqual([28]);
    expect(diasDaCondicao("50% entrada + 30")).toBeNull();
  });
  test("documento aceita CNPJ e CPF com pontuação", () => {
    expect(lerDocumento("06.037.783/0001-64")).toEqual({
      ok: true,
      documento: "06037783000164",
      tipo: "cnpj",
    });
    expect(lerDocumento("123.456.789-09")).toEqual({
      ok: true,
      documento: "12345678909",
      tipo: "cpf",
    });
    expect(lerDocumento("")).toEqual({ ok: true, documento: null, tipo: null });
    expect(lerDocumento("123").ok).toBe(false);
    expect(formatarDocumento("06037783000164")).toBe("06.037.783/0001-64");
  });
  test("faturamento livre do S1", () => {
    expect(interpretarFaturamento("Romaneio")).toBe("romaneio");
    expect(interpretarFaturamento("Nota de venda")).toBe("nota_venda");
    expect(interpretarFaturamento("Lucro presumido")).toBeNull();
  });
  test("negociante do S1 vira empresa, representante e vendedor (D-011)", () => {
    expect(separarNegociante("FORMA PACK (GIBA)")).toEqual({
      empresa: "Formapack",
      representante: null,
      vendedor: "Giba",
    });
    expect(separarNegociante("CUBO IN BOX")).toEqual({
      empresa: "Cubo In Box",
      representante: null,
      vendedor: null,
    });
    expect(separarNegociante("EMBALAÊ")).toEqual({
      empresa: null,
      representante: "Embalaê",
      vendedor: null,
    });
    expect(separarNegociante("DOMENICO")).toEqual({
      empresa: null,
      representante: null,
      vendedor: "Domenico",
    });
  });
});
