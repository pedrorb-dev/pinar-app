import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Instantáneas locales de datos que normalmente vienen de Supabase. Permiten
 * mostrar la última información buena cuando no hay conexión.
 */
export type Instantanea<T> = {
  datos: T;
  /** ISO 8601 del último guardado exitoso. */
  actualizadoEn: string;
};

/** Clave del dashboard: global para el admin, por vendedor para el resto. */
export function claveEstadisticas(vendedorId?: string): string {
  return `pinar.estadisticas.v1:${vendedorId ?? 'global'}`;
}

/** Clave del último estado conocido del contador del mapa. */
export const CLAVE_MAPA = 'pinar.mapa.estado.v1';

export async function leerInstantanea<T>(
  clave: string,
): Promise<Instantanea<T> | null> {
  try {
    const crudo = await AsyncStorage.getItem(clave);
    if (!crudo) {
      return null;
    }

    const valor = JSON.parse(crudo) as Partial<Instantanea<T>> | null;
    if (
      !valor ||
      typeof valor !== 'object' ||
      !('datos' in valor) ||
      typeof valor.actualizadoEn !== 'string'
    ) {
      return null;
    }

    return valor as Instantanea<T>;
  } catch {
    // Una instantánea ilegible no debe romper la pantalla.
    return null;
  }
}

export async function guardarInstantanea<T>(
  clave: string,
  datos: T,
): Promise<Instantanea<T>> {
  const instantanea: Instantanea<T> = {
    datos,
    actualizadoEn: new Date().toISOString(),
  };

  try {
    await AsyncStorage.setItem(clave, JSON.stringify(instantanea));
  } catch {
    // Persistir es una mejora: si falla, la sesión actual sigue funcionando.
  }

  return instantanea;
}
