import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (config: unknown) => config,
}));
const from = vi.fn();
vi.mock("@/lib/supabase/admin.server", () => ({ supabaseAdmin: { from } }));

import { chavesIguais, conferirChave } from "@/lib/s2/chave-api";
import { Route as RotaFaturamento } from "@/routes/api/public/receber-nota-fiscal";
import { Route as RotaNotas } from "@/routes/api/public/notas-fiscais";

type Rota = { server: { handlers: { POST: (a: { request: Request }) => Promise<Response> } } };

function post(rota: unknown, headers: Record<string, string>) {
  return (rota as Rota).server.handlers.POST({
    request: new Request("https://example.test/api", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ numero_nf: "1", tipo_nota: "Produto", cnpj_emissor: "1" }),
    }),
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  from.mockReset();
});

describe("chave das APIs públicas (defeito do S2 corrigido)", () => {
  it("compara chaves iguais e diferentes, e nunca aceita vazio", async () => {
    expect(await chavesIguais("abc", "abc")).toBe(true);
    expect(await chavesIguais("abc", "abd")).toBe(false);
    expect(await chavesIguais("abc", "abcd")).toBe(false);
    expect(await chavesIguais("", "")).toBe(false);
  });

  it("sem a variável de ambiente nada é aceito", async () => {
    vi.stubEnv("FATURAMENTO_API_KEY", "");
    expect(await conferirChave("qualquer", "FATURAMENTO_API_KEY")).toBe("sem-configuracao");
  });

  it("recusa a chave que o S2 tinha escrita no código, mesmo sem a variável", async () => {
    vi.stubEnv("FATURAMENTO_API_KEY", "");
    const r = await post(RotaFaturamento, { "x-api-key": "formapack-faturamento-2026" });
    expect(r.status).toBe(503);
    expect(from).not.toHaveBeenCalled();
  });

  it("recusa chave errada com 401 sem tocar no banco", async () => {
    vi.stubEnv("FATURAMENTO_API_KEY", "chave-certa");
    const r = await post(RotaFaturamento, { "x-api-key": "chave-errada" });
    expect(r.status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });

  it("a API de notas da logística também exige o token configurado", async () => {
    vi.stubEnv("APPS_SCRIPT_API_TOKEN", "");
    expect((await post(RotaNotas, { "x-api-token": "x" })).status).toBe(503);
    vi.stubEnv("APPS_SCRIPT_API_TOKEN", "token");
    expect((await post(RotaNotas, { "x-api-token": "outro" })).status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });
});
