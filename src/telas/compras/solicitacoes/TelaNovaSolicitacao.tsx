import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ClipboardList, Send } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ds/Card";
import { DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { useInsumos } from "@/lib/cadastros/insumos";
import { useRecarregarSolicitacoes } from "@/lib/compras/dados";
import {
  RASCUNHO_VAZIO,
  paraBanco,
  validar,
  type ErrosRascunho,
  type Rascunho,
  type TipoSolicitacao,
} from "@/lib/compras/solicitacoes";
import { exigirBanco, mensagemErro, textoErro } from "@/lib/gravacao";
import type { PropsTela } from "@/telas/registro";
import { CamposSolicitacao, ResumoRascunho } from "./componentes";

/**
 * Abrir solicitação de compra (D-031). Substratos: insumo para a produção, escolhido
 * no cadastro. Facilities: manutenção da empresa, descrita em texto. Antes de enviar,
 * um resumo pede confirmação.
 */
function TelaNovaSolicitacao({ modulo, secao, tipo }: PropsTela & { tipo: TipoSolicitacao }) {
  const navigate = useNavigate();
  const recarregar = useRecarregarSolicitacoes();
  const insumos = useInsumos();
  const [rascunho, setRascunho] = useState<Rascunho>(RASCUNHO_VAZIO);
  const [erros, setErros] = useState<ErrosRascunho>({});
  const [revisando, setRevisando] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const nomeInsumo = insumos.data?.find((i) => i.id === rascunho.insumo_id)?.nome ?? null;

  function revisar() {
    const e = validar(rascunho, tipo);
    setErros(e);
    if (Object.keys(e).length) return void toast.error("Confira os campos marcados.");
    setRevisando(true);
  }

  async function confirmar() {
    setEnviando(true);
    try {
      const { data, error } = await exigirBanco()
        .from("solicitacoes_compra")
        .insert(paraBanco(rascunho, tipo))
        .select("id, numero")
        .single();
      if (error) return void toast.error(mensagemErro(error));
      toast.success(
        `Solicitação nº ${data.numero} enviada. Agora ela aguarda aprovação de Compras.`,
      );
      await recarregar();
      void navigate({
        to: "/$modulo/$secao/$id",
        params: { modulo: modulo.slug, secao: "solicitacoes", id: data.id },
      });
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao={secao.descricao}
      acoes={
        <Button asChild variant="outline">
          <Link to="/$modulo/$secao" params={{ modulo: modulo.slug, secao: "solicitacoes" }}>
            <ClipboardList aria-hidden />
            Ver solicitações
          </Link>
        </Button>
      }
    >
      <Card className="max-w-3xl gap-6 p-6">
        <CamposSolicitacao tipo={tipo} valor={rascunho} erros={erros} aoMudar={setRascunho} />
        <div className="flex justify-end">
          <Button variant="destaque" onClick={revisar}>
            <Send aria-hidden />
            Revisar e enviar
          </Button>
        </div>
      </Card>

      <DialogoFormulario
        aberto={revisando}
        aoFechar={() => setRevisando(false)}
        titulo="Confirme a solicitação"
        descricao="Depois de enviada, você ainda pode editar ou cancelar enquanto ela aguarda aprovação."
        rotuloSalvar="Confirmar solicitação"
        salvando={enviando}
        aoSalvar={() => void confirmar()}
        largo
      >
        <ResumoRascunho tipo={tipo} valor={rascunho} nomeInsumo={nomeInsumo} />
      </DialogoFormulario>
    </Pagina>
  );
}

export function TelaSolicitarSubstratos(p: PropsTela) {
  return <TelaNovaSolicitacao {...p} tipo="producao" />;
}

export function TelaSolicitarFacilities(p: PropsTela) {
  return <TelaNovaSolicitacao {...p} tipo="facilities" />;
}
