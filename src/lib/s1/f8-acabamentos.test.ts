import { test } from "vitest";
import assert from "node:assert/strict";
import { buildF8AcabamentoGroups, f8GrupoDe, nomeDeFinishingNovo } from "./acabamentos";

const mk = (nome: string, grupo: string | null, codigo: string | null = null) =>
  ({ id: nome, nome, grupo, codigo, aplicacoes: [], ativo: true });

test("novo acabamento aparece no grupo correspondente da F8", () => {
  const g = buildF8AcabamentoGroups([{ label: "Laminações", options: ["Laminação BOPP Fosco"] }],
    [mk("Laminação BOPP Prata", "Laminação"), mk("laminação bopp fosco", "Laminação")], (a) => a.nome);
  assert.deepEqual(g.find((x) => x.label === "Laminações")!.options, ["Laminação BOPP Fosco", "Laminação BOPP Prata"]);
});

test("grupo desconhecido vai para Outros Acabamentos; Relevos para Estruturais", () => {
  assert.equal(f8GrupoDe("Especiais"), "Outros Acabamentos");
  assert.equal(f8GrupoDe("Relevos"), "Estruturais & Acessórios");
});

test("id novo salvo pela SOD vira o nome do acabamento", () => {
  assert.equal(nomeDeFinishingNovo(`novo:laminacao:${encodeURIComponent("Laminação BOPP Prata")}`), "Laminação BOPP Prata");
  assert.equal(nomeDeFinishingNovo("lam-bopp-fosco"), null);
});
