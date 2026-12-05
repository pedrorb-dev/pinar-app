import NetInfo, {
  type NetInfoState,
} from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

/**
 * Considera que hay red salvo que NetInfo afirme lo contrario. Mientras el
 * estado es desconocido (`null`) se deja intentar la petición y que falle si
 * de verdad no hay conexión.
 */
export function estadoConectado(estado: NetInfoState | null | undefined): boolean {
  if (!estado) {
    return true;
  }

  if (estado.isConnected === false) {
    return false;
  }

  if (estado.isInternetReachable === false) {
    return false;
  }

  return true;
}

/** Comprueba la conectividad actual (útil fuera de componentes). */
export async function hayConexion(): Promise<boolean> {
  try {
    return estadoConectado(await NetInfo.fetch());
  } catch {
    return true;
  }
}

/** Estado de red reactivo; se actualiza cuando cambia la conectividad. */
export function useRed(): boolean {
  const [conectado, setConectado] = useState(true);

  useEffect(() => {
    let activo = true;

    const desuscribir = NetInfo.addEventListener((estado) => {
      if (activo) {
        setConectado(estadoConectado(estado));
      }
    });

    return () => {
      activo = false;
      desuscribir();
    };
  }, []);

  return conectado;
}
