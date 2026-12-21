import { describe, expect, it } from "vitest";
import { MAX_ITENS, tokenValido, validarCorpo } from "./solicitacoes-api";

describe("token da API de solicitações", () => {
  it("sem token configurado, recusa tudo", () => {
    expect(tokenValido(undefined, "qualquer")).toBe(false);
    expect(tokenValido("", "")).toBe(false);
  });
  it("aceita só o token exato", () => {
    expect(tokenValido("segredo-123", "segredo-123")).toBe(true);
    expect(tokenValido("segredo-123", "segredo-124")).toBe(false);
    expect(tokenValido("segredo-123", "segredo-1234")).toBe(false);
    expect(tokenValido("segredo-123", null)).toBe(false);
  });
});

describe("corpo da API de solicitações", () => {
  it("objeto único vira uma linha com status padrão", () => {
    const r = validarCorpo({ client_name: "Acme", volumes: 3 });
    expect(r).toMatchObject({
      ok: true,
      linhas: [{ client_name: "Acme", volumes: 3, status: "Previsão PCP" }],
    });
  });
  it("lote em items e status antigo normalizado", () => {
    const r = validarCorpo({
      items: [{ client_name: "A", status: "Em Trânsito" }, { client_name: "B" }],
    });
    expect(r.ok && r.linhas.map((l) => l.status)).toEqual(["Em Rota", "Previsão PCP"]);
  });
  it("aponta os erros por caminho", () => {
    const r = validarCorpo({
      items: [{ client_name: "" }, { client_name: "B", volumes: 1.5, city: 3 }],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.problemas.map((p) => p.path.join("."))).toEqual([
        "items.0.client_name",
        "items.1.city",
        "items.1.volumes",
      ]);
    }
  });
  it("recusa lista vazia, grande demais ou corpo inválido", () => {
    expect(validarCorpo({ items: [] }).ok).toBe(false);
    expect(
      validarCorpo({ items: Array.from({ length: MAX_ITENS + 1 }, () => ({ client_name: "x" })) })
        .ok,
    ).toBe(false);
    expect(validarCorpo(null).ok).toBe(false);
    expect(validarCorpo([{ client_name: "x" }]).ok).toBe(false);
  });
});
