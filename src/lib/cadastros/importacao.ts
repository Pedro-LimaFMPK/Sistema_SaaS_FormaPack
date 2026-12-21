/**
 * Importação de clientes por planilha — porte do Importer de S1 cadastros.tsx.
 * Mesmo fluxo: mapeamento automático de colunas por apelidos, limpeza de vazios,
 * deduplicação dentro do arquivo e resolução do cliente existente por
 * código → CNPJ → id (UPDATE), senão INSERT. Adaptado às colunas do banco novo.
 *
 * Representante (D-028): as colunas "Negociante", "Representante" ou "Vendedor"
 * da planilha viram `representante_nome`; a tela resolve o nome para um cadastro
 * de `representantes` (criando os que não existem) e grava `representante_id`.
 */
import { digitos } from "@/lib/gravacao";
import {
  diasDaCondicao,
  interpretarFaturamento,
  nomeCanonicoRepresentante,
  separarEmails,
  separarNegociante,
} from "./clientes";

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** Campos de destino (na tela) e os apelidos de coluna que os reconhecem. */
export const APELIDOS_COLUNA: Record<string, string[]> = {
  id: ["id", "uuid"],
  codigo: ["codigocliente", "codigo", "codcliente", "cod"],
  razao_social: ["razaosocial", "razao", "nome", "cliente", "nomecliente"],
  nome_fantasia: ["nomefantasia", "fantasia", "marca"],
  documento: [
    "cnpj",
    "cnpjcpf",
    "cpfcnpj",
    "documento",
    "cnpjnormalizado",
    "cnpjsemformatacao",
    "cnpjdigitos",
  ],
  inscricao_estadual: ["inscricaoestadual", "ie", "inscestadual"],
  negociante: ["negociante"],
  empresa: ["empresa"],
  representante: ["representante", "vendedor", "representantecomercial"],
  comissao_pct: ["comissao", "comissaopercent", "comissao%", "comissaopct"],
  endereco_fiscal: ["enderecofiscal", "endereco", "logradouro"],
  endereco_entrega: ["enderecoentrega", "entrega", "enderecodeentrega"],
  emails: ["emails", "email", "emailnfe", "emailcobranca", "emaildenfe"],
  condicao_pagamento: ["condicaopagamento", "condicaodepagamento", "pagamento", "condpagto"],
  faturamento: ["faturamento", "tipofaturamento"],
  uf_faturamento: ["estadofaturamento", "estado", "uffaturamento"],
  cidade: ["cidade", "municipio"],
  uf: ["uf"],
};
export const CAMPOS_DESTINO = Object.keys(APELIDOS_COLUNA);

export function mapearAutomatico(cabecalhos: string[]): Record<string, string> {
  const mapa: Record<string, string> = {};
  for (const h of cabecalhos) {
    const n = norm(h);
    for (const [campo, apelidos] of Object.entries(APELIDOS_COLUNA)) {
      if (Object.values(mapa).includes(campo)) continue;
      if (apelidos.includes(n)) {
        mapa[h] = campo;
        break;
      }
    }
  }
  return mapa;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const limpar = (v: unknown) => {
  const s = String(v ?? "").trim();
  return !s || ["0", "nan", "null", "none", "undefined"].includes(s.toLowerCase()) ? null : s;
};

export type RegistroImportacao = Record<string, unknown> & { razao_social: string };

/** Planilha + mapeamento → registros prontos para o banco, sem duplicar dentro do arquivo. */
export function montarRegistros(
  linhas: Record<string, unknown>[],
  mapa: Record<string, string>,
): RegistroImportacao[] {
  const registros = linhas
    .map((linha) => {
      const o: Record<string, unknown> = {};
      for (const [cab, campo] of Object.entries(mapa)) {
        if (!campo) continue;
        const v = limpar(linha[cab]);
        switch (campo) {
          case "id":
            if (v && UUID.test(v)) o.id = v.toLowerCase();
            break;
          case "codigo":
            if (v) o.codigo = v.toUpperCase();
            break;
          case "documento": {
            const d = digitos(v);
            o.documento = d || null;
            o.tipo_documento = d.length === 14 ? "cnpj" : d.length === 11 ? "cpf" : null;
            if (!o.tipo_documento) o.documento = null;
            break;
          }
          case "comissao_pct":
            o.comissao_pct =
              Number(
                String(v ?? "")
                  .replace("%", "")
                  .replace(",", "."),
              ) || 0;
            break;
          case "emails":
            o.emails = separarEmails(v ?? "");
            break;
          case "negociante": {
            o.negociante_original = v;
            const neg = separarNegociante(v);
            o.empresa = neg.empresa;
            if (neg.representante && !o.representante_nome)
              o.representante_nome = neg.representante;
            break;
          }
          case "representante":
            // Coluna própria tem prioridade sobre o que veio do negociante.
            if (v) o.representante_nome = nomeCanonicoRepresentante(v);
            break;
          case "faturamento":
            o.faturamento_original = v;
            o.tipo_faturamento = interpretarFaturamento(v);
            break;
          case "condicao_pagamento":
            o.condicao_pagamento = v;
            o.condicao_pagamento_dias = diasDaCondicao(v);
            break;
          case "uf":
          case "uf_faturamento":
            o[campo] = v ? v.toUpperCase().slice(0, 2) : null;
            break;
          case "empresa":
            o.empresa =
              v && /cubo/i.test(v) ? "Cubo In Box" : v && /forma/i.test(v) ? "Formapack" : null;
            break;
          default:
            o[campo] = v;
        }
      }
      o.arquivado = false;
      return o;
    })
    .filter((o): o is RegistroImportacao => !!String(o.razao_social ?? "").trim());

  // Dedup pela mesma chave de resolução (código → id → CNPJ), como no S1.
  const porChave = new Map<string, RegistroImportacao>();
  registros.forEach((o, i) => {
    const chave = o.codigo
      ? `cod:${o.codigo}`
      : o.id
        ? `id:${o.id}`
        : o.documento
          ? `doc:${o.documento}`
          : `__${i}`;
    porChave.set(chave, { ...porChave.get(chave), ...o });
  });
  return [...porChave.values()];
}

export type ClienteExistente = { id: string; codigo: string | null; documento: string | null };

/** Cliente já cadastrado que corresponde ao registro: código → CNPJ → id. */
export function resolverAlvo(
  registro: RegistroImportacao,
  existentes: ClienteExistente[],
): ClienteExistente | null {
  const porCodigo = new Map(existentes.filter((c) => c.codigo).map((c) => [c.codigo!, c]));
  const porDoc = new Map(existentes.filter((c) => c.documento).map((c) => [c.documento!, c]));
  const porId = new Map(existentes.map((c) => [c.id, c]));
  return (
    (registro.codigo ? porCodigo.get(String(registro.codigo)) : undefined) ??
    (registro.documento ? porDoc.get(String(registro.documento)) : undefined) ??
    (registro.id ? porId.get(String(registro.id)) : undefined) ??
    null
  );
}

/**
 * Corpo do UPDATE/INSERT: sem a PK; não apaga CNPJ existente quando a planilha não traz.
 * `idRepresentante` resolve o `representante_nome` da planilha para o cadastro.
 */
export function corpoGravacao(
  registro: RegistroImportacao,
  alvo: ClienteExistente | null,
  idRepresentante: (nome: string) => string | undefined = () => undefined,
) {
  const { id, representante_nome, ...corpo } = registro;
  if (typeof representante_nome === "string" && representante_nome) {
    const rep = idRepresentante(representante_nome);
    if (rep) (corpo as Record<string, unknown>).representante_id = rep;
  }
  if (alvo && corpo.documento == null) {
    delete corpo.documento;
    delete corpo.tipo_documento;
  }
  if (!alvo) {
    if (typeof id === "string") (corpo as Record<string, unknown>).id = id;
    // Cliente novo sem fantasia recebe a razão social (a coluna é obrigatória).
    if (!corpo.nome_fantasia) corpo.nome_fantasia = corpo.razao_social;
  }
  return corpo;
}
