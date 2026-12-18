import { test } from "vitest";
import { ok } from "node:assert";
import { applyRules, MODELS, type Config } from "./pricing";

test("Laminação P.E. Brilho permanece selecionada em Cartucho quando o cadastro a habilita", () => {
  const modelId = MODELS.find((m) => m.category === "cartucho")!.id;
  const cfg = { modelId, finishings: ["lam-pe-brilho"], material: "" } as unknown as Config;
  ok(applyRules(cfg, { allowedFinishingIds: ["lam-pe-brilho"] }).config.finishings.includes("lam-pe-brilho"));
  ok(applyRules(cfg).config.finishings.includes("lam-pe-brilho"));
  ok(!applyRules(cfg, { allowedFinishingIds: [] }).config.finishings.includes("lam-pe-brilho"));
});
