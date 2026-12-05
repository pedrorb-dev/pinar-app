import NetInfo from '@react-native-community/netinfo';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { sincronizarPendientes } from '@/data/sincronizacion';
import { useAuth } from '@/hooks/use-auth';
import { estadoConectado } from '@/lib/red';

/**
 * Dispara la sincronización offline en tres momentos: al iniciar sesión /
 * montar la app, al volver de segundo plano y al recuperar la conexión.
 */
export function useSincronizacion(): void {
  const { sesion } = useAuth();
  const conectadoPrevio = useRef<boolean | null>(null);

  // Al montar o cambiar de usuario.
  useEffect(() => {
    if (!sesion) {
      return;
    }

    void sincronizarPendientes();
  }, [sesion]);

  // Al reanudar la app (AppState pasa a `active`).
  useEffect(() => {
    if (!sesion) {
      return;
    }

    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') {
        void sincronizarPendientes();
      }
    });

    return () => suscripcion.remove();
  }, [sesion]);

  // Al pasar de sin conexión a con conexión.
  useEffect(() => {
    if (!sesion) {
      return;
    }

    const desuscribir = NetInfo.addEventListener((estado) => {
      const conectado = estadoConectado(estado);

      if (conectadoPrevio.current === false && conectado) {
        void sincronizarPendientes();
      }

      conectadoPrevio.current = conectado;
    });

    return () => {
      desuscribir();
      conectadoPrevio.current = null;
    };
  }, [sesion]);
}
