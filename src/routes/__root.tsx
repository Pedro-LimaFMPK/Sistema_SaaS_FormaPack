import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SCRIPT_TEMA } from "@/lib/tema";
import appCss from "@/styles/globals.css?url";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Formapack — Sistema Interno" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/brand/formapack-simbolo.svg", type: "image/svg+xml" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NaoEncontrada,
  errorComponent: Erro,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <Outlet />
        <Toaster
          position="top-right"
          toastOptions={{
            unstyled: true,
            classNames: {
              toast:
                "flex w-full items-center gap-3 rounded-md border border-border bg-popover p-4 texto-body text-popover-foreground shadow-md",
              actionButton:
                "ml-auto min-h-8 cursor-pointer rounded-md bg-secondary px-3 texto-small text-secondary-foreground",
            },
          }}
        />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function Aviso({
  titulo,
  texto,
  children,
}: {
  titulo: string;
  texto: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="flex max-w-md flex-col items-center gap-4 text-center">
        <h1 className="texto-h2">{titulo}</h1>
        <p className="text-muted-foreground">{texto}</p>
        {children}
      </div>
    </div>
  );
}

function NaoEncontrada() {
  return (
    <Aviso titulo="Página não encontrada" texto="O endereço não existe ou foi movido.">
      <Button asChild>
        <Link to="/hub">Voltar ao HUB</Link>
      </Button>
    </Aviso>
  );
}

function Erro({ error, reset }: ErrorComponentProps) {
  console.error(error);
  return (
    <Aviso
      titulo="A página não carregou"
      texto={
        error instanceof Error && error.message.includes("Variável de ambiente")
          ? error.message
          : "Tente de novo. Se continuar, avise o administrador do sistema."
      }
    >
      <Button onClick={reset}>Tentar de novo</Button>
    </Aviso>
  );
}
