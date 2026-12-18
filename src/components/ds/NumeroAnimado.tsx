import { useEffect, useRef, useState } from "react";

/** Número que conta até o valor ao aparecer (curva suave, ~0,8 s). */
export function NumeroAnimado({ valor, duracaoMs = 800 }: { valor: number; duracaoMs?: number }) {
  const [mostrado, setMostrado] = useState(0);
  const inicio = useRef<number | null>(null);

  useEffect(() => {
    let quadro = 0;
    inicio.current = null;
    const de = 0;
    function passo(agora: number) {
      inicio.current ??= agora;
      const t = Math.min(1, (agora - inicio.current) / duracaoMs);
      const suave = 1 - Math.pow(1 - t, 3);
      setMostrado(Math.round(de + (valor - de) * suave));
      if (t < 1) quadro = requestAnimationFrame(passo);
    }
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [valor, duracaoMs]);

  return <span className="num">{mostrado.toLocaleString("pt-BR")}</span>;
}
