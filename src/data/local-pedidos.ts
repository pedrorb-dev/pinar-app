import { randomUUID } from 'expo-crypto';
import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { FiltrosPedidos } from '@/data/pedidos-repository';
import { esUriLocal } from '@/data/storage-repository';
import { bdDisponible, obtenerBd } from '@/lib/db';
import type {
  ComentarioPedido,
  EstadoPedido,
  EstadoSincronizacion,
  Pedido,
  TipoPago,
} from '@/types/pedido';
import { diasDesdeHoy, hoy } from '@/utils/fecha';
import { normalizar } from '@/utils/texto';

type FilaPedido = {
  id: string;
  vendedor_id: string;
  vendedor_nombre: string;
  nombre: string;
  apellidos: string;
  telefono: string;
  calle: string;
  colonia: string;
  numero_casa: string;
  lat: number | null;
  lng: number | null;
  observaciones: string;
  tipo_pago: TipoPago;
  articulo: string;
  fecha_entrega: string;
  estado: EstadoPedido;
  fotos: string;
  comentarios: string;
  creado_en: string;
  actualizado_en: string;
  sync_estado: EstadoSincronizacion;
};

export type EstadoPendiente = Exclude<EstadoSincronizacion, 'sincronizado'>;

/** Pedido en cola con el estado que determina si toca INSERT o UPDATE. */
export type PedidoPendiente = {
  pedido: Pedido;
  syncEstado: EstadoPendiente;
};

function parsearJson<T>(texto: string, respaldo: T): T {
  try {
    return JSON.parse(texto) as T;
  } catch {
    return respaldo;
  }
}

function mapearFila(fila: FilaPedido): Pedido {
  const urls = parsearJson<string[]>(fila.fotos, []);
  const comentarios = parsearJson<ComentarioPedido[]>(fila.comentarios, []);

  return {
    id: fila.id,
    vendedorId: fila.vendedor_id,
    vendedorNombre: fila.vendedor_nombre,
    nombre: fila.nombre,
    apellidos: fila.apellidos,
    telefono: fila.telefono,
    calle: fila.calle,
    colonia: fila.colonia,
    numeroCasa: fila.numero_casa,
    lat: fila.lat,
    lng: fila.lng,
    observaciones: fila.observaciones,
    tipoPago: fila.tipo_pago,
    articulo: fila.articulo,
    fechaEntrega: fila.fecha_entrega,
    estado: fila.estado,
    fotos: urls.map((url) => ({ id: '', url })),
    comentarios: comentarios
      .slice()
      .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn)),
    creadoEn: fila.creado_en,
    actualizadoEn: fila.actualizado_en,
    pendienteSync: fila.sync_estado !== 'sincronizado',
  };
}

/** Reproduce el filtro `_busqueda` de Postgres: nombre, apellidos, teléfono y colonia. */
function coincideBusqueda(pedido: Pedido, termino: string): boolean {
  if (!termino) {
    return true;
  }

  const texto = normalizar(
    `${pedido.nombre} ${pedido.apellidos} ${pedido.telefono} ${pedido.colonia}`,
  );

  return texto.includes(termino);
}

/** Aplica en memoria los mismos filtros que la consulta remota. */
export function filtrarPedidos(
  pedidos: Pedido[],
  filtros: FiltrosPedidos = {},
): Pedido[] {
  const termino = normalizar(filtros.busqueda ?? '');
  const hoyISO = hoy();
  const finSemana = diasDesdeHoy(6);

  return pedidos
    .filter((pedido) => {
      if (filtros.vendedorId && pedido.vendedorId !== filtros.vendedorId) {
        return false;
      }

      if (filtros.historial !== undefined) {
        const esHistorial =
          pedido.estado === 'completo' || pedido.estado === 'cancelado';
        if (filtros.historial !== esHistorial) {
          return false;
        }
      }

      if (filtros.fechas === 'hoy' && pedido.fechaEntrega !== hoyISO) {
        return false;
      }

      if (
        filtros.fechas === 'semana' &&
        (pedido.fechaEntrega < hoyISO || pedido.fechaEntrega > finSemana)
      ) {
        return false;
      }

      return coincideBusqueda(pedido, termino);
    })
    .sort((a, b) => a.fechaEntrega.localeCompare(b.fechaEntrega));
}

/** Lee la caché local aplicando los mismos filtros que la consulta remota. */
export async function leerPedidosLocales(
  filtros: FiltrosPedidos = {},
): Promise<Pedido[]> {
  if (!bdDisponible()) {
    return [];
  }

  const db = await obtenerBd();
  const filas = await db.getAllAsync<FilaPedido>(
    'select * from pedidos order by fecha_entrega asc',
  );

  return filtrarPedidos(filas.map(mapearFila), filtros);
}

/** Devuelve el pedido de la caché local o `null` si no está guardado. */
export async function leerPedidoLocal(id: string): Promise<Pedido | null> {
  if (!bdDisponible()) {
    return null;
  }

  const db = await obtenerBd();
  const fila = await db.getFirstAsync<FilaPedido>(
    'select * from pedidos where id = ?',
    [id],
  );

  return fila ? mapearFila(fila) : null;
}

/** Estado de sincronización de una fila local (`null` si no existe). */
export async function obtenerEstadoSincronizacion(
  id: string,
): Promise<EstadoSincronizacion | null> {
  if (!bdDisponible()) {
    return null;
  }

  const db = await obtenerBd();
  const fila = await db.getFirstAsync<{ sync_estado: EstadoSincronizacion }>(
    'select sync_estado from pedidos where id = ?',
    [id],
  );

  return fila?.sync_estado ?? null;
}

/** Inserta o reemplaza una fila con el estado de sincronización indicado. */
function insertarFila(
  db: SQLiteDatabase,
  pedido: Pedido,
  syncEstado: EstadoSincronizacion,
): Promise<unknown> {
  return db.runAsync(
    `insert or replace into pedidos (
      id, vendedor_id, vendedor_nombre, nombre, apellidos, telefono, calle,
      colonia, numero_casa, lat, lng, observaciones, tipo_pago, articulo,
      fecha_entrega, estado, fotos, comentarios, creado_en, actualizado_en,
      sync_estado
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      pedido.id,
      pedido.vendedorId,
      pedido.vendedorNombre,
      pedido.nombre,
      pedido.apellidos,
      pedido.telefono,
      pedido.calle,
      pedido.colonia,
      pedido.numeroCasa,
      pedido.lat,
      pedido.lng,
      pedido.observaciones,
      pedido.tipoPago,
      pedido.articulo,
      pedido.fechaEntrega,
      pedido.estado,
      JSON.stringify(pedido.fotos.map((foto) => foto.url)),
      JSON.stringify(pedido.comentarios),
      pedido.creadoEn,
      pedido.actualizadoEn,
      syncEstado,
    ],
  );
}

/** Inserta o reemplaza el pedido en SQLite con el estado de sincronización dado. */
export async function guardarPedidoLocal(
  pedido: Pedido,
  syncEstado: EstadoSincronizacion,
): Promise<void> {
  if (!bdDisponible()) {
    return;
  }

  await insertarFila(await obtenerBd(), pedido, syncEstado);
}

/**
 * Refresca la caché de activos con la lectura online: reemplaza las filas
 * limpias del alcance (vendedor o todos para admin) sin tocar las pendientes
 * ni las modificadas offline, que deben conservarse hasta sincronizar.
 */
export async function reemplazarCacheActivos(
  pedidos: Pedido[],
  vendedorId?: string,
): Promise<void> {
  if (!bdDisponible()) {
    return;
  }

  const db = await obtenerBd();

  await db.withTransactionAsync(async () => {
    if (vendedorId) {
      await db.runAsync(
        `delete from pedidos where vendedor_id = ? and sync_estado = 'sincronizado'`,
        [vendedorId],
      );
    } else {
      await db.runAsync(
        `delete from pedidos where sync_estado = 'sincronizado'`,
      );
    }

    for (const pedido of pedidos) {
      await insertarFila(db, pedido, 'sincronizado');
    }
  });
}

/** La caché solo guarda activos: descarta el historial ya sincronizado. */
export async function limpiarCacheHistorial(): Promise<void> {
  if (!bdDisponible()) {
    return;
  }

  const db = await obtenerBd();
  await db.runAsync(
    `delete from pedidos
      where sync_estado = 'sincronizado'
        and estado in ('completo', 'cancelado')`,
  );
}

/** Quita de la caché un pedido limpio (por ejemplo, al pasar a historial). */
export async function quitarPedidoLocal(id: string): Promise<void> {
  if (!bdDisponible()) {
    return;
  }

  const db = await obtenerBd();
  await db.runAsync(
    `delete from pedidos where id = ? and sync_estado = 'sincronizado'`,
    [id],
  );
}

/**
 * Marca como `modificado` un pedido que ya estaba sincronizado. Un pedido aún
 * `pendiente` conserva ese estado para que la sincronización haga el INSERT.
 */
export async function marcarModificado(id: string): Promise<void> {
  if (!bdDisponible()) {
    return;
  }

  const db = await obtenerBd();
  await db.runAsync(
    `update pedidos set sync_estado = 'modificado'
      where id = ? and sync_estado = 'sincronizado'`,
    [id],
  );
}

/** Marca la fila como limpia una vez subida a Supabase. */
export async function marcarSincronizado(id: string): Promise<void> {
  if (!bdDisponible()) {
    return;
  }

  const db = await obtenerBd();
  await db.runAsync(`update pedidos set sync_estado = 'sincronizado' where id = ?`, [
    id,
  ]);
}

export type ComentarioPendienteInput = {
  pedidoId: string;
  autorId: string;
  texto: string;
  /** Nombre del autor para mostrarlo en la caché local. */
  autor?: string;
  creadoEn?: string;
};

async function agregarComentarioLocal(
  db: SQLiteDatabase,
  pedidoId: string,
  comentario: ComentarioPedido,
): Promise<void> {
  const fila = await db.getFirstAsync<{ comentarios: string }>(
    'select comentarios from pedidos where id = ?',
    [pedidoId],
  );

  if (!fila) {
    return;
  }

  const comentarios = parsearJson<ComentarioPedido[]>(fila.comentarios, []);
  comentarios.push(comentario);

  await db.runAsync('update pedidos set comentarios = ? where id = ?', [
    JSON.stringify(comentarios),
    pedidoId,
  ]);
}

/**
 * Encola un comentario creado sin conexión y lo añade a la caché local para
 * que aparezca de inmediato en el detalle del pedido.
 */
export async function encolarComentario(
  input: ComentarioPendienteInput,
): Promise<ComentarioPedido> {
  const comentario: ComentarioPedido = {
    id: randomUUID(),
    autorId: input.autorId,
    autor: input.autor ?? '',
    texto: input.texto,
    creadoEn: input.creadoEn ?? new Date().toISOString(),
  };

  if (!bdDisponible()) {
    return comentario;
  }

  const db = await obtenerBd();
  await db.runAsync(
    `insert or replace into comentarios_pendientes
      (id, pedido_id, autor_id, texto, creado_en)
      values (?, ?, ?, ?, ?)`,
    [
      comentario.id,
      input.pedidoId,
      comentario.autorId,
      comentario.texto,
      comentario.creadoEn,
    ],
  );

  await agregarComentarioLocal(db, input.pedidoId, comentario);

  return comentario;
}

/** Pedidos locales que aún tienen algo pendiente de subir, en orden de creación. */
export async function listarPedidosPendientes(): Promise<PedidoPendiente[]> {
  if (!bdDisponible()) {
    return [];
  }

  const db = await obtenerBd();
  const filas = await db.getAllAsync<FilaPedido>(
    `select * from pedidos
      where sync_estado in ('pendiente', 'modificado')
      order by creado_en asc`,
  );

  return filas.map((fila) => ({
    pedido: mapearFila(fila),
    syncEstado: fila.sync_estado as EstadoPendiente,
  }));
}

export type ComentarioPendiente = {
  id: string;
  pedidoId: string;
  autorId: string;
  texto: string;
  creadoEn: string;
};

type FilaComentarioPendiente = {
  id: string;
  pedido_id: string;
  autor_id: string;
  texto: string;
  creado_en: string;
};

/** Comentarios creados offline que esperan subir a Supabase. */
export async function listarComentariosPendientes(): Promise<ComentarioPendiente[]> {
  if (!bdDisponible()) {
    return [];
  }

  const db = await obtenerBd();
  const filas = await db.getAllAsync<FilaComentarioPendiente>(
    'select * from comentarios_pendientes order by creado_en asc',
  );

  return filas.map((fila) => ({
    id: fila.id,
    pedidoId: fila.pedido_id,
    autorId: fila.autor_id,
    texto: fila.texto,
    creadoEn: fila.creado_en,
  }));
}

/** Quita de la cola un comentario ya insertado en Supabase. */
export async function quitarComentarioPendiente(id: string): Promise<void> {
  if (!bdDisponible()) {
    return;
  }

  const db = await obtenerBd();
  await db.runAsync('delete from comentarios_pendientes where id = ?', [id]);
}

/**
 * Reemplaza el id local de un pedido recién insertado por el id del servidor,
 * conserva sus comentarios y reasocia los comentarios en cola al id nuevo.
 */
export async function remapearPedidoLocal(
  idLocal: string,
  pedido: Pedido,
): Promise<void> {
  if (!bdDisponible()) {
    return;
  }

  const db = await obtenerBd();

  await db.withTransactionAsync(async () => {
    await db.runAsync('delete from pedidos where id = ?', [idLocal]);
    await insertarFila(db, pedido, 'sincronizado');
    await db.runAsync(
      'update comentarios_pendientes set pedido_id = ? where pedido_id = ?',
      [pedido.id, idLocal],
    );
  });
}

/** Borra el archivo local de una foto ya subida; ignora URLs y errores. */
export async function desalojarFotoLocal(uri: string): Promise<void> {
  if (!bdDisponible() || !esUriLocal(uri)) {
    return;
  }

  try {
    const archivo = new File(uri);
    if (archivo.exists) {
      archivo.delete();
    }
  } catch {
    // Si el archivo ya no está o no se puede borrar no debe bloquear la sync.
  }
}
