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

function postNota(body: unknown) {
  return endpoint.server.handlers.POST({
    request: new Request("https://example.test/api/public/receber-nota-fiscal", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": "test-invoice-key" },
      body: JSON.stringify(body),
    }),
  });
}

const chave = "35261206037783000164550010000014981000014980";
const existing = {
  id: "nota-servico-1",
  numero_nf: "1498",
  chave_acesso: null,
  empresa_emissora: "FORMA PACK",
  cnpj_emissor: "06037783000164",
  tipo_nota: "Serviço",
  status_nota: "Autorizada",
};
const payload = {
  numero_nf: "0001498",
  cnpj_emissor: "06.037.783/0001-64",
  empresa_emissora: "FORMA PACK GRAFICA E EDITORA LTDA",
  tipo_nota: "Serviço",
  cfop: "ISS",
  chave_acesso: chave,
  protocolo_autorizacao: "135260000001498",
  valor_produtos_servicos: 1000,
  valor_total_nf: 1000,
  valor_iss: 50,
};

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
  mocks.eq.mockReturnValue(chain);
  mocks.select.mockReturnValue(chain);
  mocks.filter.mockResolvedValue({ data: [], error: null });
  mocks.storageUpload.mockResolvedValue({ error: null });
  mocks.storageFrom.mockReturnValue({ upload: mocks.storageUpload });
});

describe("gravação inteligente no recebimento de notas", () => {
  it("atualiza serviço existente pelo número sem zeros à esquerda e pela emissora normalizada", async () => {
    mocks.maybeSingle
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: { ...existing, chave_acesso: chave }, error: null });
    mocks.filter.mockResolvedValueOnce({ data: [existing], error: null });

    const response = await postNota(payload);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, updated: true });
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.filter).toHaveBeenCalledWith("numero_nf", "match", "^\\s*0*1498\\s*$");
    expect(mocks.eq).toHaveBeenCalledWith("id", existing.id);
    expect(mocks.update.mock.calls[0]?.[0]).toMatchObject({
      categoria_operacao: "Prestação de Serviços",
      empresa_emissora: "FORMA PACK",
      chave_acesso: chave,
      protocolo_autorizacao: "135260000001498",
      valor_iss: 50,
      valor_liquido: 950,
    });
  });

  it("encontra uma nota existente pela chave de acesso sem depender do número", async () => {
    mocks.maybeSingle
      .mockResolvedValueOnce({ data: { ...existing, chave_acesso: chave }, error: null })
      .mockResolvedValueOnce({ data: { ...existing, chave_acesso: chave }, error: null });

    const response = await postNota({ ...payload, numero_nf: "999999" });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, updated: true });
    expect(mocks.filter).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  it("insere uma nota de serviço nova como Prestação de Serviços", async () => {
    mocks.maybeSingle.mockResolvedValueOnce({ data: { id: "nova-nota" }, error: null });

    const response = await postNota({ ...payload, chave_acesso: undefined });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, record: { id: "nova-nota" } });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.insert.mock.calls[0]?.[0]).toMatchObject({
      numero_nf: "1498",
      categoria_operacao: "Prestação de Serviços",
      valor_iss: 50,
      valor_liquido: 950,
    });
  });

  it("grava o nome recebido sem o CNPJ final e preserva o campo separado de CNPJ", async () => {
    mocks.maybeSingle.mockResolvedValueOnce({ data: { id: "nova-nota" }, error: null });
    const response = await postNota({
      ...payload,
      chave_acesso: null,
      cliente_nome: "TEMAKI MOOCA LTDA (66.413.123/0001-45)",
      cliente_cnpj: "66413123000145",
    });
    expect(response.status).toBe(200);
    expect(mocks.insert.mock.calls[0]?.[0]).toMatchObject({
      numero_nf: "1498",
      cliente_nome: "TEMAKI MOOCA LTDA",
      cliente_cnpj: "66413123000145",
    });
  });

  it("recupera uma corrida de duplicidade atualizando a nota em vez de retornar 500", async () => {
    mocks.filter
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [existing], error: null });
    mocks.maybeSingle
      .mockResolvedValueOnce({ data: null, error: { code: "23505", message: "duplicate key" } })
      .mockResolvedValueOnce({ data: existing, error: null });

    const response = await postNota({ ...payload, chave_acesso: undefined });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, updated: true });
    expect(mocks.insert).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  it("retorna a mensagem técnica quando a gravação falha", async () => {
    mocks.maybeSingle.mockResolvedValueOnce({
      data: null,
      error: { code: "42501", message: "permission denied for table faturamento_notas" },
    });

    const response = await postNota({ ...payload, chave_acesso: undefined });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Falha ao salvar a nota fiscal",
      details: "permission denied for table faturamento_notas",
    });
  });
});

describe("reenvio de nota já existente", () => {
  const salva = {
    ...existing,
    chave_acesso: chave,
    categoria_operacao: "Remessa / Retirada Estoque",
    tipo_nota: "Produto",
  };
  const reenvio = { ...payload, tipo_nota: "Produto", cfop: "5101", data_vencimento: "2026-12-30" };

  it("decodifica PDF e XML em base64 e anexa os arquivos à nota existente", async () => {
    mocks.maybeSingle
      .mockResolvedValueOnce({ data: salva, error: null })
      .mockResolvedValueOnce({ data: salva, error: null });
    const pdfBase64 = btoa("%PDF-1.4 teste")
      .match(/.{1,8}/g)
      ?.join("\n");

    const response = await postNota({
      ...reenvio,
      pdf_base64: `data:application/pdf;base64,${pdfBase64}`,
      pdf_nome_arquivo: "NF-1498.pdf",
      xml_base64: btoa("<nfe>teste</nfe>").replace(/\+/g, "-").replace(/\//g, "_"),
      xml_nome_arquivo: "NF-1498.xml",
    });

    expect(response.status).toBe(200);
    expect(mocks.storageUpload).toHaveBeenCalledTimes(2);
    const pdfUpload = mocks.storageUpload.mock.calls[0];
    const xmlUpload = mocks.storageUpload.mock.calls[1];
    expect(new TextDecoder().decode(pdfUpload?.[1])).toBe("%PDF-1.4 teste");
    expect(new TextDecoder().decode(xmlUpload?.[1])).toBe("<nfe>teste</nfe>");
    expect(pdfUpload?.[2]).toMatchObject({ contentType: "application/pdf", upsert: true });
    expect(xmlUpload?.[2]).toMatchObject({ contentType: "application/xml", upsert: true });
    const patch = mocks.update.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(patch["pdf_name"]).toBe("NF-1498.pdf");
    expect(patch["xml_name"]).toBe("NF-1498.xml");
    expect(patch["pdf_path"]).toEqual(expect.any(String));
    expect(patch["xml_path"]).toEqual(expect.any(String));
    expect(patch["xml_hash"]).toEqual(expect.any(String));
    expect(patch["updated_at"]).toEqual(expect.any(String));
    expect(String(patch["pdf_url"])).toContain("/faturamento-documentos/");
    expect(String(patch["xml_url"])).toContain("/faturamento-documentos/");
    expect(patch).not.toHaveProperty("banco_id");
  });

  it("não mexe em banco, status nem categoria já escolhida, e não apaga campos ausentes", async () => {
    mocks.maybeSingle
      .mockResolvedValueOnce({ data: { ...salva, status_nota: "Pendente" }, error: null })
      .mockResolvedValueOnce({ data: salva, error: null });

    await postNota(reenvio);

    const patch = mocks.update.mock.calls[0]?.[0] as Record<string, unknown>;
    for (const campo of [
      "banco_id",
      "status_nota",
      "categoria_operacao",
      "segmento_obs",
      "observacoes_adicionais",
    ]) {
      expect(patch).not.toHaveProperty(campo);
    }
    for (const campo of [
      "cliente_nome",
      "cliente_cnpj",
      "data_emissao",
      "valor_icms",
      "numero_nf",
    ]) {
      expect(patch).not.toHaveProperty(campo);
    }
    expect(patch["valor_iss"]).toBe(50);
  });

  it("atualiza nome real, PDF e XML na mesma nota pelo número 0001501 / 1501, preservando o banco", async () => {
    const nota = {
      ...salva,
      numero_nf: "0001501",
      chave_acesso: null,
      cliente_nome: "TOMADOR CNPJ 123",
      banco_id: "banco-selecionado-pelo-financeiro",
    };
    mocks.filter.mockResolvedValueOnce({ data: [nota], error: null });
    mocks.maybeSingle.mockResolvedValueOnce({ data: nota, error: null });

    const response = await postNota({
      ...reenvio,
      numero_nf: "1501",
      chave_acesso: null,
      cliente_nome: "CLIENTE REAL LTDA (66.413.123/0001-45)",
      banco_id: null,
      pdf_base64: btoa("%PDF-1.4 reenvio"),
      pdf_nome_arquivo: "NF-1501.pdf",
      xml_conteudo: "<nfe>reenvio</nfe>",
      xml_nome_arquivo: "NF-1501.xml",
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, updated: true });
    expect(mocks.filter).toHaveBeenCalledWith("numero_nf", "match", "^\\s*0*1501\\s*$");
    expect(mocks.eq).toHaveBeenCalledWith("id", nota.id);
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.storageFrom).toHaveBeenCalledWith("faturamento-documentos");
    expect(mocks.storageUpload).toHaveBeenCalledTimes(2);
    expect(new TextDecoder().decode(mocks.storageUpload.mock.calls[1]?.[1])).toBe(
      "<nfe>reenvio</nfe>",
    );
    const patch = mocks.update.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(patch).toMatchObject({
      numero_nf: "1501",
      cliente_nome: "CLIENTE REAL LTDA",
      pdf_name: "NF-1501.pdf",
      pdf_path: expect.any(String),
      pdf_url: expect.stringContaining("/faturamento-documentos/"),
      xml_name: "NF-1501.xml",
      xml_path: expect.any(String),
      xml_url: expect.stringContaining("/faturamento-documentos/"),
      updated_at: expect.any(String),
    });
    expect(patch).not.toHaveProperty("banco_id");
  });

  it.each([null, "TOMADOR CNPJ 123", "CLIENTE REAL LTDA"])(
    "não grava nome provisório recebido sobre o nome salvo %s",
    async (cliente_nome) => {
      const nota = { ...salva, cliente_nome };
      mocks.maybeSingle
        .mockResolvedValueOnce({ data: nota, error: null })
        .mockResolvedValueOnce({ data: nota, error: null });

      const response = await postNota({ ...reenvio, cliente_nome: "tomador cnpj 456" });

      expect(response.status).toBe(200);
      expect(mocks.update.mock.calls[0]?.[0]).not.toHaveProperty("cliente_nome");
      expect(mocks.insert).not.toHaveBeenCalled();
    },
  );

  it("anexa arquivos a uma nota cancelada sem reativá-la", async () => {
    mocks.maybeSingle
      .mockResolvedValueOnce({ data: { ...salva, status_nota: "Cancelada" }, error: null })
      .mockResolvedValueOnce({ data: salva, error: null });

    await postNota({ ...reenvio, pdf_base64: btoa("pdf"), pdf_nome_arquivo: "NF-1498.pdf" });

    const patch = mocks.update.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(Object.keys(patch).sort()).toEqual(["pdf_name", "pdf_path", "pdf_url", "updated_at"]);
    expect(patch["updated_at"]).toEqual(expect.any(String));
    expect(patch).not.toHaveProperty("status_nota");
    expect(patch).not.toHaveProperty("banco_id");
  });

  it("informa o motivo quando o Storage recusa um arquivo", async () => {
    mocks.storageUpload.mockResolvedValueOnce({
      error: { message: "The resource already exists" },
    });

    const response = await postNota({
      ...reenvio,
      pdf_base64: btoa("%PDF-1.4"),
      pdf_nome_arquivo: "NF-1498.pdf",
    });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Falha ao guardar os arquivos da nota fiscal",
      details: "The resource already exists",
    });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
