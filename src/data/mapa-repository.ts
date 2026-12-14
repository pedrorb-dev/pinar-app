import { CLAVE_MAPA, guardarInstantanea, leerInstantanea } from '@/lib/instantaneas';
import { hayConexion } from '@/lib/red';
import { supabase } from '@/lib/supabase';
import { esErrorDeRed, mensajeDeError } from '@/utils/errores';

export type EstadoMapa = {
  /** Aperturas del mapa acumuladas en el mes actual. */
  peticiones: number;
  /** `true` cuando se alcanzó el límite mensual y el mapa debe deshabilitarse. */
  bandera: boolean;
  /** Periodo del contador en formato `YYYY-MM`. */
  mes: string;
  /** `remoto` = RPC consultado; `cache` = último estado conocido sin conexión. */
  origen: 'remoto' | 'cache';
  /** ISO 8601 de la última consulta remota exitosa (solo con `origen: 'cache'`). */
  actualizadoEn?: string;
};

type DatosEstadoMapa = Omit<EstadoMapa, 'origen' | 'actualizadoEn'>;

type RpcMapaUso = {
  peticiones?: number | string;
  bandera?: boolean;
  mes?: string;
};

const MENSAJE_MAPA = 'No se pudo registrar el uso del mapa.';

/** Periodo `YYYY-MM` del mes en curso, igual al que devuelve el RPC. */
function mesActual(): string {
  const ahora = new Date();
  return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Último estado conocido del contador. Sin red no se llama al RPC y, si nunca
 * se consultó, se devuelve un estado neutro para no bloquear los pines.
 *
 * La bandera del mes anterior se descarta: el RPC reinicia el contador al
 * cambiar de mes, así que una instantánea vieja no debe seguir bloqueando.
 */
async function mapaDesdeInstantanea(): Promise<EstadoMapa> {
  const instantanea = await leerInstantanea<DatosEstadoMapa>(CLAVE_MAPA);

  if (!instantanea) {
    return {
      peticiones: 0,
      bandera: false,
      mes: '',
      origen: 'cache',
    };
  }

  const { mes } = instantanea.datos;
  const vigente = mes === mesActual();

  return {
    ...instantanea.datos,
    peticiones: vigente ? instantanea.datos.peticiones : 0,
    bandera: vigente ? instantanea.datos.bandera : false,
    mes: vigente ? mes : mesActual(),
    origen: 'cache',
    actualizadoEn: instantanea.actualizadoEn,
  };
}

/**
 * Registra una apertura del mapa y devuelve el estado actualizado del
 * contador global. El incremento, el reinicio mensual y la bandera los
 * resuelve el RPC `incrementar_mapa_contador` de forma atómica.
 *
 * Sin red no se consume cuota: se devuelve la última instantánea guardada y la
 * pantalla sigue mostrando los pines locales.
 */
export async function abrirMapa(): Promise<EstadoMapa> {
  if (!(await hayConexion())) {
    return mapaDesdeInstantanea();
  }

  try {
    const { data, error } = await supabase.rpc('incrementar_mapa_contador');

    if (error) {
      throw error;
    }

    // El RPC devuelve un table() de una sola fila; Supabase lo entrega como array.
    const fila = (Array.isArray(data) ? data[0] : data) as
      | RpcMapaUso
      | null
      | undefined;

    const datos: DatosEstadoMapa = {
      peticiones: Number(fila?.peticiones ?? 0),
      bandera: Boolean(fila?.bandera),
      mes: fila?.mes ?? '',
    };

    await guardarInstantanea(CLAVE_MAPA, datos);
    return { ...datos, origen: 'remoto' };
  } catch (causa) {
    // Portal cautivo, DNS roto, etc.: se usa el último estado conocido.
    if (esErrorDeRed(causa)) {
      return mapaDesdeInstantanea();
    }

    throw new Error(mensajeDeError(causa, MENSAJE_MAPA));
  }
}
