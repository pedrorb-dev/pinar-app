import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';
import type { PerfilUsuario, RolUsuario, Vendedor } from '@/types/pedido';
import { mensajeDeError } from '@/utils/errores';

type AuthContextValue = {
  sesion: Session | null;
  perfil: PerfilUsuario | null;
  rol: RolUsuario | null;
  /** Vendedor dueño de la sesión; `null` cuando el rol es admin o no hay perfil. */
  usuarioActual: Vendedor | null;
  cargando: boolean;
  iniciarSesion: (email: string, password: string) => Promise<string | null>;
  cerrarSesion: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const MENSAJE_CUENTA_INACTIVA =
  'Tu cuenta fue dada de baja. Contacta al administrador.';

async function cargarPerfil(userId: string): Promise<PerfilUsuario | null> {
  try {
    const { data, error } = await supabase
      .from('vendedores')
      .select('id, nombre, rol, activo')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return {
      id: data.id,
      nombre: data.nombre,
      rol: data.rol as RolUsuario,
      activo: data.activo as boolean,
    };
  } catch {
    // Sin red no se puede leer el perfil; el usuario sigue con la sesión
    // guardada y se reintenta en el siguiente arranque con conexión.
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<PerfilUsuario | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let activo = true;

    const cargarSesion = async () => {
      const { data } = await supabase.auth.getSession();
      if (!activo) return;

      const sesionActual = data.session ?? null;
      setSesion(sesionActual);

      if (sesionActual?.user) {
        const perfilActual = await cargarPerfil(sesionActual.user.id);
        if (!activo) return;

        if (perfilActual && !perfilActual.activo) {
          await supabase.auth.signOut();
          if (!activo) return;
          setSesion(null);
          setPerfil(null);
          setCargando(false);
          return;
        }

        setPerfil(perfilActual);
      } else {
        setPerfil(null);
      }

      if (activo) setCargando(false);
    };

    void cargarSesion();

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, nuevaSesion) => {
        setSesion(nuevaSesion ?? null);

        if (!nuevaSesion?.user) {
          setPerfil(null);
          setCargando(false);
          return;
        }

        void cargarPerfil(nuevaSesion.user.id).then(async (perfilActual) => {
          if (!activo) return;

          if (perfilActual && !perfilActual.activo) {
            await supabase.auth.signOut();
            if (!activo) return;
            setSesion(null);
            setPerfil(null);
            setCargando(false);
            return;
          }

          setPerfil(perfilActual);
          setCargando(false);
        });
      },
    );

    return () => {
      activo = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const iniciarSesion = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        return mensajeDeError(
          error,
          'No se pudo iniciar sesión. Verifica tu correo y contraseña.',
        );
      }

      const userId = data.user?.id ?? data.session?.user.id;
      if (!userId) {
        await supabase.auth.signOut();
        return 'No se pudo iniciar sesión.';
      }

      const perfilActual = await cargarPerfil(userId);
      if (perfilActual && !perfilActual.activo) {
        await supabase.auth.signOut();
        return MENSAJE_CUENTA_INACTIVA;
      }

      return null;
    } catch (causa) {
      return mensajeDeError(
        causa,
        'No se pudo iniciar sesión. Verifica tu correo y contraseña.',
      );
    }
  };

  const cerrarSesion = async () => {
    await supabase.auth.signOut();
  };

  const valor = useMemo<AuthContextValue>(() => {
    const rol = perfil?.rol ?? null;
    return {
      sesion,
      perfil,
      rol,
      usuarioActual:
        rol === 'vendedor' && perfil
          ? { id: perfil.id, nombre: perfil.nombre }
          : null,
      cargando,
      iniciarSesion,
      cerrarSesion,
    };
  }, [sesion, perfil, cargando]);

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const contexto = useContext(AuthContext);
  if (!contexto) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider.');
  }

  return contexto;
}
