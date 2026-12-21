import { describe, expect, it } from "vitest";
import { MODULOS } from "@/lib/modulos";
import {
  descreverDispositivo,
  erroAlteracaoPropria,
  modulosDoSetor,
  regrasSenha,
  senhaValida,
  slugify,
  traduzErroAuth,
  validarUsuario,
} from "./configuracoes";

describe("senha (regras do S2)", () => {
  it("exige tamanho, maiúscula, especial e não conter nome/e-mail", () => {
    expect(senhaValida("Forte@2026", "Maria", "maria@x.com")).toBe(true);
    expect(senhaValida("fraca@2026", "Maria", "maria@x.com")).toBe(false);
    expect(senhaValida("Maria@2026", "Maria", "m@x.com")).toBe(false);
    expect(senhaValida("Joao.silva@1", "Ana", "joao.silva@x.com")).toBe(false);
    expect(regrasSenha("", "", "").every((r) => !r.ok)).toBe(true);
  });
});

describe("utilitários", () => {
  it("slug do setor", () => {
    expect(slugify("  Pré-Impressão & Arte ")).toBe("pre-impressao-arte");
  });
  it("dispositivo pelo user agent", () => {
    expect(
      descreverDispositivo(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
      ),
    ).toBe("Chrome · Windows");
    expect(descreverDispositivo(null)).toBeNull();
  });
  it("traduz erros do Auth", () => {
    expect(traduzErroAuth("User already registered")).toBe("Já existe um usuário com este e-mail.");
    expect(traduzErroAuth("boom")).toBe("Não foi possível concluir a operação. Tente novamente.");
  });
  it("módulos padrão do setor", () => {
    const sm = [
      { setor_id: "a", modulo_slug: "expedicao" },
      { setor_id: "b", modulo_slug: "compras" },
    ];
    expect(modulosDoSetor("a", sm)).toEqual(["expedicao"]);
    expect(modulosDoSetor(null, sm)).toEqual([]);
  });
});

describe("alteração da própria conta (defeito do S2 corrigido)", () => {
  const atual = { setorId: "s1", modulos: null, papeis: ["admin" as const, "usuario" as const] };
  it("outro usuário pode ser alterado", () => {
    expect(
      erroAlteracaoPropria(
        "eu",
        { userId: "outro", nome: "", setorId: "s2", modulos: ["compras"], papeis: ["usuario"] },
        atual,
      ),
    ).toBeNull();
  });
  it("na própria conta só o nome muda", () => {
    const base = {
      userId: "eu",
      nome: "Novo nome",
      setorId: "s1",
      modulos: null,
      papeis: ["usuario" as const, "admin" as const],
    };
    expect(erroAlteracaoPropria("eu", base, atual)).toBeNull();
    expect(erroAlteracaoPropria("eu", { ...base, setorId: "s2" }, atual)).toMatch(/próprio setor/);
    expect(erroAlteracaoPropria("eu", { ...base, modulos: ["compras"] }, atual)).not.toBeNull();
    expect(erroAlteracaoPropria("eu", { ...base, papeis: ["usuario"] }, atual)).not.toBeNull();
  });
});

describe("validação do usuário", () => {
  const modulosValidos = MODULOS.map((m) => m.slug);
  it("e-mail, papéis e módulos", () => {
    expect(
      validarUsuario({ email: "x", papeis: ["usuario"], modulos: null, modulosValidos }),
    ).toMatch(/e-mail/);
    expect(validarUsuario({ email: "a@b.co", papeis: [], modulos: null, modulosValidos })).toMatch(
      /papel/,
    );
    expect(
      validarUsuario({ email: "a@b.co", papeis: ["root"], modulos: null, modulosValidos }),
    ).toBe("Papel inválido.");
    expect(validarUsuario({ papeis: ["gestor"], modulos: ["hub"], modulosValidos })).toBe(
      "Módulo inválido.",
    );
    expect(
      validarUsuario({ papeis: ["gestor"], modulos: ["expedicao"], modulosValidos }),
    ).toBeNull();
  });
  it("seções novas da Frente E existem no mapa de módulos", () => {
    const secoes = (m: string) =>
      MODULOS.find((x) => x.slug === m)?.secoes.map((s) => s.slug) ?? [];
    expect(secoes("expedicao")).toEqual(
      expect.arrayContaining(["entregas", "rotas", "motorista", "assinados"]),
    );
    expect(secoes("comercial")).toContain("previsao-entrega");
    expect(modulosValidos).not.toContain("dashboard");
  });
});
