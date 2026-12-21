import { describe, expect, it } from "vitest";
import { situacaoVencimento } from "./gestao";
import { escalaEtiqueta, escapeHtml, htmlEtiquetaAvulsa } from "./impressao";

describe("etiqueta avulsa", () => {
  it("reduz a fonte conforme o tamanho do título", () => {
    expect(escalaEtiqueta(10).titlePt).toBe(30);
    expect(escalaEtiqueta(30).titlePt).toBe(22);
    expect(escalaEtiqueta(60).titlePt).toBe(16);
    expect(escalaEtiqueta(200).titlePt).toBe(12);
  });

  it("escapa o texto digitado e repete a etiqueta por cópia", () => {
    const html = htmlEtiquetaAvulsa({
      logo: null,
      issuerName: "Forma <Pack>",
      title: 'AVCB "Sede"',
      subtitle: "",
      copies: 3,
      imprimir: false,
    });
    expect(html).toContain("Forma &lt;Pack&gt;");
    expect(html).toContain("AVCB &quot;Sede&quot;");
    expect(html.match(/class="label"/g)).toHaveLength(3);
    expect(html).not.toContain("window.print");
  });

  it('escapeHtml cobre & < > "', () => {
    expect(escapeHtml('a&b<c>"')).toBe("a&amp;b&lt;c&gt;&quot;");
  });
});

describe("planner de vencimentos", () => {
  it("classifica vencido, no mês e futuro", () => {
    expect(situacaoVencimento("2026-12-01", "2026-12-21", "2026-12")).toBe("vencido");
    expect(situacaoVencimento("2026-12-30", "2026-12-21", "2026-12")).toBe("no-mes");
    expect(situacaoVencimento("2027-01-10", "2026-12-21", "2026-12")).toBe("futuro");
  });
});
