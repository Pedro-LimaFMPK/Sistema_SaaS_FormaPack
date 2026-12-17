import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

/**
 * Modo prévia (só `npm run dev`): serve os CSVs de docs/dados/seeds em /__previa/seeds/.
 * `apply: "serve"` garante que nada disso entra no build de produção.
 */
function seedsDaPrevia(): Plugin {
  const pasta = resolve(import.meta.dirname, "docs/dados/seeds");
  return {
    name: "formapack-seeds-previa",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__previa/seeds", async (req, res) => {
        const nome = (req.url ?? "").replace(/^\//, "").split("?")[0] ?? "";
        if (!/^[a-z_]+\.csv$/.test(nome)) {
          res.statusCode = 404;
          res.end();
          return;
        }
        try {
          const csv = await readFile(resolve(pasta, nome), "utf8");
          res.setHeader("content-type", "text/csv; charset=utf-8");
          res.end(csv);
        } catch {
          res.statusCode = 404;
          res.end();
        }
      });
    },
  };
}

// Funções de servidor e SSR rodam na Vercel (D-004/D-005), região São Paulo (vercel.json).
export default defineConfig({
  plugins: [
    seedsDaPrevia(),
    tsConfigPaths(),
    tailwindcss(),
    tanstackStart(),
    nitro({ preset: "vercel" }),
    viteReact(),
  ],
});
