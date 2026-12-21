/**
 * Porte de S1 src/lib/aprovacoes.functions.ts — aprovação digital de arte.
 * - Gerar link: exige login (RLS: quem trabalha com S.O.D.).
 * - Portal público (/aprovar-arte/$token): sem login; cada chamada valida o
 *   token e só então usa a chave de serviço, no servidor.
 * - Novo (plano §5): decisão registrada na visão do cliente da ficha F8, que no
 *   S1 só mostrava uma mensagem e não gravava.
 * - E-mail de aviso pelo Resend (RESEND_API_KEY, RESEND_FROM,
 *   APROVACAO_NOTIFY_EMAILS). Sem as variáveis, a decisão é gravada e o e-mail
 *   não sai (fica registrado no log do servidor).
 */
import { createServerFn } from "@tanstack/react-start";
import { exigirLogin } from "@/lib/supabase/middleware";

export type PaginaFace = "frente" | "verso" | "mascara_acabamento";
export type AprovacaoStatus = "pendente" | "aprovado" | "reprovado";

export interface Aprovacao {
  id: string;
  token: string;
  request_id: string;
  status: AprovacaoStatus;
  revisao: string | null;
  produto: string | null;
  validador_nome: string | null;
  validador_cargo: string | null;
  validado_em: string | null;
  justificativa: string | null;
  form_key: string;
  origem: "portal" | "interna";
  created_at: string;
}

export function tokenValido(t: unknown): string {
  if (typeof t !== "string" || !/^[a-zA-Z0-9]{24,64}$/.test(t)) throw new Error("Link inválido.");
  return t;
}

export function texto(v: unknown, max: number, obrigatorio = false): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (obrigatorio && !s) throw new Error("Preencha todos os campos obrigatórios.");
  if (s.length > max) throw new Error("Texto muito longo.");
  return s;
}

/** Token longo e imprevisível (64 caracteres hexadecimais). */
export function novoToken(): string {
  return (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "");
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Cria o link de aprovação para um componente (produto::componente) da F8. */
export const createAprovacaoFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator(
    (d: { requestId: string; formKey: string; revisao?: string; produto?: string }) => ({
      requestId: texto(d?.requestId, 120, true),
      formKey: texto(d?.formKey, 300, true),
      revisao: texto(d?.revisao, 40),
      produto: texto(d?.produto, 300),
    }),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("aprovacoes_arte")
      .insert({
        token: novoToken(),
        request_id: data.requestId,
        form_key: data.formKey,
        revisao: data.revisao || null,
        produto: data.produto || null,
      })
      .select("*")
      .single();
    if (error) {
      console.error("[aprovacao] criar:", error);
      throw new Error("Falha ao gerar link de aprovação.");
    }
    return row as Aprovacao;
  });

/**
 * Visão do cliente na ficha F8 (com login): Aprovar/Reprovar agora gravam uma
 * aprovação já decidida, com o usuário logado como validador.
 */
export const decisaoInternaArteFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator(
    (d: {
      requestId: string;
      formKey: string;
      revisao?: string;
      produto?: string;
      status: "aprovado" | "reprovado";
      comentario?: string;
    }) => {
      if (d?.status !== "aprovado" && d?.status !== "reprovado") throw new Error("Decisão inválida.");
      const comentario = texto(d.comentario, 3000);
      if (d.status === "reprovado" && !comentario)
        throw new Error("Descreva o motivo da reprovação no campo de comentários.");
      return {
        requestId: texto(d.requestId, 120, true),
        formKey: texto(d.formKey, 300, true),
        revisao: texto(d.revisao, 40),
        produto: texto(d.produto, 300),
        status: d.status,
        comentario,
      };
    },
  )
  .handler(async ({ data, context }) => {
    const { data: acesso } = await context.supabase.rpc("meu_acesso");
    const a = (acesso ?? {}) as { nome?: string | null; email?: string | null; setor?: string | null };
    const validado_em = new Date().toISOString();
    const { data: row, error } = await context.supabase
      .from("aprovacoes_arte")
      .insert({
        token: novoToken(),
        request_id: data.requestId,
        form_key: data.formKey,
        revisao: data.revisao || null,
        produto: data.produto || null,
        status: data.status,
        validador_nome: a.nome || a.email || "Usuário do sistema",
        validador_cargo: a.setor ?? null,
        validador_email: a.email ?? null,
        justificativa: data.comentario || null,
        validado_em,
        origem: "interna",
        ip_ou_user_agent: "Visão do cliente na ficha F8",
      })
      .select("*")
      .single();
    if (error) {
      console.error("[aprovacao] decisão interna:", error);
      throw new Error("Não foi possível registrar a decisão.");
    }
    await notificarAprovacaoArte({
      status: data.status,
      nome: a.nome || a.email || "Usuário do sistema",
      email: a.email ?? "",
      produto: data.produto,
      revisao: data.revisao,
      justificativa: data.comentario,
      validado_em,
    });
    return row as Aprovacao;
  });

async function admin() {
  const { supabaseAdmin } = await import("@/lib/supabase/admin.server");
  return supabaseAdmin;
}

async function carregarPorToken(token: string) {
  const sb = await admin();
  const { data, error } = await sb.from("aprovacoes_arte").select("*").eq("token", token).maybeSingle();
  if (error || !data) throw new Error("Link de aprovação não encontrado ou expirado.");
  return { sb, aprov: data as Aprovacao & Record<string, unknown> };
}

type Cor = { cromia?: boolean; pantoneList?: string[]; tintaBrancaSilk?: boolean; tintaEspecialOutra?: string };
export function cores(c?: Cor): string[] {
  if (!c) return [];
  const out: string[] = [];
  if (c.cromia) out.push("CMYK");
  for (const p of c.pantoneList ?? []) out.push(`PANTONE ${p.replace(/^PANTONE\s+/i, "").trim() || p}`);
  if (c.tintaBrancaSilk) out.push("Branco Silk");
  if (c.tintaEspecialOutra?.trim()) out.push(c.tintaEspecialOutra.trim());
  return out;
}

/** Bucket do arquivo: herdado da engenharia da S.O.D. (request-files) ou da F8 (system-assets). */
export function bucketDoArquivo(path: string): string {
  return path.startsWith("engineering/") ? "request-files" : "system-assets";
}

/** Dados públicos do portal: apenas informações comerciais/arte, sem ruído de fábrica. */
export const getAprovacaoPublicFn = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string }) => ({ token: tokenValido(d?.token) }))
  .handler(async ({ data }) => {
    const { sb, aprov } = await carregarPorToken(data.token);
    const { data: req } = await sb
      .from("requests")
      .select("client, items, f8")
      .eq("id", aprov.request_id)
      .maybeSingle();
    const f8 = (req?.f8 ?? {}) as { forms?: Record<string, Record<string, unknown>> };
    const compName = aprov.form_key.split("::").slice(1).join("::") || aprov.form_key;
    const f = (f8.forms?.[aprov.form_key] ?? f8.forms?.[compName] ?? {}) as Record<string, any>;
    const client = (req?.client ?? {}) as { name?: string; companyName?: string; nomeFantasia?: string };

    async function sign(path?: string | null) {
      if (!path || typeof path !== "string") return null;
      const { data: s } = await sb.storage.from(bucketDoArquivo(path)).createSignedUrl(path, 60 * 60 * 6);
      return s?.signedUrl ?? null;
    }
    const lados = String(f.ladosImpressao ?? "");
    const duplex = /verso|4x4|frente e/i.test(lados);
    const paginas: { face: PaginaFace; titulo: string; url: string }[] = [];
    const frente = await sign(f.artAssetPath);
    if (frente) paginas.push({ face: "frente", titulo: "Arte — Frente", url: frente });
    const verso = duplex || f.artVersoPath ? await sign(f.artVersoPath) : null;
    if (verso) paginas.push({ face: "verso", titulo: "Arte — Verso", url: verso });
    const mascara = await sign(f.ferramentalPath);
    if (mascara) paginas.push({ face: "mascara_acabamento", titulo: "Máscara de Acabamentos", url: mascara });

    const dim = (...v: unknown[]) =>
      v
        .map((x) => String(x ?? "").trim())
        .filter(Boolean)
        .join(" × ");
    const { data: comentarios } = await sb
      .from("aprovacoes_comentarios")
      .select("id, pagina_face, pos_x, pos_y, comentario, autor_nome, created_at")
      .eq("aprovacao_id", aprov.id)
      .order("created_at");

    return {
      status: aprov.status,
      revisao: aprov.revisao ?? "",
      validador: aprov.validador_nome
        ? {
            nome: aprov.validador_nome,
            cargo: aprov.validador_cargo ?? "",
            email: String(aprov.validador_email ?? ""),
          }
        : null,
      validadoEm: aprov.validado_em,
      justificativa: aprov.justificativa ?? "",
      resumo: {
        cliente: client.nomeFantasia || client.name || client.companyName || "",
        produto: String(f.produto || aprov.produto || compName),
        componente: compName,
        representante: String(f.representante ?? ""),
        fechamento: String(f.fechamento ?? ""),
        modelo: String(f.modeloEmbalagem ?? ""),
        substrato: String(f.substratoReal ?? ""),
        formatoAberto: dim(f.formatoAbertoX, f.formatoAbertoY),
        formatoFechado: dim(f.formatoFechadoX, f.formatoFechadoY, f.formatoFechadoZ),
        codigoFaca: String(f.codigoFaca ?? ""),
        tipoImpressao: String(f.tipoImpressao ?? ""),
        lados,
        refCor: String(f.referenciaCor ?? ""),
        coresFrente: cores(f.frente),
        coresVerso: duplex ? cores(f.verso) : [],
        acabamentos: [
          ...((f.acabamentos as string[]) ?? []),
          ...((f.acabamentosVerso as string[]) ?? []).map((a) => `${a} (Verso)`),
        ],
        formatoCliche: String(f.formatoHotRelevo ?? ""),
        observacoes: String(f.acabamentosObs ?? ""),
      },
      paginas,
      comentarios: (comentarios ?? []) as {
        id: string;
        pagina_face: PaginaFace;
        pos_x: number | null;
        pos_y: number | null;
        comentario: string;
        autor_nome: string | null;
        created_at: string;
      }[],
    };
  });

async function exigirPendente(token: string) {
  const ctx = await carregarPorToken(token);
  if (ctx.aprov.status !== "pendente") throw new Error("Esta conferência já foi finalizada.");
  return ctx;
}

export const addComentarioPublicFn = createServerFn({ method: "POST" })
  .inputValidator(
    (d: { token: string; face: PaginaFace; x: number | null; y: number | null; comentario: string; autor: string }) => {
      if (!["frente", "verso", "mascara_acabamento"].includes(d?.face)) throw new Error("Página inválida.");
      const pos = (v: unknown) => (typeof v === "number" && v >= 0 && v <= 100 ? v : null);
      return {
        token: tokenValido(d.token),
        face: d.face,
        x: pos(d.x),
        y: pos(d.y),
        comentario: texto(d.comentario, 2000, true),
        autor: texto(d.autor, 120),
      };
    },
  )
  .handler(async ({ data }) => {
    const { sb, aprov } = await exigirPendente(data.token);
    const { data: row, error } = await sb
      .from("aprovacoes_comentarios")
      .insert({
        aprovacao_id: aprov.id,
        pagina_face: data.face,
        pos_x: data.x,
        pos_y: data.y,
        comentario: data.comentario,
        autor_nome: data.autor || null,
      })
      .select("id, pagina_face, pos_x, pos_y, comentario, autor_nome, created_at")
      .single();
    if (error) throw new Error("Falha ao salvar comentário.");
    return row as {
      id: string;
      pagina_face: PaginaFace;
      pos_x: number | null;
      pos_y: number | null;
      comentario: string;
      autor_nome: string | null;
      created_at: string;
    };
  });

export const decidirAprovacaoPublicFn = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      token: string;
      status: "aprovado" | "reprovado";
      nome: string;
      cargo: string;
      email: string;
      justificativa?: string;
    }) => {
      if (d?.status !== "aprovado" && d?.status !== "reprovado") throw new Error("Decisão inválida.");
      const email = texto(d.email, 200, true);
      if (!EMAIL_RE.test(email)) throw new Error("E-mail inválido.");
      const justificativa = texto(d.justificativa, 3000);
      if (d.status === "reprovado" && !justificativa) throw new Error("Informe a justificativa da reprovação.");
      return {
        token: tokenValido(d.token),
        status: d.status,
        nome: texto(d.nome, 160, true),
        cargo: texto(d.cargo, 160, true),
        email,
        justificativa,
      };
    },
  )
  .handler(async ({ data }) => {
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const { sb, aprov } = await exigirPendente(data.token);
    const ua = (getRequestHeader("user-agent") ?? "").slice(0, 300);
    const ip = getRequestHeader("x-forwarded-for") ?? getRequestHeader("x-real-ip") ?? "";
    const validado_em = new Date().toISOString();
    const { error } = await sb
      .from("aprovacoes_arte")
      .update({
        status: data.status,
        validador_nome: data.nome,
        validador_cargo: data.cargo,
        validador_email: data.email,
        justificativa: data.justificativa || null,
        validado_em,
        ip_ou_user_agent: `${ip} | ${ua}`.slice(0, 400),
      })
      .eq("id", aprov.id)
      .eq("status", "pendente");
    if (error) throw new Error("Falha ao registrar decisão.");
    await notificarAprovacaoArte({
      ...data,
      produto: aprov.produto ?? "",
      revisao: aprov.revisao ?? "",
      validado_em,
    });
    return { ok: true, validadoEm: validado_em };
  });

/** Assunto e corpo do e-mail de aviso (igual ao S1). */
export function mensagemAviso(d: {
  status: string;
  nome: string;
  produto: string;
  revisao: string;
  justificativa: string;
  validado_em: string;
}) {
  const assunto = `Arte ${d.status === "aprovado" ? "APROVADA" : "REPROVADA"} — ${d.produto} ${d.revisao}`.trim();
  const corpo = `${assunto}\nValidador: ${d.nome}\nData: ${new Date(d.validado_em).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
  })}${d.justificativa ? `\nJustificativa: ${d.justificativa}` : ""}`;
  return { assunto, corpo };
}

/** Envia o aviso pelo Resend. Sem RESEND_API_KEY/RESEND_FROM, só registra no log. */
async function notificarAprovacaoArte(d: {
  status: string;
  nome: string;
  email: string;
  produto: string;
  revisao: string;
  justificativa: string;
  validado_em: string;
}) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  const extras = (process.env.APROVACAO_NOTIFY_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const { assunto, corpo } = mensagemAviso(d);
  const para = [d.email, ...extras].filter((e) => EMAIL_RE.test(e));
  if (!key || !from) {
    console.warn("[aprovacao] RESEND_API_KEY ou RESEND_FROM não configurados; e-mail não enviado:", assunto);
    return;
  }
  if (!para.length) return;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: para, subject: assunto, text: corpo }),
    });
    if (!res.ok) console.error("[aprovacao] Resend falhou:", res.status);
  } catch (e) {
    console.error("[aprovacao] erro no envio:", e);
  }
}
