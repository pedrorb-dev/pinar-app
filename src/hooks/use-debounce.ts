import { useEffect, useState } from "react";

export function useDebounce<T>(valor: T, retrasoMs = 300): T {
  const [valorDebounced, setValorDebounced] = useState(valor);

  useEffect(() => {
    const temporizador = setTimeout(() => setValorDebounced(valor), retrasoMs);

    return () => clearTimeout(temporizador);
  }, [valor, retrasoMs]);

  return valorDebounced;
}
