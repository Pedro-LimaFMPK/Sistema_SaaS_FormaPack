// Porte de S1 src/lib/equipamentos.test.ts (mesmos casos; setor → setor_slug).
import { test } from "vitest";
import { strictEqual } from "node:assert";
import { formatLimitesEquipamento, validateEquipamento } from "./equipamentos";

test("equipamento exige setor e nome", () => {
  strictEqual(validateEquipamento({ nome: "Máquina" }), "Selecione o setor.");
  strictEqual(
    validateEquipamento({ setor_slug: "impressao-offset" }),
    "Informe o nome do equipamento.",
  );
  strictEqual(validateEquipamento({ setor_slug: "impressao-offset", nome: "KBA" }), null);
});

test("medidas mínimas não podem superar as máximas", () => {
  strictEqual(
    validateEquipamento({
      setor_slug: "impressao-silk",
      nome: "Combat",
      comp_min_mm: 1101,
      comp_max_mm: 1100,
    }),
    "Comprimento: a medida mínima não pode ser maior que a máxima.",
  );
  strictEqual(
    validateEquipamento({
      setor_slug: "impressao-silk",
      nome: "Combat",
      larg_min_mm: 100,
      larg_max_mm: 720,
    }),
    null,
  );
});

test("custos, setup e produtividade não aceitam valores negativos", () => {
  strictEqual(
    validateEquipamento({ setor_slug: "corte-refile", nome: "115 DX2", custo_hora: -1 }),
    "Os valores numéricos devem ser zero ou maiores.",
  );
  strictEqual(
    validateEquipamento({
      setor_slug: "corte-refile",
      nome: "115 DX2",
      custo_hora: 0,
      produtividade_hora: null,
    }),
    null,
  );
});

test("limites reúnem somente as dimensões informadas", () => {
  strictEqual(
    formatLimitesEquipamento({
      comp_min_mm: 100,
      comp_max_mm: 1100,
      larg_min_mm: 100,
      larg_max_mm: 720,
      alt_min_mm: null,
      alt_max_mm: null,
    }),
    "Comp 100–1.100 × Larg 100–720 mm",
  );
  strictEqual(
    formatLimitesEquipamento({
      comp_min_mm: null,
      comp_max_mm: null,
      larg_min_mm: null,
      larg_max_mm: null,
      alt_min_mm: null,
      alt_max_mm: null,
    }),
    "—",
  );
});
