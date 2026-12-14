import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';
import { mensajeDeError } from '@/utils/errores';

const BUCKET_FACHADAS = 'fachadas-pedidos';
const CARPETA_FACHADAS = 'fachadas';

const TIPOS_POR_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
};

/** `true` cuando `uri` apunta a un archivo local y todavía no a una URL remota. */
export function esUriLocal(uri: string): boolean {
  return !/^https?:\/\//i.test(uri.trim());
}

function nombreArchivo(uri: string): string {
  const sinQuery = uri.split(/[?#]/)[0] ?? '';
  const ultimo = sinQuery.split('/').pop() ?? '';
  const limpio = ultimo.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^-+/, '');

  return limpio || 'foto.jpg';
}

function tipoContenido(nombre: string): string {
  const extension = nombre.split('.').pop()?.toLowerCase() ?? '';

  return TIPOS_POR_EXTENSION[extension] ?? 'image/jpeg';
}

/**
 * Lee los bytes de un archivo local. En web `fetch` funciona con `blob:`/`data:`;
 * en nativo `fetch` no lee `file://` de forma fiable (guardaba una foto diminuta
 * y negra), así que se usa `File` de `expo-file-system`.
 */
async function leerBytesLocales(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') {
    const respuesta = await fetch(uri);
    return respuesta.arrayBuffer();
  }

  return new File(uri).arrayBuffer();
}

/**
 * Sube una foto local al bucket público de fachadas y devuelve su URL pública.
 * La ruta sigue el formato `fachadas/<uid>/<timestamp>-<nombre>`.
 */
export async function subirFotoDomicilio(uri: string): Promise<string> {
  const { data: usuario, error: errorUsuario } = await supabase.auth.getUser();

  if (errorUsuario || !usuario.user) {
    throw new Error('Tu sesión expiró. Vuelve a iniciar sesión para subir la foto.');
  }

  let contenido: ArrayBuffer;

  try {
    contenido = await leerBytesLocales(uri);
  } catch {
    throw new Error('No se pudo leer la foto seleccionada. Intenta de nuevo.');
  }

  if (contenido.byteLength === 0) {
    throw new Error('La foto seleccionada está vacía. Intenta con otra.');
  }

  const nombre = nombreArchivo(uri);
  const ruta = `${CARPETA_FACHADAS}/${usuario.user.id}/${Date.now()}-${nombre}`;

  const { error } = await supabase.storage
    .from(BUCKET_FACHADAS)
    .upload(ruta, contenido, {
      contentType: tipoContenido(nombre),
      upsert: false,
    });

  if (error) {
    throw new Error(
      mensajeDeError(error, 'No se pudo subir la foto del domicilio.'),
    );
  }

  const { data } = supabase.storage.from(BUCKET_FACHADAS).getPublicUrl(ruta);

  return data.publicUrl;
}

/**
 * Sube en orden las fotos locales y deja intactas las que ya son URLs remotas.
 * Devuelve la lista final de URLs lista para persistir en el pedido.
 */
export async function subirFotosDomicilio(uris: string[]): Promise<string[]> {
  const urls: string[] = [];

  for (const uri of uris) {
    urls.push(esUriLocal(uri) ? await subirFotoDomicilio(uri) : uri);
  }

  return urls;
}
