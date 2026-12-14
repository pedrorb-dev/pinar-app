import { randomUUID } from 'expo-crypto';

import {
  encolarComentario,
  filtrarPedidos,
  guardarPedidoLocal,
  leerPedidoLocal,
  leerPedidosLocales,
  limpiarCacheHistorial,
  obtenerEstadoSincronizacion,
  quitarPedidoLocal,
  reemplazarCacheActivos,
} from '@/data/local-pedidos';
import { subirFotosDomicilio } from '@/data/storage-repository';
import { bdDisponible } from '@/lib/db';
import {
  claveEstadisticas,
  guardarInstantanea,
  leerInstantanea,
} from '@/lib/instantaneas';
import { hayConexion } from '@/lib/red';
import { supabase } from '@/lib/supabase';
import type {
  ComentarioPedido,
  EstadoPedido,
  NuevoPedidoInput,
  Pedido,
  Vendedor,
} from '@/types/pedido';
import { esErrorDeRed, mensajeDeError } from '@/utils/errores';
import { diasDesdeHoy, hoy } from '@/utils/fecha';
import { normalizar } from '@/utils/texto';

export { normalizar } from '@/utils/texto';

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
  /** `remoto` = consultado ahora; `cache` = última instantánea guardada. */
  origen: 'remoto' | 'cache';
  /** ISO 8601 de la última consulta remota exitosa (solo con `origen: 'cache'`). */
  actualizadoEn?: string;
};

type DatosDashboard = Omit<DashboardStats, 'origen' | 'actualizadoEn'>;

const ESTADOS_ACTIVOS: readonly EstadoPedido[] = ['pendiente', 'atrasado'];
const ESTADOS_HISTORIAL: readonly EstadoPedido[] = ['completo', 'cancelado'];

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

function mensajeError(error: unknown, respaldo: string): string {
  return mensajeDeError(error, respaldo);
}

function porEstadoVacio(): Record<EstadoPedido, number> {
  return {
    pendiente: 0,
    atrasado: 0,
    completo: 0,
    cancelado: 0,
  };
}

function esActivo(estado: EstadoPedido): boolean {
  return estado === 'pendiente' || estado === 'atrasado';
}

/**
 * `true` cuando conviene operar contra SQLite: hay caché local disponible y
 * NetInfo reporta que no hay conexión. En web la capa local no existe y se
 * mantiene el comportamiento remoto.
 */
async function debeUsarLocal(): Promise<boolean> {
  return bdDisponible() && !(await hayConexion());
}

/** Guarda la versión remota en la caché solo si sigue siendo un pedido activo. */
async function cachearPedidoRemoto(pedido: Pedido): Promise<void> {
  if (!bdDisponible()) {
    return;
  }

  if (esActivo(pedido.estado)) {
    await guardarPedidoLocal(pedido, 'sincronizado');
  } else {
    await quitarPedidoLocal(pedido.id);
  }
}

/** Lista pedidos aplicando búsqueda, fecha, vendedor y ciclo de vida. */
async function listarPedidosRemotos(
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

/**
 * Lista local-first: sin red lee de SQLite; con red consulta Supabase y
 * refresca la caché de activos sin pisar los pendientes locales.
 */
export async function listarPedidos(
  filtros: FiltrosPedidos = {},
): Promise<Pedido[]> {
  if (await debeUsarLocal()) {
    return leerPedidosLocales(filtros);
  }

  try {
    if (filtros.historial) {
      const pedidos = await listarPedidosRemotos(filtros);
      await limpiarCacheHistorial();
      return pedidos;
    }

    // Activos: se trae el alcance completo (vendedor o todos para admin) para
    // refrescar la caché y luego se filtra en local, incluyendo pendientes.
    const activos = await listarPedidosRemotos({
      vendedorId: filtros.vendedorId,
      historial: false,
    });
    await reemplazarCacheActivos(activos, filtros.vendedorId);

    // Con red se devuelven los remotos (traen el nombre del vendedor y los ids
    // de fotos) y se añaden los pendientes locales que aún no están en
    // Supabase, para conservar la insignia y los creados sin conexión.
    const porId = new Map(activos.map((pedido) => [pedido.id, pedido]));

    if (bdDisponible()) {
      const locales = await leerPedidosLocales(filtros);
      for (const local of locales) {
        if (local.pendienteSync) {
          porId.set(local.id, local);
        }
      }
    }

    return filtrarPedidos([...porId.values()], filtros);
  } catch (causa) {
    if (bdDisponible()) {
      const locales = await leerPedidosLocales(filtros);
      if (locales.length > 0) {
        return locales;
      }
    }

    throw new Error(mensajeError(causa, 'No se pudieron cargar los pedidos.'));
  }
}

/** Devuelve el pedido indicado o `null` si no existe. */
async function obtenerPedidoRemoto(id: string): Promise<Pedido | null> {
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

/**
 * Local-first: sin red devuelve la copia en caché; con red lee Supabase y la
 * refresca, salvo que haya cambios locales pendientes de subir.
 */
export async function obtenerPedido(id: string): Promise<Pedido | null> {
  if (await debeUsarLocal()) {
    return leerPedidoLocal(id);
  }

  try {
    const remoto = await obtenerPedidoRemoto(id);

    if (remoto) {
      const estadoSync = await obtenerEstadoSincronizacion(id);

      if (estadoSync && estadoSync !== 'sincronizado') {
        const local = await leerPedidoLocal(id);
        if (local) {
          return local;
        }
      }

      await cachearPedidoRemoto(remoto);
      return remoto;
    }

    const local = await leerPedidoLocal(id);
    return local ?? null;
  } catch (causa) {
    const local = await leerPedidoLocal(id);
    if (local) {
      return local;
    }

    throw new Error(mensajeError(causa, 'No se pudo cargar el pedido.'));
  }
}

/** Reemplaza por completo las fotos de un pedido manteniendo el orden. */
export async function reemplazarFotos(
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

/** Crea el pedido en Supabase subiendo antes sus fotos locales. */
async function crearPedidoRemoto(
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
  const fotos = await subirFotosDomicilio(input.fotos);
  await reemplazarFotos(id, fotos);

  const pedido = await obtenerPedidoRemoto(id);
  if (!pedido) {
    throw new Error('No se pudo leer el pedido recién creado.');
  }

  return pedido;
}

/** Crea el pedido en SQLite con un id local y lo deja pendiente de subir. */
async function crearPedidoLocal(
  input: NuevoPedidoInput,
  vendedor: Vendedor,
): Promise<Pedido> {
  const ahora = new Date().toISOString();

  const pedido: Pedido = {
    id: randomUUID(),
    vendedorId: vendedor.id,
    vendedorNombre: vendedor.nombre,
    nombre: input.nombre,
    apellidos: input.apellidos,
    telefono: input.telefono,
    calle: input.calle,
    colonia: input.colonia,
    numeroCasa: input.numeroCasa,
    lat: input.lat,
    lng: input.lng,
    observaciones: input.observaciones,
    tipoPago: input.tipoPago,
    articulo: input.articulo,
    fechaEntrega: input.fechaEntrega,
    estado: input.estado,
    fotos: input.fotos.map((url) => ({ id: '', url })),
    comentarios: [],
    creadoEn: ahora,
    actualizadoEn: ahora,
    pendienteSync: true,
  };

  await guardarPedidoLocal(pedido, 'pendiente');

  return pedido;
}

/** Crea un pedido para el vendedor indicado y lo deja al inicio de la lista. */
export async function crearPedido(
  input: NuevoPedidoInput,
  vendedor: Vendedor,
): Promise<Pedido> {
  if (await debeUsarLocal()) {
    return crearPedidoLocal(input, vendedor);
  }

  const pedido = await crearPedidoRemoto(input, vendedor);
  await cachearPedidoRemoto(pedido);

  return pedido;
}

/** Actualiza los campos editables del pedido en Supabase (subiendo fotos). */
async function actualizarPedidoRemoto(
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

  const fotos = await subirFotosDomicilio(input.fotos);
  await reemplazarFotos(id, fotos);

  const pedido = await obtenerPedidoRemoto(id);
  if (!pedido) {
    throw new Error('No se pudo leer el pedido actualizado.');
  }

  return pedido;
}

/** Aplica la edición sobre la copia local y la marca según su estado previo. */
async function actualizarPedidoLocal(
  id: string,
  input: NuevoPedidoInput,
): Promise<Pedido> {
  const existente = await leerPedidoLocal(id);

  if (!existente) {
    throw new Error(
      'El pedido no está disponible sin conexión. Vuelve a abrirlo cuando recuperes internet.',
    );
  }

  const estadoSync = await obtenerEstadoSincronizacion(id);

  const pedido: Pedido = {
    ...existente,
    nombre: input.nombre,
    apellidos: input.apellidos,
    telefono: input.telefono,
    calle: input.calle,
    colonia: input.colonia,
    numeroCasa: input.numeroCasa,
    lat: input.lat,
    lng: input.lng,
    observaciones: input.observaciones,
    tipoPago: input.tipoPago,
    articulo: input.articulo,
    fechaEntrega: input.fechaEntrega,
    estado: input.estado,
    fotos: input.fotos.map((url) => ({ id: '', url })),
    actualizadoEn: new Date().toISOString(),
    pendienteSync: true,
  };

  await guardarPedidoLocal(
    pedido,
    estadoSync === 'pendiente' ? 'pendiente' : 'modificado',
  );

  return pedido;
}

/** Actualiza los campos editables de un pedido existente. */
export async function actualizarPedido(
  id: string,
  input: NuevoPedidoInput,
): Promise<Pedido> {
  // Un pedido pendiente todavía no existe en Supabase: se edita en local hasta
  // que el sincronizador lo inserte (aunque en ese momento ya haya red).
  const estadoSync = await obtenerEstadoSincronizacion(id);

  if (estadoSync === 'pendiente' || (await debeUsarLocal())) {
    return actualizarPedidoLocal(id, input);
  }

  const pedido = await actualizarPedidoRemoto(id, input);
  await cachearPedidoRemoto(pedido);

  return pedido;
}

/** Cambia solo el estado de un pedido en Supabase. */
async function cambiarEstadoRemoto(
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

/** Cambia el estado en la copia local y la marca según su estado previo. */
async function cambiarEstadoLocal(
  id: string,
  estado: EstadoPedido,
): Promise<Pedido> {
  const existente = await leerPedidoLocal(id);

  if (!existente) {
    throw new Error(
      'El pedido no está disponible sin conexión. Vuelve a abrirlo cuando recuperes internet.',
    );
  }

  const estadoSync = await obtenerEstadoSincronizacion(id);

  const pedido: Pedido = {
    ...existente,
    estado,
    actualizadoEn: new Date().toISOString(),
    pendienteSync: true,
  };

  await guardarPedidoLocal(
    pedido,
    estadoSync === 'pendiente' ? 'pendiente' : 'modificado',
  );

  return pedido;
}

/** Cambia solo el estado de un pedido. */
export async function cambiarEstado(
  id: string,
  estado: EstadoPedido,
): Promise<Pedido> {
  // Igual que en la edición: un pedido pendiente aún no está en Supabase.
  const estadoSync = await obtenerEstadoSincronizacion(id);

  if (estadoSync === 'pendiente' || (await debeUsarLocal())) {
    return cambiarEstadoLocal(id, estado);
  }

  const pedido = await cambiarEstadoRemoto(id, estado);
  await cachearPedidoRemoto(pedido);

  return pedido;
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

/** Publica un comentario en Supabase como el usuario autenticado. */
async function crearComentarioRemoto(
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

/**
 * Obtiene el autor desde la sesión guardada localmente. A diferencia de
 * `getUser()`, `getSession()` no requiere red, así que funciona offline.
 */
async function obtenerAutorLocal(): Promise<{ id: string; nombre: string }> {
  const { data, error } = await supabase.auth.getSession();
  const user = data.session?.user;

  if (error || !user) {
    throw new Error(
      'Tu sesión expiró. Vuelve a iniciar sesión para comentar.',
    );
  }

  const nombre =
    typeof user.user_metadata?.nombre === 'string'
      ? user.user_metadata.nombre
      : '';

  return { id: user.id, nombre };
}

/** Publica un comentario del usuario autenticado en el pedido indicado. */
export async function crearComentario(
  pedidoId: string,
  texto: string,
): Promise<void> {
  const estadoSync = await obtenerEstadoSincronizacion(pedidoId);
  // Un pedido creado offline todavía no existe en Supabase: su comentario
  // debe esperar en la cola aunque en ese momento haya conexión.
  const debeEncolar =
    estadoSync === 'pendiente' || (await debeUsarLocal());

  if (debeEncolar) {
    const autor = await obtenerAutorLocal();
    await encolarComentario({
      pedidoId,
      autorId: autor.id,
      autor: autor.nombre,
      texto,
    });
    return;
  }

  await crearComentarioRemoto(pedidoId, texto);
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

const MENSAJE_ESTADISTICAS = 'No se pudieron cargar las estadísticas.';

const MENSAJE_SIN_INSTANTANEA =
  'Sin conexión y aún no hay datos guardados del dashboard. Conéctate una vez para verlos.';

async function obtenerEstadisticasRemotas(
  vendedorId?: string,
): Promise<DatosDashboard> {
  const { data, error } = await supabase.rpc('obtener_estadisticas', {
    p_vendedor_id: vendedorId ?? null,
  });

  if (error) {
    throw error;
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

/** Devuelve la última instantánea guardada o lanza un mensaje amable. */
async function estadisticasDesdeInstantanea(
  clave: string,
): Promise<DashboardStats> {
  const instantanea = await leerInstantanea<DatosDashboard>(clave);
  if (!instantanea) {
    throw new Error(MENSAJE_SIN_INSTANTANEA);
  }

  return {
    ...instantanea.datos,
    origen: 'cache',
    actualizadoEn: instantanea.actualizadoEn,
  };
}

/**
 * Estadísticas globales o de un solo vendedor para el Dashboard. Es remoto-first:
 * cada respuesta buena se guarda como instantánea y, sin red (o ante un fallo
 * de DNS/red), se devuelve la última guardada.
 */
export async function obtenerEstadisticas(
  vendedorId?: string,
): Promise<DashboardStats> {
  const clave = claveEstadisticas(vendedorId);

  if (!(await hayConexion())) {
    return estadisticasDesdeInstantanea(clave);
  }

  try {
    const datos = await obtenerEstadisticasRemotas(vendedorId);
    await guardarInstantanea(clave, datos);
    return { ...datos, origen: 'remoto' };
  } catch (causa) {
    // NetInfo puede reportar conexión con un portal cautivo o DNS roto.
    if (esErrorDeRed(causa)) {
      return estadisticasDesdeInstantanea(clave);
    }

    throw new Error(mensajeDeError(causa, MENSAJE_ESTADISTICAS));
  }
}
