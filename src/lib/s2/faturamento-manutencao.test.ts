import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/s2/db", () => ({ db: () => ({}) }));

import { isClienteSemNome } from "./faturamento";
import {
  agruparNotasDuplicadas,
  agruparNotasSemNome,
  cnpjClienteDaNota,
  consultarRazaoSocial,
  montarUnificacaoNota,
} from "./faturamento-manutencao";
import { montarAtualizacaoNotaReenviada } from "./faturamento-reenvio";

const nota = (over: Record<string, unknown>) => ({
  id: "a",
  numero_nf: "1498",
  tipo_nota: "Produto",
  cnpj_emissor: "06037783000164",
  empresa_emissora: "FORMA PACK",
  status_nota: "Autorizada",
  banco_id: null as string | null,
  criado_em: "2026-01-01T00:00:00Z",
  cliente_nome: null as string | null,
  cliente_cnpj: null as string | null,
  ...over,
});

describe("cliente sem nome", () => {
  it("considera vazio ou iniciado por TOMADOR CNPJ", () => {
    expect(isClienteSemNome(null)).toBe(true);
    expect(isClienteSemNome("  ")).toBe(true);
    expect(isClienteSemNome("TOMADOR CNPJ/CPF 66.385.837/0001-04")).toBe(true);
    expect(isClienteSemNome("tomador cnpj 123")).toBe(true);
    expect(isClienteSemNome("ACME LTDA")).toBe(false);
  });

  it("lê o CNPJ do campo ou do próprio nome provisório", () => {
    expect(cnpjClienteDaNota({ cliente_nome: null, cliente_cnpj: "66.385.837/0001-04" })).toBe(
      "66385837000104",
    );
    expect(
      cnpjClienteDaNota({
        cliente_nome: "TOMADOR CNPJ/CPF 66.385.837/0001-04",
        cliente_cnpj: null,
      }),
    ).toBe("66385837000104");
    expect(
      cnpjClienteDaNota({ cliente_nome: "TOMADOR CNPJ/CPF 123.456.789-09", cliente_cnpj: null }),
    ).toBeNull();
  });

  it("agrupa por CNPJ único apenas as notas sem nome", () => {
    const r = agruparNotasSemNome([
      nota({
        id: "1",
        cliente_nome: "TOMADOR CNPJ/CPF 66.385.837/0001-04",
        cliente_cnpj: "66.385.837/0001-04",
      }),
      nota({ id: "2", cliente_nome: "", cliente_cnpj: "66385837000104" }),
      nota({ id: "3", cliente_nome: "ACME LTDA", cliente_cnpj: "66385837000104" }),
      nota({ id: "4", cliente_nome: null, cliente_cnpj: null }),
    ]);
    expect(r.total).toBe(3);
    expect(r.semCnpj).toBe(1);
    expect(Array.from(r.porCnpj.entries())).toEqual([["66385837000104", ["1", "2"]]]);
  });
});

describe("reenvio: nome do cliente", () => {
  it("substitui o nome provisório ou vazio pelo nome recebido", () => {
    expect(
      montarAtualizacaoNotaReenviada(
        { cliente_nome: "TOMADOR CNPJ/CPF 66.385.837/0001-04" },
        { cliente_nome: "ACME LTDA" },
      ),
    ).toEqual({ cliente_nome: "ACME LTDA" });
    expect(
      montarAtualizacaoNotaReenviada({ cliente_nome: null }, { cliente_nome: "ACME LTDA" }),
    ).toEqual({
      cliente_nome: "ACME LTDA",
    });
  });

  it("mantém um nome real já gravado", () => {
    expect(
      montarAtualizacaoNotaReenviada({ cliente_nome: "ACME LTDA" }, { cliente_nome: "OUTRO NOME" }),
    ).toEqual({});
  });

  it.each([null, "", "  ", "TOMADOR CNPJ 1"])(
    "não substitui o nome salvo %s por outro nome provisório",
    (cliente_nome) => {
      expect(
        montarAtualizacaoNotaReenviada(
          { cliente_nome },
          { cliente_nome: "  tomador cnpj/CPF 66.385.837/0001-04  " },
        ),
      ).toEqual({});
    },
  );

  it("corrige o nome provisório mesmo em nota cancelada, sem reativá-la", () => {
    expect(
      montarAtualizacaoNotaReenviada(
        { status_nota: "Cancelada", cliente_nome: "TOMADOR CNPJ 1" },
        { cliente_nome: "ACME LTDA", status_nota: "Autorizada", valor_total_nf: 10 },
      ),
    ).toEqual({ cliente_nome: "ACME LTDA" });
  });
});

describe("unificação de duplicadas", () => {
  it("une 0001498 e 1498 da mesma emissora e mantém a que tem banco", () => {
    const grupos = agruparNotasDuplicadas([
      nota({ id: "velha", numero_nf: "0001498" }),
      nota({
        id: "com-banco",
        numero_nf: "1498",
        banco_id: "b1",
        criado_em: "2026-02-01T00:00:00Z",
        cnpj_emissor: "06.037.783/0001-64",
      }),
    ]);
    expect(grupos.map((g) => g.map((n) => n.id))).toEqual([["com-banco", "velha"]]);
  });

  it("não une o mesmo número de emissoras diferentes", () => {
    expect(
      agruparNotasDuplicadas([
        nota({ id: "1", numero_nf: "0001498" }),
        nota({
          id: "2",
          numero_nf: "1498",
          cnpj_emissor: "51960832000190",
          empresa_emissora: "EAT BOX",
        }),
      ]),
    ).toEqual([]);
  });

  it("mantém a cancelada quando uma das duplicadas está cancelada", () => {
    const grupos = agruparNotasDuplicadas([
      nota({ id: "ativa", banco_id: "b1" }),
      nota({ id: "cancelada", numero_nf: "01498", status_nota: "Cancelada" }),
    ]);
    expect(grupos[0]?.[0]?.id).toBe("cancelada");
  });

  it("completa só o que falta na nota mantida", () => {
    const patch = montarUnificacaoNota(
      {
        id: "a",
        banco_id: "b1",
        pdf_path: null,
        cliente_nome: "TOMADOR CNPJ 1",
        valor_total_nf: 100,
        numero_nf: "1498",
      },
      [
        {
          id: "b",
          banco_id: "b2",
          pdf_path: "1498/x.pdf",
          cliente_nome: "ACME LTDA",
          valor_total_nf: 999,
          numero_nf: "0001498",
          chave_acesso: "123",
        },
      ],
    );
    expect(patch).toEqual({
      pdf_path: "1498/x.pdf",
      cliente_nome: "ACME LTDA",
      chave_acesso: "123",
    });
  });
});

describe("consulta de Razão Social", () => {
  it("devolve a razão social e tenta de novo após bloqueio temporário", async () => {
    const buscar = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockResolvedValueOnce(Response.json({ razao_social: " ACME LTDA " }));
    const esperar = vi.fn().mockResolvedValue(undefined);
    expect(await consultarRazaoSocial("66385837000104", buscar, esperar)).toBe("ACME LTDA");
    expect(buscar).toHaveBeenCalledWith("https://brasilapi.com.br/api/cnpj/v1/66385837000104");
    expect(esperar).toHaveBeenCalledTimes(1);
  });

  it("devolve nulo para CNPJ não encontrado", async () => {
    const buscar = vi.fn().mockResolvedValue(new Response("{}", { status: 404 }));
    expect(await consultarRazaoSocial("00000000000000", buscar)).toBeNull();
  });
});
