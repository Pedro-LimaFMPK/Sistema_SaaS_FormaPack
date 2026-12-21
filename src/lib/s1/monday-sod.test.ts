import { describe, expect, test } from "vitest";
import { emptyClient, type PackagingRequest, type RequestItem } from "./requests";
import {
  SUBITEM_COLS,
  colunasItem,
  colunasSubitem,
  nomeItemMonday,
  nomeSubitemMonday,
  textoArquivos,
  validarEnvioMonday,
} from "./monday-sod";

const item = (p: Partial<RequestItem> = {}): RequestItem => ({
  itemId: "i1",
  modelId: "cartucho-simples",
  nomeProduto: "",
  length: 100,
  width: 50,
  height: 30,
  material: "Triplex 300g",
  gramatura: "",
  cores: "4x0",
  quantity: "500",
  finishings: [],
  observations: "",
  attachments: [],
  ...p,
});
const req = (items: RequestItem[]): PackagingRequest => ({
  id: "SOD-X-1",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  status: "Aguardando Análise",
  client: { ...emptyClient(), name: "Cliente" },
  items,
});

describe("Monday da S.O.D.", () => {
  test("nomes do item e do subitem", () => {
    expect(nomeItemMonday(req([item()]))).toBe("SOD-X-1 — Cliente");
    expect(nomeSubitemMonday(item({ nomeProduto: "Caixa Ovo" }), 0)).toBe("Caixa Ovo");
    expect(nomeSubitemMonday(item(), 1)).toMatch(/^Embalagem 2: /);
  });
  test("arquivos vão pelo nome, nunca por link público", () => {
    const t = textoArquivos(
      item({ attachments: [{ id: "a", name: "arte.pdf", url: "storage://request-files/x/arte.pdf", path: "x/arte.pdf", size: 1, type: "application/pdf" } as never] }),
      "SOD-X-1",
    );
    expect(t).toContain("arte.pdf");
    expect(t).toContain("SOD-X-1");
    expect(t).not.toMatch(/https?:|storage:\/\//);
    expect(textoArquivos(item(), "SOD-X-1")).toBe("—");
  });
  test("colunas do subitem com papel especial e extras de acabamento", () => {
    const c = colunasSubitem(item({ material: "Papel Especial", papelEspecialDetalhe: "Color Plus", hotstampingCor: "Ouro" }), "SOD-X-1");
    expect(c[SUBITEM_COLS.substrato]).toBe("Papel Especial — Color Plus");
    expect(c[SUBITEM_COLS.dimensoes]).toBe("30 x 50 x 100 mm");
    expect((c[SUBITEM_COLS.acabamentos] as { text: string }).text).toContain("Cor Hotstamping: Ouro");
  });
  test("colunas do item usam a data de criação", () => {
    const c = colunasItem(req([item()]));
    expect(Object.values(c)).toContainEqual({ date: "2026-12-01" });
  });
  test("aceita de 1 a 20 embalagens", () => {
    expect(() => validarEnvioMonday({ request: req([]) })).toThrow(/1 a 20/);
    expect(() => validarEnvioMonday({ request: req(Array.from({ length: 21 }, () => item())) })).toThrow(/1 a 20/);
    expect(validarEnvioMonday({ request: req([item()]) }).request.id).toBe("SOD-X-1");
  });
});
