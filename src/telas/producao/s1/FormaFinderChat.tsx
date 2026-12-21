/** Porte de S1 src/components/FormaFinderChat.tsx — assistente FormaFinder (agora pela API da Anthropic). */
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Bot, Loader2, Send, X, Zap } from "lucide-react";
import {
  formafinderChatFn,
  type FormaFinderFaca,
  type FormaFinderMessage,
} from "@/lib/s1/formafinder.functions";
import { grupoToPrefill, listarComponentes, storeMolde, type FacaGrupo } from "@/lib/s1/facas";

interface ChatTurn {
  role: "user" | "assistant";
  content: string;
  facas?: FormaFinderFaca[];
}

const SUGESTOES = [
  "Preciso de um cartucho para perfume 30ml com 35x35x100mm",
  "Temos alguma cartela para produto de limpeza 110ml?",
  "Caixa rígida aproximadamente 200x150x80mm",
];

function facaToGrupo(f: FormaFinderFaca): FacaGrupo {
  return {
    mestraId: f.mestraId,
    produto: f.produto,
    categoria: f.categoria,
    cliente: f.cliente,
    numero: f.numero,
    referencia: f.referencia,
    largura: f.largura,
    altura: f.altura,
    profundidade: f.profundidade,
    componentes: f.componentes,
    auditadas: f.auditadas,
  };
}

export function FormaFinderChat() {
  const navigate = useNavigate();
  const askAi = useServerFn(formafinderChatFn);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      role: "assistant",
      content:
        "Olá! Descreva o produto e as medidas aproximadas (L x A x P em mm) que eu procuro no acervo de facas da Formapack.",
    },
  ]);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, loading]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function enviar(texto: string) {
    const pergunta = texto.trim();
    if (!pergunta || loading) return;
    const proximos: ChatTurn[] = [...turns, { role: "user", content: pergunta }];
    setTurns(proximos);
    setInput("");
    setLoading(true);
    try {
      const payload: FormaFinderMessage[] = proximos
        .filter((t) => t.content.trim().length > 0)
        .map((t) => ({ role: t.role, content: t.content }));
      const res = await askAi({ data: { messages: payload } });
      setTurns((prev) => [...prev, { role: "assistant", content: res.reply, facas: res.facas }]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Falha ao falar com o assistente.";
      toast.error(msg);
      setTurns((prev) => [...prev, { role: "assistant", content: `${msg}` }]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }

  async function usarMolde(f: FormaFinderFaca) {
    try {
      const rows = await listarComponentes(f.mestraId);
      storeMolde(grupoToPrefill(facaToGrupo(f), rows));
      setOpen(false);
      void navigate({ href: "/comercial/sod" });
    } catch {
      toast.error("Não foi possível carregar este molde.");
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 texto-body peso-medio text-primary-foreground shadow-lg transition hover:brightness-110"
        aria-label="Abrir Assistente de Facas AI"
      >
        <Bot className="h-4 w-4" />
        <span className="hidden sm:inline">Assistente de Facas AI</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            aria-label="Fechar assistente"
            onClick={() => setOpen(false)}
            className="flex-1 bg-foreground/30 backdrop-blur-[0.0625rem]"
          />
          <aside className="flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-lg">
            <header className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Bot className="h-4 w-4" />
                </span>
                <div>
                  <p className="texto-body peso-medio text-foreground">FormaFinder AI</p>
                  <p className="texto-small text-muted-foreground">
                    Assistente de Facas &amp; Vendas
                  </p>
                </div>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="rounded-md p-1.5 text-muted-foreground transition hover:bg-accent"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="border-b border-status-setup bg-status-setup-bg px-4 py-2 texto-small leading-snug text-status-setup-fg">
              Versão Beta — As sugestões de faca do assistente devem ser confirmadas com a
              Engenharia/Pré-Impressão antes do fechamento do pedido.
            </div>

            <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
              {turns.map((t, i) => (
                <div key={i} className="space-y-2">
                  {t.role === "user" ? (
                    <div className="flex justify-end">
                      <p className="max-w-[85%] whitespace-pre-wrap rounded-lg rounded-br-sm bg-primary px-3 py-2 texto-body text-primary-foreground">
                        {t.content}
                      </p>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap texto-body leading-relaxed text-foreground">
                      {t.content}
                    </p>
                  )}

                  {t.facas?.map((f) => {
                    const auditada = f.componentes > 0 && f.auditadas === f.componentes;
                    return (
                      <div
                        key={`${i}-${f.mestraId}`}
                        className="rounded-lg border border-border bg-background p-3 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate texto-body peso-medio text-foreground">
                              {f.produto}
                            </p>
                            <p className="texto-small text-muted-foreground">
                              {[
                                f.numero && `Nº ${f.numero}`,
                                f.referencia && `Ref. ${f.referencia}`,
                                f.cliente,
                              ]
                                .filter(Boolean)
                                .join(" · ") || "Sem código"}
                            </p>
                          </div>
                          <span
                            className={`flex-shrink-0 rounded-full border px-2 py-0.5 texto-small peso-medio ${
                              auditada
                                ? "border-status-concluida bg-status-concluida-bg text-status-concluida-fg"
                                : "border-status-setup bg-status-setup-bg text-status-setup-fg"
                            }`}
                          >
                            {auditada ? "Auditada" : "Não auditada"}
                          </span>
                        </div>
                        <p className="mt-2 texto-small peso-medio text-foreground">
                          {f.largura} × {f.altura} × {f.profundidade} mm
                          <span className="ml-2 font-normal text-muted-foreground">
                            {f.categoria ?? "Sem categoria"} · {f.componentes} peça(s)
                          </span>
                        </p>
                        <button
                          onClick={() => usarMolde(f)}
                          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 texto-small peso-medio text-primary-foreground transition hover:brightness-110"
                        >
                          <Zap className="h-3.5 w-3.5" />
                          Utilizar este molde em Nova SOD
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}

              {loading && (
                <p className="flex items-center gap-2 texto-body text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Consultando o acervo de facas…
                </p>
              )}

              {turns.length === 1 && !loading && (
                <div className="space-y-2 pt-2">
                  {SUGESTOES.map((s) => (
                    <button
                      key={s}
                      onClick={() => enviar(s)}
                      className="w-full rounded-lg border border-border px-3 py-2 text-left texto-small text-muted-foreground transition hover:bg-accent hover:text-foreground"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void enviar(input);
              }}
              className="border-t border-border p-3"
            >
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void enviar(input);
                    }
                  }}
                  rows={2}
                  placeholder="Ex.: cartucho para perfume 30ml, 35x35x100mm"
                  className="min-h-[2.75rem] flex-1 resize-none rounded-lg border border-border bg-background px-3 py-2 texto-body outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition hover:brightness-110 disabled:opacity-40"
                  aria-label="Enviar"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}
