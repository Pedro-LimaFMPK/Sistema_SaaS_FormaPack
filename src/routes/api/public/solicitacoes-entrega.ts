import { createFileRoute } from "@tanstack/react-router";
import { tokenValido, validarCorpo } from "@/lib/s2/solicitacoes-api";

/**
 * API pública do robô (Apps Script) que cria solicitações de entrega.
 * Porte de S2 /api/public/solicitacoes-entrega: mesmo corpo e resposta.
 * Chave obrigatória no cabeçalho `x-api-token`, igual a APPS_SCRIPT_API_TOKEN
 * (sem valor padrão; sem a variável, toda chamada é recusada).
 */
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const Route = createFileRoute("/api/public/solicitacoes-entrega")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!tokenValido(process.env.APPS_SCRIPT_API_TOKEN, request.headers.get("x-api-token"))) {
          return json({ ok: false, error: "Token inválido" }, 401);
        }

        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return json({ ok: false, error: "JSON inválido" }, 400);
        }

        const v = validarCorpo(raw);
        if (!v.ok) return json({ ok: false, error: "Dados inválidos", details: v.problemas }, 400);

        const { supabaseAdmin } = await import("@/lib/supabase/admin.server");
        const { data, error } = await supabaseAdmin
          .from("delivery_requests")
          .insert(v.linhas)
          .select("id, client_name, delivery_date");

        if (error) {
          console.error("[apps-script] insert error", error.message);
          return json({ ok: false, error: "Falha ao gravar solicitação" }, 500);
        }

        return json({ ok: true, inserted: data?.length ?? 0, records: data });
      },
    },
  },
});
