import { describe, expect, it } from "vitest";
import { parseChaveAcesso, parseNotaJaXml, sha256Hex } from "./nota-ja-xml";

const SAMPLE_NFE = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc>
  <NFe>
    <infNFe Id="NFe35261112345678000199550010000012341000001234">
      <ide>
        <nNF>1234</nNF>
        <serie>1</serie>
        <dhEmi>2026-11-15T10:20:00-03:00</dhEmi>
      </ide>
      <emit>
        <CNPJ>12345678000199</CNPJ>
        <xNome>FORMA PACK EMBALAGENS LTDA</xNome>
      </emit>
      <dest>
        <CNPJ>98765432000110</CNPJ>
        <xNome>CLIENTE EXEMPLO SA</xNome>
      </dest>
      <det nItem="1"><prod><CFOP>5102</CFOP></prod></det>
      <total>
        <ICMSTot>
          <vProd>2000.00</vProd>
          <vICMS>240.00</vICMS>
          <vST>0.00</vST>
          <vIPI>0.00</vIPI>
          <vPIS>33.00</vPIS>
          <vCOFINS>152.00</vCOFINS>
          <vNF>2000.00</vNF>
        </ICMSTot>
      </total>
      <cobr><dup><dVenc>2026-12-15</dVenc></dup></cobr>
    </infNFe>
  </NFe>
  <protNFe><infProt><nProt>135260000123456</nProt><cStat>100</cStat></infProt></protNFe>
</nfeProc>`;

const SAMPLE_CANCEL_EVENT = `<?xml version="1.0" encoding="UTF-8"?>
<procEventoNFe>
  <evento>
    <infEvento>
      <chNFe>35261112345678000199550010000012341000001234</chNFe>
      <dhEvento>2026-11-28T14:30:00-03:00</dhEvento>
      <tpEvento>110111</tpEvento>
      <detEvento>
        <descEvento>Cancelamento</descEvento>
        <nProt>135260000123456</nProt>
        <xJust>Erro no valor unitário faturado ao cliente</xJust>
      </detEvento>
    </infEvento>
  </evento>
</procEventoNFe>`;

describe("parseNotaJaXml", () => {
  it("extrai dados fiscais completos de XML de NF-e autorizada", () => {
    const res = parseNotaJaXml(SAMPLE_NFE);
    expect(res.status_nota).toBe("Autorizada");
    expect(res.tipo_nota).toBe("Produto");
    expect(res.numero_nf).toBe("1234");
    expect(res.serie).toBe("1");
    expect(res.chave_acesso).toBe("35261112345678000199550010000012341000001234");
    expect(res.protocolo).toBe("135260000123456");
    expect(res.empresa_emissora).toBe("FORMA PACK EMBALAGENS LTDA");
    expect(res.cnpj_emissor).toBe("12345678000199");
    expect(res.cliente_nome).toBe("CLIENTE EXEMPLO SA");
    expect(res.cliente_cnpj).toBe("98765432000110");
    expect(res.data_emissao).toBe("2026-11-15");
    expect(res.data_vencimento).toBe("2026-12-15");
    expect(res.cfop).toBe("5102");
    expect(res.valor_total_nf).toBe(2000);
    expect(res.valor_icms).toBe(240);
    expect(res.nome_imposto).toBe("ICMS + PIS/COFINS");
  });

  it("detecta cancelamento, justificativa e extrai número/série/CNPJ pela chave de acesso", () => {
    const res = parseNotaJaXml(SAMPLE_CANCEL_EVENT);
    expect(res.status_nota).toBe("Cancelada");
    expect(res.justificativa_cancelamento).toBe("Erro no valor unitário faturado ao cliente");
    expect(res.numero_nf).toBe("1234");
    expect(res.serie).toBe("1");
    expect(res.cnpj_emissor).toBe("12345678000199");
    expect(res.chave_acesso).toBe("35261112345678000199550010000012341000001234");
  });

  it("retorna null para chave de acesso com tamanho inválido e gera SHA-256 hex", async () => {
    expect(parseChaveAcesso("123")).toBeNull();
    const buf = new TextEncoder().encode("xml-test").buffer;
    const hash = await sha256Hex(buf);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
  });
});
