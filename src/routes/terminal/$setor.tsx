import { useState } from "react";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowLeft, QrCode } from "lucide-react";
import { toast } from "sonner";
import { ApontamentoTerminal, type DadosOS } from "@/components/ds/ApontamentoTerminal";
import { ROTULO_ACAO } from "@/components/ds/BotaoSimbolo";
import type { StatusOS } from "@/components/ds/StatusBadge";
import { Button } from "@/components/ui/button";
import { acharModulo, acharSecao } from "@/lib/modulos";

export const Route = createFileRoute("/terminal/$setor")({
  loader: ({ params }) => {
    const producao = acharModulo("producao");
    const setor = producao && acharSecao(producao, params.setor);
    if (!setor || setor.grupo !== "Setores produtivos") throw notFound();
    return { setor };
  },
  component: TelaApontamento,
});

/** O.S. de exemplo: esqueleto da tela, sem leitura de QR Code nem gravação (etapa 3). */
const OS_EXEMPLO: DadosOS = {
  numero: "OS-0000",
  cliente: "Cliente de exemplo",
  produto: "Caixa rígida 20 × 15 × 8 cm",
  etapa: "Exemplo",
  meta: 5000,
  feito: 1850,
};

const PROXIMO: Record<string, StatusOS> = {
  iniciar: "producao",
  pausar: "aguardando",
  proxima: "producao",
  finalizar: "concluida",
  ocorrencia: "parada",
};

function TelaApontamento() {
  const { setor } = Route.useLoaderData();
  const [status, setStatus] = useState<StatusOS>("aguardando");

  return (
    <div className="mx-auto flex max-w-5xl flex-col items-center gap-6 p-6 md:p-12">
      <div className="flex w-full max-w-3xl flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost">
          <Link to="/terminal">
            <ArrowLeft aria-hidden />
            Trocar setor
          </Link>
        </Button>
        <Button
          variant="destaque"
          size="chao"
          disabled
          title="Leitura de QR Code entra numa próxima etapa"
        >
          <QrCode aria-hidden className="size-icone-chao" />
          Ler QR Code
        </Button>
      </div>
      <p className="w-full max-w-3xl rounded-md bg-accent p-3 texto-small text-accent-foreground">
        Esqueleto da tela: a O.S. é um exemplo e os botões só simulam a troca de status. Nada é
        gravado.
      </p>
      <ApontamentoTerminal
        setor={setor.nome}
        os={{ ...OS_EXEMPLO, etapa: setor.nome }}
        status={status}
        onAcao={(a) => {
          const novo = PROXIMO[a] ?? status;
          setStatus(novo);
          toast(`${ROTULO_ACAO[a]}: simulação`, {
            action: { label: "Desfazer", onClick: () => setStatus(status) },
          });
        }}
      />
    </div>
  );
}
