import { createContext, useContext, useState, type ReactNode } from 'react';

import { VENDEDOR_ACTUAL } from '@/mocks/pedidos';
import type { RolUsuario, Vendedor } from '@/types/pedido';

type RolContextValue = {
  rol: RolUsuario;
  /** Vendedor dueño de la sesión simulada; `null` cuando el rol es admin. */
  usuarioActual: Vendedor | null;
  cambiarRol: (rol: RolUsuario) => void;
};

const RolContext = createContext<RolContextValue | null>(null);

export function RolProvider({ children }: { children: ReactNode }) {
  // La app abre como Admin para mostrar el panorama de los 3 vendedores;
  // el switch del header permite pasar al flujo de Vendedor.
  const [rol, setRol] = useState<RolUsuario>('admin');

  return (
    <RolContext.Provider
      value={{
        rol,
        usuarioActual: rol === 'vendedor' ? VENDEDOR_ACTUAL : null,
        cambiarRol: setRol,
      }}
    >
      {children}
    </RolContext.Provider>
  );
}

export function useRol(): RolContextValue {
  const contexto = useContext(RolContext);
  if (!contexto) {
    throw new Error('useRol debe usarse dentro de un RolProvider.');
  }

  return contexto;
}
