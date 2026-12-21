import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  upsert: vi.fn(),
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
const identity = { numero_nf: "1001", cnpj_emissor: "00000000000191", tipo_nota: "Produto" };

function cancel(body: unknown, key = "test-invoice-key") {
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
    upsert: mocks.upsert,
    insert: mocks.insert,
    eq: mocks.eq,
    filter: mocks.filter,
    select: mocks.select,
    maybeSingle: mocks.maybeSingle,
  };
  mocks.from.mockReturnValue(chain);
  mocks.update.mockReturnValue(chain);
  mocks.upsert.mockReturnValue(chain);
  mocks.insert.mockReturnValue(chain);
  mocks.eq.mockReturnValue(chain);
  mocks.filter.mockResolvedValue({ data: [], error: null });
  mocks.maybeSingle.mockReset();
  mocks.select.mockReturnValue(chain);
  mocks.storageUpload.mockResolvedValue({ error: null });
  mocks.storageFrom.mockReturnValue({ upload: mocks.storageUpload });
});

const stored = (numero_nf = "1001") => ({
  id: "nota-ativa",
  ...identity,
  numero_nf,
  chave_acesso: null,
  empresa_emissora: "EMISSORA TESTE",
  status_nota: "Autorizada",
  categoria_operacao: "Venda / Faturamento",
  cartas_correcao: [],
});

describe("cancelamento no recebimento de notas", () => {
  it("cancela pelo número, CNPJ emissor e tipo sem exigir valores financeiros", async () => {
    const record = { ...identity, status_nota: "Cancelada", categoria_operacao: "Cancelada" };
    mocks.filter.mockResolvedValue({ data: [stored()], error: null });
    mocks.maybeSingle.mockResolvedValue({ data: record, error: null });
    const response = await cancel({ ...identity, acao: "CANCELAR" });
    expect(response.status).toBe(200);
    expect(mocks.from).toHaveBeenCalledWith("faturamento_notas");
    expect(mocks.update).toHaveBeenCalledWith({
      status_nota: "Cancelada",
      categoria_operacao: "Cancelada",
    });
    expect(mocks.eq.mock.calls).toEqual([
      ["tipo_nota", "Produto"],
      ["id", "nota-ativa"],
    ]);
    expect(await response.json()).toEqual({ ok: true, record });
  });

  it("cancela a nota gravada com zeros à esquerda quando o cancelamento chega sem eles", async () => {
    const record = { ...identity, numero_nf: "0001001", status_nota: "Cancelada" };
    mocks.filter.mockResolvedValue({ data: [stored("0001001")], error: null });
    mocks.maybeSingle.mockResolvedValue({ data: record, error: null });
    const response = await cancel({ ...identity, acao: "CANCELAR" });
    expect(response.status).toBe(200);
    expect(mocks.filter).toHaveBeenCalledWith("numero_nf", "match", "^\\s*0*1001\\s*$");
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledWith({
      status_nota: "Cancelada",
      categoria_operacao: "Cancelada",
    });
    expect(mocks.eq).toHaveBeenLastCalledWith("id", "nota-ativa");
  });

  it("cancela a nota existente quando a criação esbarra na trava de duplicidade", async () => {
    const record = { ...identity, status_nota: "Cancelada", categoria_operacao: "Cancelada" };
    mocks.filter
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [stored()], error: null });
    mocks.maybeSingle
      .mockResolvedValueOnce({ data: null, error: { code: "23505", message: "duplicate key" } })
      .mockResolvedValueOnce({ data: record, error: null });
    const response = await cancel({ ...identity, acao: "CANCELAR" });
    expect(response.status).toBe(200);
    expect(mocks.eq).toHaveBeenLastCalledWith("id", "nota-ativa");
    expect(await response.json()).toEqual({ ok: true, record });
  });

  it("cria a nota já com status Cancelada e faz upload dos arquivos quando ela ainda não existe", async () => {
    const created = { ...identity, status_nota: "Cancelada", categoria_operacao: "Cancelada" };
    mocks.maybeSingle
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: created, error: null });

    const response = await cancel({
      ...identity,
      acao: "CANCELAR",
      empresa_emissora: "Forma Pack Embalagens",
      cliente_nome: "Cliente Teste Ltda",
      valor_total_nf: 1250.5,
      data_emissao: "2026-11-30",
      chave_acesso: "35261112345678000199550010000010011000001001",
      protocolo_autorizacao: "135260000999888",
      pdf_base64: Buffer.from("%PDF-1.4\n%%EOF").toString("base64"),
      pdf_nome_arquivo: "nf-1001-cancelada.pdf",
      xml_conteudo: "<nfeProc><NFe /></nfeProc>",
      xml_nome_arquivo: "nf-1001.xml",
      xml_cancelamento_conteudo: "<procEventoNFe><evento /></procEventoNFe>",
      xml_cancelamento_nome_arquivo: "nf-1001-canc.xml",
    });

    expect(response.status).toBe(200);
    expect(mocks.storageUpload).toHaveBeenCalledTimes(3);
    const upserted = mocks.insert.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(upserted["status_nota"]).toBe("Cancelada");
    expect(upserted["categoria_operacao"]).toBe("Cancelada");
    expect(upserted["empresa_emissora"]).toBe("FORMA PACK");
    expect(upserted["cliente_nome"]).toBe("Cliente Teste Ltda");
    expect(upserted["valor_total_nf"]).toBe(1250.5);
    expect(upserted["data_emissao"]).toBe("2026-11-30");
    expect(upserted["chave_acesso"]).toBe("35261112345678000199550010000010011000001001");
    expect(upserted["protocolo_autorizacao"]).toBe("135260000999888");
    expect(String(upserted["pdf_url"])).toMatch(/nf-1001-cancelada\.pdf$/);
    expect(String(upserted["xml_url"])).toMatch(/nf-1001\.xml$/);
    expect(String(upserted["xml_cancelamento_url"])).toMatch(/nf-1001-canc\.xml$/);
    expect(await response.json()).toEqual({ ok: true, record: created });
  });

  it("atualiza pdf_url, xml_url e xml_cancelamento_url ao cancelar uma nota já existente", async () => {
    const record = { ...identity, status_nota: "Cancelada", categoria_operacao: "Cancelada" };
    mocks.filter.mockResolvedValue({ data: [stored()], error: null });
    mocks.maybeSingle.mockResolvedValue({ data: record, error: null });

    const response = await cancel({
      ...identity,
      acao: "CANCELAR",
      pdf_base64: Buffer.from("%PDF-1.4\n%%EOF").toString("base64"),
      xml_conteudo: "<nfeProc><NFe /></nfeProc>",
      xml_cancelamento_conteudo: "<procEventoNFe><evento /></procEventoNFe>",
    });

    expect(response.status).toBe(200);
    expect(mocks.storageUpload).toHaveBeenCalledTimes(3);
    expect(mocks.insert).not.toHaveBeenCalled();
    const updated = mocks.update.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(updated["status_nota"]).toBe("Cancelada");
    expect(String(updated["pdf_url"])).toMatch(/NF-1001\.pdf$/);
    expect(String(updated["xml_url"])).toMatch(/NF-1001\.xml$/);
    expect(String(updated["xml_cancelamento_url"])).toMatch(/NF-1001-cancelamento\.xml$/);
  });

  it("recusa cancelamento sem chave válida antes de acessar as notas", async () => {
    const response = await cancel({ ...identity, acao: "CANCELAR" }, "invalid");
    expect(response.status).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("não reativa nota cancelada no reenvio comum da integração", async () => {
    mocks.filter.mockResolvedValue({
      data: [
        {
          id: "nota-cancelada",
          ...identity,
          chave_acesso: null,
          empresa_emissora: "FORMA PACK",
          status_nota: "Cancelada",
        },
      ],
      error: null,
    });
    const response = await cancel(identity);
    expect(response.status).toBe(200);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(await response.json()).toEqual({
      ok: true,
      record: { numero_nf: "1001", status_nota: "Cancelada" },
    });
  });

  it("recebe chave_acesso, protocolo_autorizacao, xml_conteudo e pdf_base64 salvando no Storage e gravando as URLs", async () => {
    mocks.maybeSingle
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: { ...identity, status_nota: "Autorizada" }, error: null });

    const response = await cancel({
      ...identity,
      chave_acesso: "35261112345678000199550010000010011000001001",
      protocolo_autorizacao: "135260000111222",
      xml_conteudo: "<nfeProc><NFe /></nfeProc>",
      xml_nome_arquivo: "35261112345678000199550010000010011000001001.xml",
      pdf_base64: Buffer.from("%PDF-1.4\n%%EOF").toString("base64"),
      pdf_nome_arquivo: "0603-1001.pdf",
      valor_total_nf: 500,
    });

    expect(response.status).toBe(200);
    expect(mocks.storageFrom).toHaveBeenCalledWith("faturamento-documentos");
    expect(mocks.storageUpload).toHaveBeenCalledTimes(2);
    const inserted = mocks.insert.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(inserted["chave_acesso"]).toBe("35261112345678000199550010000010011000001001");
    expect(inserted["protocolo_autorizacao"]).toBe("135260000111222");
    expect(String(inserted["pdf_url"])).toMatch(
      /^https:\/\/example\.supabase\.co\/storage\/v1\/object\/public\/faturamento-documentos\/1001\/.*0603-1001\.pdf$/,
    );
    expect(String(inserted["xml_url"])).toMatch(
      /^https:\/\/example\.supabase\.co\/storage\/v1\/object\/public\/faturamento-documentos\/1001\/.*35261112345678000199550010000010011000001001\.xml$/,
    );
    expect(String(inserted["xml_hash"])).toMatch(/^[a-f0-9]{64}$/);
  });
});
