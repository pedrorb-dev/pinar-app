import { supabase } from '@/lib/supabase';
import type {
  ComentarioPedido,
  EstadoPedido,
  NuevoPedidoInput,
  Pedido,
  Vendedor,
} from '@/types/pedido';
import { diasDesdeHoy, hoy } from '@/utils/fecha';

export type FiltroFechas = 'hoy' | 'semana' | 'todas';

export type FiltrosPedidos = {
  busqueda?: string;
  /** Compara contra `fechaEntrega`. `semana` = hoy … hoy+6. */
  fechas?: FiltroFechas;
  /** `undefined` = todos los vendedores (admin). */
  vendedorId?: string;
  /** `false` = activos (`pendiente`/`atrasado`); `true` = `completo`/`cancelado`. */
  historial?: boolean;
};

export type VendedorStats = {
  vendedorId: string;
  vendedorNombre: string;
  total: number;
  pendientes: number;
  atrasados: number;
  completos: number;
  cancelados: number;
};

export type DashboardStats = {
  /** Pedidos levantados en total. */
  total: number;
  porEstado: Record<EstadoPedido, number>;
  porVendedor: VendedorStats[];
};

const ESTADOS_ACTIVOS: readonly EstadoPedido[] = ['pendiente', 'atrasado'];
const ESTADOS_HISTORIAL: readonly EstadoPedido[] = ['completo', 'cancelado'];

const ACENTOS: Record<string, string> = {
  á: 'a',
  é: 'e',
  í: 'i',
  ó: 'o',
  ú: 'u',
  ü: 'u',
  ñ: 'n',
};

const PEDIDO_SELECT = `
  *,
  vendedor:vendedores!pedidos_vendedor_id_fkey(nombre),
  fotos:pedido_fotos(id, url, orden),
  comentarios:pedido_comentarios(
    id,
    autor_id,
    texto,
    creado_en,
    autor:vendedores!pedido_comentarios_autor_id_fkey(nombre)
  )
`;

type FotoRow = {
  id: string;
  url: string;
  orden: number;
};

type ComentarioRow = {
  id: string;
  autor_id: string;
  texto: string;
  creado_en: string;
  autor: { nombre: string } | { nombre: string }[] | null;
};

type PedidoRow = {
  id: string;
  vendedor_id: string;
  nombre: string;
  apellidos: string;
  telefono: string;
  calle: string;
  colonia: string;
  numero_casa: string;
  lat: number | null;
  lng: number | null;
  observaciones: string;
  tipo_pago: Pedido['tipoPago'];
  articulo: string;
  fecha_entrega: string;
  estado: EstadoPedido;
  fotos: FotoRow[] | null;
  creado_en: string;
  actualizado_en: string;
  vendedor: { nombre: string } | { nombre: string }[] | null;
  comentarios: ComentarioRow[] | null;
};

export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/[áéíóúüñ]/g, (letra) => ACENTOS[letra] ?? letra)
    .trim();
}

function nombreRelacion(
  relacion: { nombre: string } | { nombre: string }[] | null | undefined,
): string {
  if (!relacion) return '';
  if (Array.isArray(relacion)) return relacion[0]?.nombre ?? '';
  return relacion.nombre;
}

function mapearComentario(row: ComentarioRow): ComentarioPedido {
  return {
    id: row.id,
    autorId: row.autor_id,
    autor: nombreRelacion(row.autor),
    texto: row.texto,
    creadoEn: row.creado_en,
  };
}

function mapearPedido(row: PedidoRow): Pedido {
  const comentarios = (row.comentarios ?? [])
    .map(mapearComentario)
    .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));

  const fotos = (row.fotos ?? [])
    .slice()
    .sort((a, b) => a.orden - b.orden)
    .map((foto) => ({ id: foto.id, url: foto.url }));

  return {
    id: row.id,
    vendedorId: row.vendedor_id,
    vendedorNombre: nombreRelacion(row.vendedor),
    nombre: row.nombre,
    apellidos: row.apellidos,
    telefono: row.telefono,
    calle: row.calle,
    colonia: row.colonia,
    numeroCasa: row.numero_casa,
    lat: row.lat,
    lng: row.lng,
    observaciones: row.observaciones,
    tipoPago: row.tipo_pago,
    articulo: row.articulo,
    fechaEntrega: row.fecha_entrega,
    estado: row.estado,
    fotos,
    comentarios,
    creadoEn: row.creado_en,
    actualizadoEn: row.actualizado_en,
  };
}

function mensajeError(error: { message: string }, respaldo: string): string {
  return error.message || respaldo;
}

function porEstadoVacio(): Record<EstadoPedido, number> {
  return {
    pendiente: 0,
    atrasado: 0,
    completo: 0,
    cancelado: 0,
  };
}

/** Lista pedidos aplicando búsqueda, fecha, vendedor y ciclo de vida. */
export async function listarPedidos(
  filtros: FiltrosPedidos = {},
): Promise<Pedido[]> {
  let query = supabase.from('pedidos').select(PEDIDO_SELECT);

  if (filtros.historial !== undefined) {
    const estados = filtros.historial ? ESTADOS_HISTORIAL : ESTADOS_ACTIVOS;
    query = query.in('estado', [...estados]);
  }

  if (filtros.vendedorId) {
    query = query.eq('vendedor_id', filtros.vendedorId);
  }

  const termino = normalizar(filtros.busqueda ?? '');
  if (termino) {
    query = query.ilike('_busqueda', `%${termino}%`);
  }

  if (filtros.fechas === 'hoy') {
    query = query.eq('fecha_entrega', hoy());
  } else if (filtros.fechas === 'semana') {
    query = query.gte('fecha_entrega', hoy()).lte('fecha_entrega', diasDesdeHoy(6));
  }

  const { data, error } = await query.order('fecha_entrega', { ascending: true });

  if (error) {
    throw new Error(mensajeError(error, 'No se pudieron cargar los pedidos.'));
  }

  return ((data ?? []) as unknown as PedidoRow[]).map(mapearPedido);
}

/** Devuelve el pedido indicado o `null` si no existe. */
export async function obtenerPedido(id: string): Promise<Pedido | null> {
  const { data, error } = await supabase
    .from('pedidos')
    .select(PEDIDO_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error(mensajeError(error, 'No se pudo cargar el pedido.'));
  }

  return data ? mapearPedido(data as unknown as PedidoRow) : null;
}

/** Reemplaza por completo las fotos de un pedido manteniendo el orden. */
async function reemplazarFotos(
  pedidoId: string,
  fotos: string[],
): Promise<void> {
  const { error: errorBorrado } = await supabase
    .from('pedido_fotos')
    .delete()
    .eq('pedido_id', pedidoId);

  if (errorBorrado) {
    throw new Error(
      mensajeError(
        errorBorrado,
        'No se pudieron actualizar las fotos del pedido.',
      ),
    );
  }

  if (fotos.length === 0) {
    return;
  }

  const { error } = await supabase.from('pedido_fotos').insert(
    fotos.map((url, indice) => ({
      pedido_id: pedidoId,
      url,
      orden: indice + 1,
    })),
  );

  if (error) {
    throw new Error(
      mensajeError(error, 'No se pudieron guardar las fotos del pedido.'),
    );
  }
}

/** Crea un pedido para el vendedor indicado y lo deja al inicio de la lista. */
export async function crearPedido(
  input: NuevoPedidoInput,
  vendedor: Vendedor,
): Promise<Pedido> {
  const ahora = new Date().toISOString();
  const { data, error } = await supabase
    .from('pedidos')
    .insert({
      vendedor_id: vendedor.id,
      nombre: input.nombre,
      apellidos: input.apellidos,
      telefono: input.telefono,
      calle: input.calle,
      colonia: input.colonia,
      numero_casa: input.numeroCasa,
      lat: input.lat,
      lng: input.lng,
      observaciones: input.observaciones,
      tipo_pago: input.tipoPago,
      articulo: input.articulo,
      fecha_entrega: input.fechaEntrega,
      estado: input.estado,
      creado_en: ahora,
      actualizado_en: ahora,
    })
    .select('id')
    .single();

  if (error) {
    throw new Error(mensajeError(error, 'No se pudo crear el pedido.'));
  }

  const id = (data as { id: string }).id;
  await reemplazarFotos(id, input.fotos);

  const pedido = await obtenerPedido(id);
  if (!pedido) {
    throw new Error('No se pudo leer el pedido recién creado.');
  }

  return pedido;
}

/** Actualiza los campos editables de un pedido existente. */
export async function actualizarPedido(
  id: string,
  input: NuevoPedidoInput,
): Promise<Pedido> {
  const { error } = await supabase
    .from('pedidos')
    .update({
      nombre: input.nombre,
      apellidos: input.apellidos,
      telefono: input.telefono,
      calle: input.calle,
      colonia: input.colonia,
      numero_casa: input.numeroCasa,
      lat: input.lat,
      lng: input.lng,
      observaciones: input.observaciones,
      tipo_pago: input.tipoPago,
      articulo: input.articulo,
      fecha_entrega: input.fechaEntrega,
      estado: input.estado,
      actualizado_en: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) {
    throw new Error(mensajeError(error, 'No se pudo actualizar el pedido.'));
  }

  await reemplazarFotos(id, input.fotos);

  const pedido = await obtenerPedido(id);
  if (!pedido) {
    throw new Error('No se pudo leer el pedido actualizado.');
  }

  return pedido;
}

/** Cambia solo el estado de un pedido. */
export async function cambiarEstado(
  id: string,
  estado: EstadoPedido,
): Promise<Pedido> {
  const { data, error } = await supabase
    .from('pedidos')
    .update({
      estado,
      actualizado_en: new Date().toISOString(),
    })
    .eq('id', id)
    .select(PEDIDO_SELECT)
    .single();

  if (error) {
    throw new Error(mensajeError(error, 'No se pudo cambiar el estado del pedido.'));
  }

  return mapearPedido(data as unknown as PedidoRow);
}

async function obtenerUsuarioId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    throw new Error(
      'Tu sesión expiró. Vuelve a iniciar sesión para comentar.',
    );
  }

  return data.user.id;
}

/** Publica un comentario del usuario autenticado en el pedido indicado. */
export async function crearComentario(
  pedidoId: string,
  texto: string,
): Promise<void> {
  const autorId = await obtenerUsuarioId();
  const { error } = await supabase.from('pedido_comentarios').insert({
    pedido_id: pedidoId,
    autor_id: autorId,
    texto,
  });

  if (error) {
    throw new Error(mensajeError(error, 'No se pudo publicar el comentario.'));
  }
}

/** Actualiza el texto de un comentario propio. */
export async function editarComentario(
  comentarioId: string,
  texto: string,
): Promise<void> {
  const { error } = await supabase
    .from('pedido_comentarios')
    .update({ texto })
    .eq('id', comentarioId);

  if (error) {
    throw new Error(mensajeError(error, 'No se pudo editar el comentario.'));
  }
}

/** Borra un comentario propio. */
export async function borrarComentario(comentarioId: string): Promise<void> {
  const { error } = await supabase
    .from('pedido_comentarios')
    .delete()
    .eq('id', comentarioId);

  if (error) {
    throw new Error(mensajeError(error, 'No se pudo borrar el comentario.'));
  }
}

type RpcPorVendedor = {
  vendedor_id?: string;
  vendedor_nombre?: string;
  total?: number;
  pendientes?: number;
  atrasados?: number;
  completos?: number;
  cancelados?: number;
};

type RpcEstadisticas = {
  total?: number;
  por_estado?: Partial<Record<EstadoPedido, number>>;
  por_vendedor?: RpcPorVendedor[];
};

/** Estadísticas globales o de un solo vendedor para el Dashboard. */
export async function obtenerEstadisticas(
  vendedorId?: string,
): Promise<DashboardStats> {
  const { data, error } = await supabase.rpc('obtener_estadisticas', {
    p_vendedor_id: vendedorId ?? null,
  });

  if (error) {
    throw new Error(mensajeError(error, 'No se pudieron cargar las estadísticas.'));
  }

  const stats = (data ?? {}) as RpcEstadisticas;
  const porEstado = porEstadoVacio();
  for (const estado of Object.keys(porEstado) as EstadoPedido[]) {
    porEstado[estado] = Number(stats.por_estado?.[estado] ?? 0);
  }

  return {
    total: Number(stats.total ?? 0),
    porEstado,
    porVendedor: (stats.por_vendedor ?? []).map((v) => ({
      vendedorId: v.vendedor_id ?? '',
      vendedorNombre: v.vendedor_nombre ?? '',
      total: Number(v.total ?? 0),
      pendientes: Number(v.pendientes ?? 0),
      atrasados: Number(v.atrasados ?? 0),
      completos: Number(v.completos ?? 0),
      cancelados: Number(v.cancelados ?? 0),
    })),
  };
}
