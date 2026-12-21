import { describe, expect, it } from "vitest";
import { planoExclusaoF8, projetarF8Publica } from "./producao.functions";
import { aplicarRegrasStatus, ordensDoPedido, subelementosDaF8 } from "./op-subelementos.functions";
import { mensagemAviso, novoToken, tokenValido } from "./aprovacoes.functions";
import { extractDate, itemTv, partesDoQuadro } from "./tv.functions";
import { historicoParaModelo, mapearFacasEncontradas } from "./formafinder.functions";
import { textoBuscaSeguro } from "./facas";
import type { F8Doc } from "./requests";

describe("excluir F8 (correção do plano §5)", () => {
  it("ficha manual sem pedido apaga o registro", () => {
    expect(planoExclusaoF8({ origem_registro: "F8_MANUAL", pedido: null })).toBe("apagar_registro");
  });
  it("F8 de uma S.O.D. só limpa a F8 e mantém a S.O.D.", () => {
    expect(planoExclusaoF8({ origem_registro: "SOD", pedido: null })).toBe("limpar_f8");
    expect(planoExclusaoF8({ origem_registro: null })).toBe("limpar_f8");
  });
  it("ficha manual que já virou pedido não é apagada", () => {
    expect(planoExclusaoF8({ origem_registro: "F8_MANUAL", pedido: { numeroPedido: "1" } })).toBe("limpar_f8");
  });
});

describe("F8 pública", () => {
  const f8 = {
    produtos: [{ itemId: "i1", nome: "Caixa", comps: ["Tampa", "Base"] }],
    forms: {
      "i1::Tampa": { produto: "Caixa Luxo", codigoFaca: "F-10", artAssetPath: "f8/a.png" },
      "i1::Base": { codigoFaca: "F-11" },
    },
  } as unknown as F8Doc;
  const row = { id: "SOD-1", client: { name: "Razão", nomeFantasia: "Marca" }, items: [], f8 };
  const sign = async (p?: string | null) => (p ? `assinada:${p}` : null);

  it("projeta só o componente pedido e assina os arquivos", async () => {
    const r = await projetarF8Publica(row, 0, 1, sign);
    expect(r.cliente).toBe("Marca");
    expect(r.componentes.map((c) => c.nome)).toEqual(["Base"]);
    expect(r.componentes[0]!.codigoFaca).toBe("F-11");
  });
  it("sem índice mostra todos os componentes do primeiro produto", async () => {
    const r = await projetarF8Publica(row, undefined, undefined, sign);
    expect(r.componentes).toHaveLength(2);
    expect(r.componentes[0]!.frenteUrl).toBe("assinada:f8/a.png");
    expect(r.produto).toBe("Caixa Luxo");
  });
  it("recusa componente inexistente", async () => {
    await expect(projetarF8Publica(row, 0, 9, sign)).rejects.toThrow(/Componente/);
  });
});

describe("ordens de produção", () => {
  it("sem número de pedido não gera O.P.", () => {
    expect(ordensDoPedido({ id: "x", client: null, items: [], pedido: null, f8: null })).toEqual([]);
  });
  it("uma O.P. por componente da F8, com a guia do item", () => {
    const ops = ordensDoPedido({
      id: "SOD-1",
      client: { nomeFantasia: "Marca" },
      items: [{ itemId: "i1", guiaOP: "G-7" }],
      pedido: { numeroPedido: "123", guiaOP: "G-0" },
      f8: { produtos: [{ itemId: "i1", nome: "Caixa", comps: ["Tampa"] }], forms: { "i1::Tampa": {} } },
    });
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ produto: "Caixa", guiaOP: "G-7", hasF8: true, cliente: "Marca" });
  });
  it("sem F8, uma O.P. por item", () => {
    const ops = ordensDoPedido({
      id: "SOD-2",
      client: null,
      items: [{ itemId: "a", nomeProduto: "Sacola" }, { itemId: "b" }],
      pedido: { numeroPedido: "9" },
      f8: null,
    });
    expect(ops.map((o) => o.componente)).toEqual(["Sacola", "Item 2"]);
  });
});

describe("subelementos da F8", () => {
  it("itens fixos, substrato, faca e acabamentos sem repetir", () => {
    const { list, codFaca } = subelementosDaF8({
      substratoReal: "Triplex 300g",
      codigoFaca: "f-1",
      acabamentos: ["Laminação BOPP Fosco", "Hotstamping Dourado", "Corte e vinco"],
      hotstampingCores: ["Dourado"],
    });
    const nomes = list.map((l) => l.nome);
    expect(codFaca).toBe("f-1");
    expect(nomes.slice(0, 3)).toEqual(["CHAPAS", "PADRÃO DE CORES", "PASTA DE DOCUMENTO / PRODUÇÃO"]);
    expect(nomes).toContain("FACA - F-1");
    expect(nomes).toContain("FILME HOTSTAMPING");
    expect(nomes).toContain("FILME HOTSTAMPING DOURADO");
    expect(nomes).not.toContain("CORTE E VINCO");
  });
  it("status: conferido marca conferência; solicitado data a solicitação", () => {
    const hoje = new Date("2026-12-18T12:00:00Z");
    expect(aplicarRegrasStatus({ status: "CONFERIDO" }, hoje).conferencia).toBe(true);
    expect(aplicarRegrasStatus({ status: "SOLICITADO" }, hoje)).toMatchObject({
      conferencia: false,
      data_solicitacao: "2026-12-18",
    });
  });
});

describe("aprovação de arte", () => {
  it("token novo é longo e passa na validação", () => {
    const t = novoToken();
    expect(t).toHaveLength(64);
    expect(tokenValido(t)).toBe(t);
  });
  it("token curto ou com símbolos é recusado", () => {
    expect(() => tokenValido("abc")).toThrow();
    expect(() => tokenValido("a".repeat(30) + "';--")).toThrow();
  });
  it("assunto do e-mail diz a decisão", () => {
    const m = mensagemAviso({
      status: "reprovado",
      nome: "Ana",
      produto: "Caixa",
      revisao: "REV 01",
      justificativa: "Cor errada",
      validado_em: "2026-12-18T12:00:00Z",
    });
    expect(m.assunto).toBe("Arte REPROVADA — Caixa REV 01");
    expect(m.corpo).toContain("Justificativa: Cor errada");
  });
});

describe("TV do PCP", () => {
  it("lê datas ISO e brasileiras", () => {
    expect(extractDate("20/12/2026")).toBe("2026-12-20");
    expect(extractDate(null, '{"date":"2026-12-21"}')).toBe("2026-12-21");
    expect(extractDate("sem data")).toBeNull();
  });
  it("separa O.P., cliente e produto do nome do quadro", () => {
    expect(partesDoQuadro("1234 - ACME - Caixa Rígida")).toEqual({ op: "1234", cliente: "ACME", produto: "Caixa Rígida" });
  });
  const board = { id: "b", name: "77 - ACME - Caixa" };
  const col = (title: string, text: string) => ({ text, column: { title } });
  it("só mostra itens liberados na coluna TV e com status ativo", () => {
    expect(itemTv(board, { id: "1", name: "P", column_values: [col("TV", "Não"), col("Status", "Em produção")] })).toBeNull();
    expect(itemTv(board, { id: "1", name: "P", column_values: [col("TV", "Liberado"), col("Status", "Concluído")] })).toBeNull();
    const row = itemTv(board, {
      id: "1",
      name: "Tampa",
      column_values: [col("TV", "Sim"), col("Status Produção", "Parado"), col("Tiragem", "5000")],
    });
    expect(row).toMatchObject({ pedido: "#77", cliente: "ACME", urgente: true, quantidade: "5000" });
  });
});

describe("FormaFinder e catálogo", () => {
  it("histórico começa pelo usuário, com no máximo 12 mensagens", () => {
    const msgs = Array.from({ length: 15 }, (_, i) => ({
      role: (i % 2 ? "user" : "assistant") as "user" | "assistant",
      content: `m${i}`,
    }));
    const h = historicoParaModelo(msgs);
    expect(h.length).toBeLessThanOrEqual(12);
    expect(h[0]!.role).toBe("user");
  });
  it("converte o retorno da busca", () => {
    const [f] = mapearFacasEncontradas([{ mestra_id: 1, produto: "Caixa", l: "100", a: null, p: 30 }]);
    expect(f).toMatchObject({ mestraId: "1", largura: 100, altura: 0, profundidade: 30 });
  });
  it("busca de texto não injeta filtros do PostgREST", () => {
    expect(textoBuscaSeguro("caixa,id.eq.1)")).toBe("caixa id eq 1");
  });
});
