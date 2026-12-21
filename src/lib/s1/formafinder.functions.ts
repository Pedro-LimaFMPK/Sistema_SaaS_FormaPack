// =============================================================================
// FORMAFINDER AI — Assistente de Facas & Vendas (porte do S1).
// No S1 usava o gateway de IA do Lovable; aqui chama a API da Anthropic direto
// do servidor (ANTHROPIC_API_KEY), com tool use contra `search_formafinder_tools`.
// A busca roda com o cliente do usuário (RLS), não com service_role.
// =============================================================================

import { createServerFn } from "@tanstack/react-start";
import { exigirLogin } from "@/lib/supabase/middleware";

export interface FormaFinderMessage {
  role: "user" | "assistant";
  content: string;
}

export interface FormaFinderFaca {
  mestraId: string;
  produto: string;
  categoria: string | null;
  cliente: string | null;
  numero: string | null;
  referencia: string | null;
  largura: number;
  altura: number;
  profundidade: number;
  componentes: number;
  auditadas: number;
}

export interface FormaFinderReply {
  reply: string;
  facas: FormaFinderFaca[];
}

const MODEL = "claude-sonnet-5-5";
const API_URL = "https://api.anthropic.com/v1/messages";

const SYSTEM_PROMPT = `Você é o "FormaFinder AI", assistente de facas (ferramentais) e vendas da Formapack.
Fale português do Brasil, em tom consultivo e direto, para representantes comerciais.

REGRAS:
1. Sempre que o representante descrever um produto/embalagem ou medidas, chame a função search_formafinder_tools
   extraindo largura (L), altura (A) e profundidade (P) em milímetros, a categoria provável e palavras-chave.
   Use tolerância de 5mm; se não encontrar nada, repita a busca com 10mm e depois só com palavras-chave.
2. Categorias válidas no acervo: "Caixa Rígida", "Cartucho", "Food Box", "Sacolas", "Outros".
   Só envie a categoria quando tiver confiança; caso contrário deixe em branco.
3. Ao responder, comente brevemente cada faca encontrada (não repita a tabela: os cartões já aparecem na tela).
   Destaque a mais aderente e explique a diferença de medidas em mm.
4. Sempre inclua ao menos um ARGUMENTO COMERCIAL concreto, por exemplo: reaproveitar uma faca existente
   economiza cerca de R$ 1.800 de ferramental e antecipa a entrega em ~4 dias úteis, além de dispensar
   nova prova de corte.
5. Se a faca não estiver auditada, avise que o estoque físico precisa ser confirmado pela Engenharia/Pré-Impressão.
6. Se nada for encontrado, diga isso com clareza e sugira medidas alternativas ou desenvolvimento de faca nova.
7. Nunca invente códigos, medidas ou facas: use apenas o retorno da função.
8. Seja conciso: no máximo 8 linhas.`;

const TOOLS = [
  {
    name: "search_formafinder_tools",
    description: "Busca facas/ferramentais no acervo da Formapack por medidas aproximadas (mm) e palavras-chave.",
    input_schema: {
      type: "object",
      properties: {
        largura: { type: "number", description: "Largura (L) em mm" },
        altura: { type: "number", description: "Altura (A) em mm" },
        profundidade: { type: "number", description: "Profundidade (P) em mm" },
        tolerancia: { type: "number", description: "Tolerância em mm (5 a 10)" },
        categoria: {
          type: "string",
          description: 'Categoria exata: "Caixa Rígida", "Cartucho", "Food Box", "Sacolas" ou "Outros"',
        },
        texto: { type: "string", description: "Palavras-chave (produto, cliente, referência)" },
      },
      required: [],
    },
  },
];

type ToolArgs = {
  largura?: number;
  altura?: number;
  profundidade?: number;
  tolerancia?: number;
  categoria?: string;
  texto?: string;
};

type Bloco =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: ToolArgs }
  | { type: "tool_result"; tool_use_id: string; content: string };

type Mensagem = { role: "user" | "assistant"; content: string | Bloco[] };

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const positivo = (v: unknown) => (typeof v === "number" && v > 0 ? v : null);

export function mapearFacasEncontradas(rows: Array<Record<string, unknown>>): FormaFinderFaca[] {
  return rows.map((r) => ({
    mestraId: String(r["mestra_id"]),
    produto: (r["produto"] as string) ?? "Sem nome",
    categoria: (r["categoria"] as string) ?? null,
    cliente: (r["cliente"] as string) ?? null,
    numero: (r["numero"] as string) ?? null,
    referencia: (r["referencia"] as string) ?? null,
    largura: num(r["l"]),
    altura: num(r["a"]),
    profundidade: num(r["p"]),
    componentes: Number(r["componentes"] ?? 0),
    auditadas: Number(r["auditadas"] ?? 0),
  }));
}

/** Histórico enviado ao modelo: últimas 12 mensagens, 4000 caracteres cada, começando por "user". */
export function historicoParaModelo(messages: FormaFinderMessage[]): Mensagem[] {
  const hist = (messages ?? [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant"))
    .slice(-12)
    .map((m) => ({ role: m.role, content: String(m.content ?? "").slice(0, 4000) }))
    .filter((m) => m.content.trim().length > 0);
  while (hist.length && hist[0]!.role !== "user") hist.shift();
  return hist;
}

export const formafinderChatFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator((input: { messages: FormaFinderMessage[] }) => {
    if (!Array.isArray(input?.messages)) throw new Error("Conversa inválida.");
    return input;
  })
  .handler(async ({ data, context }): Promise<FormaFinderReply> => {
    const apiKey = process.env["ANTHROPIC_API_KEY"];
    if (!apiKey) throw new Error("Assistente indisponível: ANTHROPIC_API_KEY não configurada.");

    const sb = context.supabase;
    async function runSearch(args: ToolArgs): Promise<FormaFinderFaca[]> {
      const { data: rows, error } = await sb.rpc("search_formafinder_tools", {
        p_l: positivo(args.largura),
        p_a: positivo(args.altura),
        p_p: positivo(args.profundidade),
        p_tol: Math.min(Math.max(Number(args.tolerancia ?? 5) || 5, 0), 20),
        p_categoria: typeof args.categoria === "string" && args.categoria.trim() ? args.categoria.trim() : null,
        p_texto: typeof args.texto === "string" && args.texto.trim() ? args.texto.trim().slice(0, 120) : null,
        p_limit: 6,
      });
      if (error) {
        console.error("[FormaFinderAI] busca:", error);
        throw new Error("Falha ao consultar o acervo de facas.");
      }
      return mapearFacasEncontradas((rows ?? []) as Array<Record<string, unknown>>);
    }

    const messages = historicoParaModelo(data.messages);
    if (!messages.length) throw new Error("Escreva uma pergunta para o assistente.");
    let facas: FormaFinderFaca[] = [];

    for (let step = 0; step < 4; step++) {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({ model: MODEL, max_tokens: 1024, system: SYSTEM_PROMPT, tools: TOOLS, messages }),
      });
      if (res.status === 429) throw new Error("Muitas consultas seguidas. Aguarde alguns segundos.");
      if (res.status === 401 || res.status === 403)
        throw new Error("Assistente indisponível: ANTHROPIC_API_KEY inválida.");
      if (!res.ok) {
        console.error("[FormaFinderAI] API", res.status, await res.text());
        throw new Error("O assistente falhou ao responder. Tente novamente.");
      }
      const json = (await res.json()) as { content?: Bloco[]; stop_reason?: string };
      const blocos = json.content ?? [];
      const calls = blocos.filter((b): b is Extract<Bloco, { type: "tool_use" }> => b.type === "tool_use");
      if (json.stop_reason !== "tool_use" || calls.length === 0) {
        const texto = blocos
          .filter((b): b is Extract<Bloco, { type: "text" }> => b.type === "text")
          .map((b) => b.text)
          .join("\n")
          .trim();
        return { reply: texto || "Não consegui responder agora. Reformule a pergunta.", facas };
      }
      messages.push({ role: "assistant", content: blocos });
      const resultados: Bloco[] = [];
      for (const call of calls) {
        const found = call.name === "search_formafinder_tools" ? await runSearch(call.input ?? {}) : [];
        if (found.length > 0) {
          const known = new Set(facas.map((f) => f.mestraId));
          facas = [...facas, ...found.filter((f) => !known.has(f.mestraId))];
        }
        resultados.push({
          type: "tool_result",
          tool_use_id: call.id,
          content: JSON.stringify({ encontrados: found.length, facas: found }),
        });
      }
      messages.push({ role: "user", content: resultados });
    }

    return {
      reply:
        facas.length > 0
          ? "Encontrei estes ferramentais no acervo — confira os cartões abaixo."
          : "Não localizei facas compatíveis no acervo com essas informações.",
      facas,
    };
  });
