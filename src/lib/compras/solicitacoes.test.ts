import { describe, expect, it } from "vitest";
import {
  RASCUNHO_VAZIO,
  dataSimples,
  pedeFornecedor,
  lerOrdem,
  lerQuantidade,
  ordenarPagamentos,
  moeda,
  paraBanco,
  podeAvancar,
  podeCancelar,
  podeEditar,
  proximoStatus,
  validar,
  type PermissoesCompras,
  type Solicitacao,
} from "./solicitacoes";

const base = {
  id: "s1",
  numero: 1,
  tipo: "producao",
  insumo_id: "i1",
  descricao: null,
  quantidade: 3,
  unidade: "rolo",
  medida: null,
  tem_os: false,
  numero_os: null,
  prioridade: "alta",
  data_ideal: null,
  observacao: null,
  status: "aguardando_aprovacao",
  fornecedor_id: null,
  motivo_cancelamento: null,
  solicitante_id: "dono",
  solicitante_nome: "Fulano",
  created_at: "2026-12-22T12:00:00Z",
  aprovado_em: null,
  finalizado_em: null,
  cancelado_em: null,
} as Solicitacao;

const dono: PermissoesCompras = {
  gerir: false,
  ver_todas: false,
  ver_valores: false,
  ver_pagamentos: false,
  priorizar_pagamentos: false,
  usuario: "dono",
};
const compras: PermissoesCompras = {
  gerir: true,
  ver_todas: true,
  ver_valores: true,
  ver_pagamentos: true,
  priorizar_pagamentos: true,
  usuario: "outro",
};
const gestor: PermissoesCompras = {
  gerir: false,
  ver_todas: true,
  ver_valores: false,
  ver_pagamentos: false,
  priorizar_pagamentos: false,
  usuario: "gestor",
};

describe("status", () => {
  it("segue a ordem e para no finalizado", () => {
    expect(proximoStatus("aguardando_aprovacao")).toBe("em_andamento");
    expect(proximoStatus("aguardando_chegada")).toBe("finalizado");
    expect(proximoStatus("finalizado")).toBeNull();
    expect(proximoStatus("cancelado")).toBeNull();
  });
  it("fornecedor é pedido só na passagem para aguardando pagamento", () => {
    expect(pedeFornecedor("em_andamento")).toBe(false);
    expect(pedeFornecedor("aguardando_pagamento")).toBe(true);
    expect(pedeFornecedor("aguardando_chegada")).toBe(false);
    expect(pedeFornecedor("finalizado")).toBe(false);
  });
});

describe("quem pode", () => {
  it("dono edita e cancela só enquanto aguarda aprovação", () => {
    expect(podeEditar(base, dono)).toBe(true);
    expect(podeCancelar(base, dono)).toBe(true);
    const andamento = { ...base, status: "em_andamento" as const };
    expect(podeEditar(andamento, dono)).toBe(false);
    expect(podeCancelar(andamento, dono)).toBe(false);
  });
  it("Compras avança e cancela, mas não edita o pedido de outro", () => {
    expect(podeAvancar(base, compras)).toBe(true);
    expect(podeCancelar({ ...base, status: "aguardando_chegada" }, compras)).toBe(true);
    expect(podeEditar(base, compras)).toBe(false);
  });
  it("gestor só acompanha; encerrada não muda", () => {
    expect(podeAvancar(base, gestor)).toBe(false);
    expect(podeCancelar(base, gestor)).toBe(false);
    expect(podeAvancar({ ...base, status: "finalizado" }, compras)).toBe(false);
    expect(podeCancelar({ ...base, status: "cancelado" }, compras)).toBe(false);
  });
});

describe("pagamentos", () => {
  it("ordem 0 primeiro, empates pela data ideal, sem ordem por último", () => {
    const s = (id: string, ordem: number | null, ideal: string | null) =>
      ({ ...base, id, ordem_pagamento: ordem, data_ideal: ideal }) as Solicitacao;
    const lista = [
      s("semOrdem", null, "2026-12-01"),
      s("um", 1, null),
      s("zeroTarde", 0, "2026-12-30"),
      s("zeroCedo", 0, "2026-12-24"),
    ];
    expect(ordenarPagamentos(lista).map((x) => x.id)).toEqual([
      "zeroCedo",
      "zeroTarde",
      "um",
      "semOrdem",
    ]);
  });
  it("lê a ordem digitada", () => {
    expect(lerOrdem("")).toBeNull();
    expect(lerOrdem(" 0 ")).toBe(0);
    expect(lerOrdem("12")).toBe(12);
    expect(lerOrdem("-1")).toBeUndefined();
    expect(lerOrdem("1,5")).toBeUndefined();
  });
});

describe("formulário", () => {
  it("lê quantidade com vírgula ou ponto", () => {
    expect(lerQuantidade("1,5")).toBe(1.5);
    expect(lerQuantidade("2.5")).toBe(2.5);
    expect(lerQuantidade("1.200,5")).toBe(1200.5);
    expect(lerQuantidade("0")).toBeNull();
    expect(lerQuantidade("abc")).toBeNull();
  });
  it("aponta o que falta", () => {
    const e = validar({ ...RASCUNHO_VAZIO, tem_os: true }, "producao");
    expect(Object.keys(e).sort()).toEqual(
      ["insumo_id", "numero_os", "prioridade", "quantidade", "unidade"].sort(),
    );
    expect(validar(RASCUNHO_VAZIO, "facilities").descricao).toBeDefined();
  });
  it("grava só o campo do tipo e a O.S. quando marcada", () => {
    const r = {
      ...RASCUNHO_VAZIO,
      insumo_id: "i1",
      descricao: "não vai",
      quantidade: "3",
      unidade: "rolo",
      numero_os: "123",
      prioridade: "alta" as const,
    };
    const linha = paraBanco(r, "producao");
    expect(linha.descricao).toBeNull();
    expect(linha.numero_os).toBeNull();
    expect(linha.quantidade).toBe(3);
  });
  it("valor em reais", () => {
    expect(moeda(89.9)).toMatch(/R\$\s?89,90/);
    expect(moeda(null)).toBeNull();
  });
  it("data sem hora não muda de dia", () => {
    expect(dataSimples("2026-12-30")).toBe("30/12/2026");
  });
});
