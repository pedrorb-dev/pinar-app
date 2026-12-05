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

async function cargarPerfil(userId: string): Promise<PerfilUsuario | null> {
  const { data, error } = await supabase
    .from('vendedores')
    .select('id, nombre, rol')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    id: data.id,
    nombre: data.nombre,
    rol: data.rol as RolUsuario,
  };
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
        if (activo) setPerfil(perfilActual);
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

        void cargarPerfil(nuevaSesion.user.id).then((perfilActual) => {
          if (activo) {
            setPerfil(perfilActual);
            setCargando(false);
          }
        });
      },
    );

    return () => {
      activo = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const iniciarSesion = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    return error?.message ?? null;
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
