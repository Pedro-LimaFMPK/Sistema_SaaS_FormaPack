import { defineConfig } from "vitest/config";
import tsConfigPaths from "vite-tsconfig-paths";

// Só os testes do sistema novo (legado/ fica de fora). Sem os plugins do app.
export default defineConfig({
  plugins: [tsConfigPaths()],
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
