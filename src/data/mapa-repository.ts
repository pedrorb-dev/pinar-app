import { supabase } from '@/lib/supabase';

export type EstadoMapa = {
  /** Aperturas del mapa acumuladas en el mes actual. */
  peticiones: number;
  /** `true` cuando se alcanzó el límite mensual y el mapa debe deshabilitarse. */
  bandera: boolean;
  /** Periodo del contador en formato `YYYY-MM`. */
  mes: string;
};

type RpcMapaUso = {
  peticiones?: number | string;
  bandera?: boolean;
  mes?: string;
};

/**
 * Registra una apertura del mapa y devuelve el estado actualizado del
 * contador global. El incremento, el reinicio mensual y la bandera los
 * resuelve el RPC `incrementar_mapa_contador` de forma atómica.
 */
export async function abrirMapa(): Promise<EstadoMapa> {
  const { data, error } = await supabase.rpc('incrementar_mapa_contador');

  if (error) {
    throw new Error(
      error.message || 'No se pudo registrar el uso del mapa.',
    );
  }

  // El RPC devuelve un table() de una sola fila; Supabase lo entrega como array.
  const fila = (Array.isArray(data) ? data[0] : data) as
    | RpcMapaUso
    | null
    | undefined;

  return {
    peticiones: Number(fila?.peticiones ?? 0),
    bandera: Boolean(fila?.bandera),
    mes: fila?.mes ?? '',
  };
}
