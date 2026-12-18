import { describe, expect, test } from "vitest";
import { corpoGravacao, mapearAutomatico, montarRegistros, resolverAlvo } from "./importacao";

describe("importação de clientes", () => {
  test("mapeia colunas pelos apelidos, sem repetir destino", () => {
    expect(
      mapearAutomatico(["Código Cliente", "Razão Social", "CNPJ", "E-mail", "Negociante", "Nome"]),
    ).toEqual({
      "Código Cliente": "codigo",
      "Razão Social": "razao_social",
      CNPJ: "documento",
      "E-mail": "emails",
      Negociante: "negociante",
    });
  });

  test("limpa vazios, separa negociante e deduplica pelo código", () => {
    const mapa = {
      cod: "codigo",
      razao: "razao_social",
      cnpj: "documento",
      neg: "negociante",
      fat: "faturamento",
    };
    const regs = montarRegistros(
      [
        {
          cod: "cli-0001",
          razao: "ACME",
          cnpj: "06.037.783/0001-64",
          neg: "FORMA PACK (GIBA)",
          fat: "Romaneio",
        },
        { cod: "CLI-0001", razao: "ACME LTDA", cnpj: "nan", neg: "", fat: "" },
        { cod: "", razao: "", cnpj: "", neg: "", fat: "" },
      ],
      mapa,
    );
    expect(regs).toHaveLength(1);
    expect(regs[0]).toMatchObject({
      codigo: "CLI-0001",
      razao_social: "ACME LTDA",
      empresa: null,
      arquivado: false,
    });
  });

  test("resolve por código, depois CNPJ, depois id", () => {
    const existentes = [
      { id: "a", codigo: "CLI-0001", documento: "06037783000164" },
      { id: "b", codigo: "CLI-0002", documento: null },
    ];
    expect(resolverAlvo({ razao_social: "x", codigo: "CLI-0002" }, existentes)?.id).toBe("b");
    expect(resolverAlvo({ razao_social: "x", documento: "06037783000164" }, existentes)?.id).toBe(
      "a",
    );
    expect(resolverAlvo({ razao_social: "x", codigo: "CLI-9999" }, existentes)).toBeNull();
  });

  test("não apaga CNPJ existente quando a planilha não traz", () => {
    const alvo = { id: "a", codigo: "CLI-0001", documento: "06037783000164" };
    expect(
      corpoGravacao({ razao_social: "x", documento: null, tipo_documento: null }, alvo),
    ).toEqual({ razao_social: "x" });
    expect(corpoGravacao({ razao_social: "Nova", documento: null }, null)).toEqual({
      razao_social: "Nova",
      documento: null,
      nome_fantasia: "Nova",
    });
  });
});
