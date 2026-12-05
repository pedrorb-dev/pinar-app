import { supabase } from '@/lib/supabase';
import type { RolUsuario } from '@/types/pedido';

export type VendedorListado = {
  id: string;
  nombre: string;
  rol: RolUsuario;
  creadoEn: string;
};

type VendedorRow = {
  id: string;
  nombre: string;
  rol: RolUsuario;
  creado_en: string;
};

function mapearVendedor(row: VendedorRow): VendedorListado {
  return {
    id: row.id,
    nombre: row.nombre,
    rol: row.rol,
    creadoEn: row.creado_en,
  };
}

export async function listarVendedores(): Promise<VendedorListado[]> {
  const { data, error } = await supabase
    .from('vendedores')
    .select('id, nombre, rol, creado_en')
    .order('creado_en', { ascending: false });

  if (error) {
    throw new Error(error.message || 'No se pudieron cargar los vendedores.');
  }

  return ((data ?? []) as VendedorRow[]).map(mapearVendedor);
}

export async function crearVendedor(
  email: string,
  password: string,
  nombre: string,
  rol: RolUsuario,
): Promise<void> {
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
    throw new Error(error.message || 'No se pudo crear el vendedor.');
  }

  if (!data.user) {
    throw new Error('No se pudo crear el vendedor.');
  }
}
