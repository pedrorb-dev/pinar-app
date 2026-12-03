import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  obtenerEstadisticas,
  type DashboardStats,
} from "@/data/pedidos-repository";

export type UseEstadisticasResultado = {
  estadisticas: DashboardStats | null;
  cargando: boolean;
  error: string | null;
  recargar: () => void;
};

type ResultadoConsulta = {
  clave: string;
  estadisticas: DashboardStats | null;
  error: string | null;
};

export function useEstadisticas(vendedorId?: string): UseEstadisticasResultado {
  const [version, setVersion] = useState(0);
  const [resultado, setResultado] = useState<ResultadoConsulta | null>(null);

  const clave = JSON.stringify([vendedorId ?? null, version]);

  const primeraCargaDeFoco = useRef(true);

  useEffect(() => {
    let activo = true;

    obtenerEstadisticas(vendedorId)
      .then((estadisticas) => {
        if (activo) {
          setResultado({ clave, estadisticas, error: null });
        }
      })
      .catch((causa: unknown) => {
        if (!activo) {
          return;
        }

        setResultado({
          clave,
          estadisticas: null,
          error:
            causa instanceof Error
              ? causa.message
              : "No se pudieron cargar las estadísticas.",
        });
      });

    return () => {
      activo = false;
    };
  }, [vendedorId, clave]);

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
    // Mientras llega una consulta nueva se conservan los contadores anteriores.
    estadisticas: resultado?.estadisticas ?? null,
    cargando: !coincide,
    error: coincide ? resultado.error : null,
    recargar,
  };
}
