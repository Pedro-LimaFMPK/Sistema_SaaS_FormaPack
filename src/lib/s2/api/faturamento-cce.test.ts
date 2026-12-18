import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  insert: vi.fn(),
  eq: vi.fn(),
  filter: vi.fn(),
  select: vi.fn(),
  maybeSingle: vi.fn(),
  from: vi.fn(),
  storageUpload: vi.fn(),
  storageFrom: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (config: unknown) => config,
}));
vi.mock("@/lib/supabase/admin.server", () => ({
  supabaseAdmin: {
    from: mocks.from,
    storage: { from: mocks.storageFrom },
  },
}));

import { Route } from "@/routes/api/public/receber-nota-fiscal";

const endpoint = Route as unknown as {
  server: { handlers: { POST: (args: { request: Request }) => Promise<Response> } };
};

function postCce(body: unknown, key = "test-invoice-key") {
  return endpoint.server.handlers.POST({
    request: new Request("https://example.test/api/public/receber-nota-fiscal", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": key },
      body: JSON.stringify(body),
    }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("FATURAMENTO_API_KEY", "test-invoice-key");
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
  const chain = {
    update: mocks.update,
    insert: mocks.insert,
    eq: mocks.eq,
    filter: mocks.filter,
    select: mocks.select,
    maybeSingle: mocks.maybeSingle,
  };
  mocks.from.mockReturnValue(chain);
  mocks.update.mockReturnValue(chain);
  mocks.insert.mockReturnValue(chain);
  mocks.filter.mockResolvedValue({ data: [], error: null });
  mocks.maybeSingle.mockReset();
  mocks.eq.mockReturnValue(chain);
  mocks.select.mockReturnValue(chain);
  mocks.storageUpload.mockResolvedValue({ error: null });
  mocks.storageFrom.mockReturnValue({ upload: mocks.storageUpload });
});

describe("CARTA_CORRECAO no recebimento de notas", () => {
  it("vincula CC-e com upload de XML e PDF na nota original e promove Venda s/ Cobrança", async () => {
    // Stored with leading zeros; the CC-e arrives without them and must still find it.
    mocks.filter.mockResolvedValue({
      data: [
        {
          id: "nota-1",
          numero_nf: "0002050",
          chave_acesso: null,
          empresa_emissora: "EMISSORA TESTE",
          cnpj_emissor: "00000000000191",
          tipo_nota: "Produto",
          status_nota: "Autorizada",
          categoria_operacao: "Venda s/ Cobrança",
          cartas_correcao: [],
        },
      ],
      error: null,
    });
    mocks.maybeSingle.mockResolvedValueOnce({
      data: { id: "nota-1", numero_nf: "2050", categoria_operacao: "Venda / Faturamento" },
      error: null,
    });

    const response = await postCce({
      acao: "CARTA_CORRECAO",
      numero_nf: "2050",
      cnpj_emissor: "00000000000191",
      sequencia: 1,
      texto_correcao: "Correção de endereço de entrega para Rua Nova, 100.",
      protocolo: "135260000001234",
      data_evento: "2026-12-03T15:00:00-03:00",
      xml_conteudo: "<procEventoNFe><seq>1</seq></procEventoNFe>",
      pdf_base64: btoa("%PDF-1.4 fake"),
      promover_faturamento: true,
    });

    expect(response.status).toBe(200);
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.filter).toHaveBeenCalledWith("numero_nf", "match", "^\\s*0*2050\\s*$");
    expect(mocks.eq).toHaveBeenLastCalledWith("id", "nota-1");
    expect(mocks.storageUpload).toHaveBeenCalledTimes(2);
    const updateArg = mocks.update.mock.calls[0]?.[0] as {
      categoria_operacao?: string;
      cartas_correcao: Array<Record<string, unknown>>;
    };
    expect(updateArg.categoria_operacao).toBe("Venda / Faturamento");
    expect(updateArg.cartas_correcao).toHaveLength(1);
    expect(updateArg.cartas_correcao[0]).toMatchObject({
      sequencia: 1,
      texto_correcao: "Correção de endereço de entrega para Rua Nova, 100.",
      protocolo: "135260000001234",
      data_evento: "2026-12-03T15:00:00-03:00",
    });
    expect(String(updateArg.cartas_correcao[0]?.["pdf_url"])).toContain("faturamento-documentos");
    expect(String(updateArg.cartas_correcao[0]?.["xml_url"])).toContain("faturamento-documentos");
  });

  it("não duplica CC-e quando a mesma sequencia já existe e busca por chave_acesso", async () => {
    mocks.maybeSingle
      .mockResolvedValueOnce({
        data: {
          id: "nota-2",
          numero_nf: "2051",
          cnpj_emissor: "00000000000191",
          tipo_nota: "Produto",
          categoria_operacao: "Venda / Faturamento",
          cartas_correcao: [
            {
              sequencia: 1,
              texto_correcao: "Texto original",
              protocolo: "PROTO-1",
              data_evento: "2026-12-03T10:00:00Z",
              xml_url:
                "https://example.supabase.co/storage/v1/object/public/faturamento-documentos/2051/cce1.xml",
              pdf_url: null,
            },
          ],
        },
        error: null,
      })
      .mockResolvedValueOnce({ data: { id: "nota-2" }, error: null });

    const response = await postCce({
      acao: "CARTA_CORRECAO",
      chave_acesso: "35261200000000000191550010000020511000020510",
      sequencia: 1,
      texto_correcao: "Texto original",
      protocolo: "PROTO-1",
      pdf_base64: btoa("%PDF-1.4 fake"),
    });

    expect(response.status).toBe(200);
    expect(mocks.eq).toHaveBeenCalledWith(
      "chave_acesso",
      "35261200000000000191550010000020511000020510",
    );
    const updateArg = mocks.update.mock.calls[0]?.[0] as {
      categoria_operacao?: string;
      cartas_correcao: Array<Record<string, unknown>>;
    };
    expect(updateArg.categoria_operacao).toBeUndefined();
    expect(updateArg.cartas_correcao).toHaveLength(1);
    expect(updateArg.cartas_correcao[0]?.["xml_url"]).toContain("cce1.xml");
    expect(updateArg.cartas_correcao[0]?.["pdf_url"]).toContain("faturamento-documentos");
  });

  it("cria a nota base e já vincula a CC-e quando a nota original não existe", async () => {
    const created = {
      id: "nota-criada",
      numero_nf: "9999",
      cnpj_emissor: "00000000000191",
      empresa_emissora: "Forma Pack Embalagens",
      chave_acesso: "35261200000000000191550010000099991000099990",
      data_emissao: "2026-12-14",
      tipo_nota: "Produto",
      categoria_operacao: "Venda / Faturamento",
      status_nota: "Autorizada",
      observacoes_adicionais: "[Criada automaticamente via CC-e]",
      cartas_correcao: [],
    };
    mocks.maybeSingle
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: created, error: null });

    const response = await postCce({
      acao: "CARTA_CORRECAO",
      numero_nf: "9999",
      cnpj_emissor: "00000000000191",
      empresa_emissora: "Forma Pack Embalagens",
      chave_acesso: "35261200000000000191550010000099991000099990",
      sequencia: 1,
      texto_correcao: "Correção do endereço de entrega.",
      protocolo: "135260000009999",
      data_evento: "2026-12-14T08:17:00-03:00",
      xml_conteudo: "<procEventoNFe><seq>1</seq></procEventoNFe>",
    });

    expect(response.status).toBe(200);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.insert).toHaveBeenCalledTimes(1);
    const upserted = mocks.insert.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(upserted).toMatchObject({
      numero_nf: "9999",
      cnpj_emissor: "00000000000191",
      empresa_emissora: "FORMA PACK",
      chave_acesso: "35261200000000000191550010000099991000099990",
      data_emissao: "2026-12-14",
      tipo_nota: "Produto",
      categoria_operacao: "Venda / Faturamento",
      status_nota: "Autorizada",
      observacoes_adicionais: "[Criada automaticamente via CC-e]",
    });
    expect(upserted["cartas_correcao"]).toEqual([
      expect.objectContaining({
        sequencia: 1,
        texto_correcao: "Correção do endereço de entrega.",
        protocolo: "135260000009999",
        data_evento: "2026-12-14T08:17:00-03:00",
      }),
    ]);
    expect(
      String((upserted["cartas_correcao"] as Array<Record<string, unknown>>)[0]?.["xml_url"]),
    ).toContain("faturamento-documentos");
    expect(await response.json()).toEqual({ ok: true, record: created });
  });
});
