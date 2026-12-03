import { useEffect, useState } from "react";

import { obtenerPedido } from "@/data/pedidos-repository";
import type { Pedido } from "@/types/pedido";

export type UsePedidoResultado = {
  pedido: Pedido | null;
  cargando: boolean;
  error: string | null;
  recargar: () => void;
};

type ResultadoConsulta = {
  /** Id + versión que produjeron este resultado. */
  clave: string;
  pedido: Pedido | null;
  error: string | null;
};

export function usePedido(id: string | undefined): UsePedidoResultado {
  const [version, setVersion] = useState(0);
  const [resultado, setResultado] = useState<ResultadoConsulta | null>(null);

  const clave = JSON.stringify([id ?? null, version]);

  useEffect(() => {
    if (!id) {
      return;
    }

    let activo = true;

    obtenerPedido(id)
      .then((pedido) => {
        if (activo) {
          setResultado({ clave, pedido, error: null });
        }
      })
      .catch((causa: unknown) => {
        if (activo) {
          setResultado({
            clave,
            pedido: null,
            error:
              causa instanceof Error
                ? causa.message
                : "No se pudo cargar el pedido.",
          });
        }
      });

    return () => {
      activo = false;
    };
  }, [id, clave]);

  const recargar = () => setVersion((actual) => actual + 1);

  const coincide = resultado?.clave === clave;

  return {
    pedido: coincide ? resultado.pedido : null,
    cargando: Boolean(id) && !coincide,
    error: coincide ? resultado.error : null,
    recargar,
  };
}
