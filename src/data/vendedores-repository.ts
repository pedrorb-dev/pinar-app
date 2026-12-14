import { supabase } from '@/lib/supabase';
import type { RolUsuario } from '@/types/pedido';
import { mensajeDeError } from '@/utils/errores';

export type VendedorListado = {
  id: string;
  nombre: string;
  email: string | null;
  rol: RolUsuario;
  activo: boolean;
  creadoEn: string;
  bajaEn: string | null;
};

type VendedorRow = {
  id: string;
  nombre: string;
  email: string | null;
  rol: RolUsuario;
  activo: boolean;
  creado_en: string;
  baja_en: string | null;
};

function mapearVendedor(row: VendedorRow): VendedorListado {
  return {
    id: row.id,
    nombre: row.nombre,
    email: row.email,
    rol: row.rol,
    activo: row.activo,
    creadoEn: row.creado_en,
    bajaEn: row.baja_en,
  };
}

const VENDEDOR_SELECT = 'id, nombre, email, rol, activo, creado_en, baja_en';

export async function listarVendedores(): Promise<VendedorListado[]> {
  try {
    const { data, error } = await supabase
      .from('vendedores')
      .select(VENDEDOR_SELECT)
      .order('creado_en', { ascending: false });

    if (error) {
      throw error;
    }

    return ((data ?? []) as VendedorRow[]).map(mapearVendedor);
  } catch (causa) {
    throw new Error(
      mensajeDeError(causa, 'No se pudieron cargar los vendedores.'),
    );
  }
}

export async function obtenerVendedor(id: string): Promise<VendedorListado | null> {
  try {
    const { data, error } = await supabase
      .from('vendedores')
      .select(VENDEDOR_SELECT)
      .eq('id', id)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return null;
    }

    return mapearVendedor(data as VendedorRow);
  } catch (causa) {
    throw new Error(mensajeDeError(causa, 'No se pudo cargar el usuario.'));
  }
}

export async function crearVendedor(
  email: string,
  password: string,
  nombre: string,
  rol: RolUsuario,
): Promise<void> {
  try {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          nombre: nombre.trim(),
          rol,
        },
      },
    });

    if (error) {
      throw error;
    }

    if (!data.user) {
      throw new Error('No se pudo crear el vendedor.');
    }
  } catch (causa) {
    throw new Error(mensajeDeError(causa, 'No se pudo crear el vendedor.'));
  }
}

export async function darDeBajaVendedor(id: string): Promise<void> {
  try {
    const { error } = await supabase.rpc('dar_de_baja_vendedor', { p_id: id });

    if (error) {
      throw error;
    }
  } catch (causa) {
    throw new Error(
      mensajeDeError(causa, 'No se pudo dar de baja al usuario.'),
    );
  }
}

export async function reactivarVendedor(id: string): Promise<void> {
  try {
    const { error } = await supabase.rpc('reactivar_vendedor', { p_id: id });

    if (error) {
      throw error;
    }
  } catch (causa) {
    throw new Error(mensajeDeError(causa, 'No se pudo reactivar al usuario.'));
  }
}
