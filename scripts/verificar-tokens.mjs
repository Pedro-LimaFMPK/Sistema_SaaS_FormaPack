// Confere que o código em src/ não tem cor, fonte ou raio fixo (docs/10-design-system.md).
// globals.css é a exceção: é onde os tokens vivem.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const RAIZ = "src";
const EXCECOES = new Set([
  "src/styles/globals.css",
  "src/routeTree.gen.ts",
  // HTML do relatório de faturamento enviado por e-mail (S2): cliente de e-mail
  // não lê os tokens do app, as cores vão em estilo inline. Não é interface.
  "src/lib/s2/faturamento-report.ts",
  "src/lib/s2/faturamento-report.test.ts",
  // Romaneio e etiquetas impressos (janela de impressão), como src/lib/s1.
  "src/lib/s2/impressao.ts",
]);
const PADROES = [
  { nome: "cor hexadecimal", re: /#[0-9a-fA-F]{3,8}\b(?![\w-])/g },
  { nome: "cor rgb/hsl", re: /\b(?:rgba?|hsla?|oklch)\(/g },
  { nome: "valor arbitrário do Tailwind com px", re: /\[[^\]]*\d+px[^\]]*\]/g },
  { nome: "fonte fixa", re: /font-family\s*:/g },
];

function arquivos(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? arquivos(p) : [p];
  });
}

let erros = 0;
for (const arq of arquivos(RAIZ)) {
  const rel = relative(".", arq).replaceAll("\\", "/");
  // src/lib/s1: código do S1 (PDFs e documentos impressos), não é interface.
  if (EXCECOES.has(rel) || rel.startsWith("src/lib/s1/") || !/\.(tsx?|css)$/.test(rel)) continue;
  readFileSync(arq, "utf8")
    .split("\n")
    .forEach((linha, i) => {
      for (const { nome, re } of PADROES) {
        if (linha.match(re)) {
          erros++;
          console.error(`${rel}:${i + 1}  ${nome}: ${linha.trim()}`);
        }
      }
    });
}
if (erros) {
  console.error(`\n${erros} valor(es) fixo(s). Use os tokens do design system.`);
  process.exit(1);
}
console.log("Nenhum valor fixo encontrado em src/.");
