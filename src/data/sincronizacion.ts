import {
  listarComentariosPendientes,
  listarPedidosPendientes,
  limpiarCacheHistorial,
  obtenerEstadoSincronizacion,
  quitarComentarioPendiente,
  remapearPedidoLocal,
  guardarPedidoLocal,
  desalojarFotoLocal,
  type PedidoPendiente,
} from '@/data/local-pedidos';
import { reemplazarFotos } from '@/data/pedidos-repository';
import { esUriLocal, subirFotoDomicilio } from '@/data/storage-repository';
import { bdDisponible } from '@/lib/db';
import { supabase } from '@/lib/supabase';
import type { Pedido } from '@/types/pedido';
import { mensajeDeError } from '@/utils/errores';

let sincronizacionEnCurso: Promise<void> | null = null;

type ContextoSync = {
  id: string;
  esAdmin: boolean;
};

type FotosSubidas = {
  urls: string[];
  /** URIs locales subidas; se desalojan solo si la fila quedó sincronizada. */
  locales: string[];
};

/**
 * Sube en orden las fotos que siguen siendo locales. Las URLs remotas se
 * conservan tal cual para no volver a subirlas.
 */
async function subirFotosPedido(pedido: Pedido): Promise<FotosSubidas> {
  const urls: string[] = [];
  const locales: string[] = [];

  for (const foto of pedido.fotos) {
    if (esUriLocal(foto.url)) {
      urls.push(await subirFotoDomicilio(foto.url));
      locales.push(foto.url);
    } else {
      urls.push(foto.url);
    }
  }

  return { urls, locales };
}

function camposPedido(pedido: Pedido) {
  return {
    nombre: pedido.nombre,
    apellidos: pedido.apellidos,
    telefono: pedido.telefono,
    calle: pedido.calle,
    colonia: pedido.colonia,
    numero_casa: pedido.numeroCasa,
    lat: pedido.lat,
    lng: pedido.lng,
    observaciones: pedido.observaciones,
    tipo_pago: pedido.tipoPago,
    articulo: pedido.articulo,
    fecha_entrega: pedido.fechaEntrega,
    estado: pedido.estado,
  };
}

async function insertarPedidoEnServidor(
  pedido: Pedido,
  fotos: string[],
): Promise<string> {
  const { data, error } = await supabase
    .from('pedidos')
    .insert({
      vendedor_id: pedido.vendedorId,
      ...camposPedido(pedido),
      creado_en: pedido.creadoEn,
      actualizado_en: pedido.actualizadoEn,
    })
    .select('id')
    .single();

  if (error) {
    throw new Error(
      mensajeDeError(error, 'No se pudo crear el pedido pendiente.'),
    );
  }

  const idServidor = (data as { id: string }).id;
  await reemplazarFotos(idServidor, fotos);

  return idServidor;
}

async function actualizarPedidoEnServidor(
  pedido: Pedido,
  fotos: string[],
): Promise<void> {
  const { error } = await supabase
    .from('pedidos')
    .update({
      ...camposPedido(pedido),
      actualizado_en: pedido.actualizadoEn,
    })
    .eq('id', pedido.id);

  if (error) {
    throw new Error(
      mensajeDeError(error, 'No se pudo actualizar el pedido pendiente.'),
    );
  }

  await reemplazarFotos(pedido.id, fotos);
}

async function sincronizarPedido({
  pedido,
  syncEstado,
}: PedidoPendiente): Promise<void> {
  const { urls, locales } = await subirFotosPedido(pedido);
  const fotos = urls.map((url) => ({ id: '', url }));

  if (syncEstado === 'pendiente') {
    const idServidor = await insertarPedidoEnServidor(pedido, urls);

    await remapearPedidoLocal(pedido.id, {
      ...pedido,
      id: idServidor,
      fotos,
      pendienteSync: false,
    });
  } else {
    await actualizarPedidoEnServidor(pedido, urls);
    await guardarPedidoLocal(
      { ...pedido, fotos, pendienteSync: false },
      'sincronizado',
    );
  }

  // La fila ya quedó sincronizada: recién ahora se liberan los archivos.
  for (const local of locales) {
    await desalojarFotoLocal(local);
  }
}

/**
 * Identifica al usuario de la sesión local. Los pendientes propios se suben
 * siempre; los modificados de otros vendedores solo cuando el usuario es admin
 * (es el único que puede editarlos).
 */
async function obtenerContexto(): Promise<ContextoSync | null> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;

  if (!user) {
    return null;
  }

  if (user.user_metadata?.rol === 'admin') {
    return { id: user.id, esAdmin: true };
  }

  try {
    const { data: perfil } = await supabase
      .from('vendedores')
      .select('rol')
      .eq('id', user.id)
      .maybeSingle();

    return { id: user.id, esAdmin: perfil?.rol === 'admin' };
  } catch {
    return { id: user.id, esAdmin: false };
  }
}

async function ejecutarSincronizacion(): Promise<void> {
  if (!bdDisponible()) {
    return;
  }

  const contexto = await obtenerContexto();
  if (!contexto) {
    return;
  }

  let pendientes: PedidoPendiente[] = [];
  try {
    pendientes = await listarPedidosPendientes();
  } catch {
    return;
  }

  // Pedido → fotos → marcas limpias. Cada fila es independiente: si falla,
  // se conserva como estaba y se reintenta en el siguiente disparo.
  for (const pendiente of pendientes) {
    const { pedido, syncEstado } = pendiente;
    const esPropio = pedido.vendedorId === contexto.id;
    const puedeSincronizar = esPropio
      ? true
      : contexto.esAdmin && syncEstado === 'modificado';

    if (!puedeSincronizar) {
      continue;
    }

    try {
      await sincronizarPedido(pendiente);
    } catch {
      // Se reintenta en el próximo disparo.
    }
  }

  // Comentarios: solo los de pedidos que ya quedaron sincronizados.
  try {
    const comentarios = await listarComentariosPendientes();

    for (const comentario of comentarios) {
      try {
        const estado = await obtenerEstadoSincronizacion(comentario.pedidoId);

        if (estado !== 'sincronizado') {
          continue;
        }

        const { error } = await supabase.from('pedido_comentarios').insert({
          id: comentario.id,
          pedido_id: comentario.pedidoId,
          autor_id: comentario.autorId,
          texto: comentario.texto,
          creado_en: comentario.creadoEn,
        });

        if (error) {
          // Si un intento anterior insertó el comentario pero falló al limpiar
          // la cola, el UUID repetido marca el alta como ya aplicada.
          if ((error as { code?: string }).code !== '23505') {
            continue;
          }
        }

        await quitarComentarioPendiente(comentario.id);
      } catch {
        // Se reintenta en el próximo disparo.
      }
    }
  } catch {
    // La cola se conserva completa para el próximo intento.
  }

  try {
    await limpiarCacheHistorial();
  } catch {
    // La caché se limpiará en la próxima lectura online.
  }
}

/**
 * Sube a Supabase los pedidos, fotos y comentarios que quedaron pendientes
 * sin conexión. Las llamadas concurrentes comparten la misma ejecución.
 */
export function sincronizarPendientes(): Promise<void> {
  if (!sincronizacionEnCurso) {
    sincronizacionEnCurso = ejecutarSincronizacion().finally(() => {
      sincronizacionEnCurso = null;
    });
  }

  return sincronizacionEnCurso;
}
