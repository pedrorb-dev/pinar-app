import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { listarPedidos, type FiltrosPedidos } from "@/data/pedidos-repository";
import type { Pedido } from "@/types/pedido";

export type UsePedidosResultado = {
  pedidos: Pedido[];
  cargando: boolean;
  error: string | null;
  recargar: () => void;
};

type ResultadoConsulta = {
  clave: string;
  pedidos: Pedido[];
  error: string | null;
};

export function usePedidos(filtros: FiltrosPedidos): UsePedidosResultado {
  const { busqueda, fechas, vendedorId, historial } = filtros;

  const [version, setVersion] = useState(0);
  const [resultado, setResultado] = useState<ResultadoConsulta | null>(null);

  const clave = JSON.stringify([
    busqueda ?? null,
    fechas ?? null,
    vendedorId ?? null,
    historial ?? null,
    version,
  ]);

  const primeraCargaDeFoco = useRef(true);

  useEffect(() => {
    let activo = true;

    listarPedidos({ busqueda, fechas, vendedorId, historial })
      .then((pedidos) => {
        if (activo) {
          setResultado({ clave, pedidos, error: null });
        }
      })
      .catch((causa: unknown) => {
        if (!activo) {
          return;
        }

        setResultado({
          clave,
          pedidos: [],
          error:
            causa instanceof Error
              ? causa.message
              : "No se pudieron cargar los pedidos.",
        });
      });

    return () => {
      activo = false;
    };
  }, [busqueda, fechas, vendedorId, historial, version, clave]);

  useFocusEffect(
    useCallback(() => {
      // La primera vez ya carga el efecto de arriba; solo se recarga al volver.
      if (primeraCargaDeFoco.current) {
        primeraCargaDeFoco.current = false;
        return;
      }

      setVersion((actual) => actual + 1);
    }, []),
  );

  const recargar = useCallback(() => setVersion((actual) => actual + 1), []);

  const coincide = resultado?.clave === clave;

  return {
    // Mientras llega una consulta nueva se conserva la lista anterior.
    pedidos: resultado?.pedidos ?? [],
    cargando: !coincide,
    error: coincide ? resultado.error : null,
    recargar,
  };
}
