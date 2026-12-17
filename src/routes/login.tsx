import { useState, type FormEvent } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { LogIn } from "lucide-react";
import { Field } from "@/components/ds/Field";
import { Logo } from "@/components/ds/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { temSessao } from "@/lib/acesso";
import { MODO_PREVIA, previaEntrar } from "@/lib/previa";
import { supabase } from "@/lib/supabase/client";
import { aplicarTema, temaSalvo } from "@/lib/tema";

export const Route = createFileRoute("/login")({
  ssr: false,
  beforeLoad: async () => {
    if (await temSessao()) throw redirect({ to: "/hub" });
  },
  component: Login,
});

function mensagemDeErro(msg: string): string {
  if (/invalid login credentials/i.test(msg))
    return "E-mail ou senha não conferem. Confira e tente de novo.";
  if (/email not confirmed/i.test(msg))
    return "Confirme seu e-mail pelo link enviado antes de entrar.";
  return "Não foi possível entrar agora. Tente de novo em instantes.";
}

function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erroEmail, setErroEmail] = useState<string | null>(null);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!MODO_PREVIA && !email.includes("@")) {
      setErroEmail("Informe o e-mail da empresa, por exemplo nome@formapack.ind.br.");
      return;
    }
    setErroEmail(null);
    setEnviando(true);
    try {
      if (MODO_PREVIA) {
        previaEntrar();
      } else {
        const { error } = await supabase().auth.signInWithPassword({ email, password: senha });
        if (error) {
          setErro(mensagemDeErro(error.message));
          return;
        }
      }
      aplicarTema(temaSalvo(), false);
      await navigate({ to: "/hub" });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-background md:grid-cols-2">
      <div className="hidden flex-col justify-between bg-sidebar p-12 md:flex">
        <Logo variante="branca" className="h-auto w-72" />
        <div className="flex flex-col gap-3 text-primary-foreground">
          <p className="texto-h1">Sistema Interno</p>
          <p className="max-w-md texto-body-lg opacity-90">
            Comercial, compras, produção, estoque, expedição e financeiro num só lugar.
          </p>
        </div>
        <span aria-hidden className="block size-1.5 bg-marca-laranja" />
      </div>

      <div className="flex items-center justify-center p-6">
        <form onSubmit={entrar} noValidate className="flex w-full max-w-sm flex-col gap-6">
          <Logo variante="colorida" className="mx-auto h-auto w-56 md:hidden" />
          <div className="flex flex-col gap-1">
            <h1 className="texto-h2">Entrar</h1>
            <p className="text-muted-foreground">
              Use o e-mail e a senha cadastrados pelo administrador.
            </p>
          </div>

          {MODO_PREVIA ? (
            <p className="rounded-md bg-accent p-3 texto-small text-accent-foreground">
              Modo prévia: sem Supabase configurado. Clique em Entrar para ver as telas como
              administrador.
            </p>
          ) : null}

          <Field id="email" rotulo="E-mail" erro={erroEmail}>
            <Input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@formapack.ind.br"
            />
          </Field>
          <Field id="senha" rotulo="Senha">
            <Input
              type="password"
              autoComplete="current-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
            />
          </Field>

          {erro ? (
            <p role="alert" className="texto-small text-destructive">
              {erro}
            </p>
          ) : null}

          <Button type="submit" disabled={enviando}>
            <LogIn aria-hidden />
            {enviando ? "Entrando…" : "Entrar"}
          </Button>
          <p className="texto-small text-muted-foreground">
            Esqueceu a senha? Peça ao administrador para enviar um novo convite.
          </p>
        </form>
      </div>
    </div>
  );
}
