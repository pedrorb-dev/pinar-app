/**
 * Normaliza los errores de Supabase/red en mensajes aptos para el usuario.
 * El detalle técnico solo se registra en consola durante el desarrollo.
 */

type ErrorConDetalle = {
  message?: unknown;
  code?: unknown;
  name?: unknown;
};

const MENSAJE_SIN_CONEXION =
  'Sin conexión a internet. Revisa tu red e intenta de nuevo.';

const PATRONES_RED = [
  'unknownhostexception',
  'unable to resolve host',
  'network request failed',
  'networkerror',
  'failed to fetch',
  'fetch failed',
  'enotfound',
  'econnrefused',
  'econnreset',
  'etimedout',
  'authretryablefetcherror',
  'socket',
  'timeout',
];

function textoDe(causa: unknown): string {
  if (typeof causa === 'string') {
    return causa;
  }

  if (causa instanceof Error) {
    return `${causa.name}: ${causa.message}`;
  }

  if (causa && typeof causa === 'object') {
    const detalle = causa as ErrorConDetalle;
    return [detalle.name, detalle.message]
      .filter(
        (parte): parte is string =>
          typeof parte === 'string' && parte.length > 0,
      )
      .join(': ');
  }

  return '';
}

function mensajeDirecto(causa: unknown): string {
  if (typeof causa === 'string') {
    return causa;
  }

  if (causa && typeof causa === 'object') {
    const mensaje = (causa as ErrorConDetalle).message;
    if (typeof mensaje === 'string') {
      return mensaje;
    }
  }

  return '';
}

function codigoDe(causa: unknown): string {
  if (causa && typeof causa === 'object') {
    const codigo = (causa as ErrorConDetalle).code;
    if (typeof codigo === 'string') {
      return codigo.toUpperCase();
    }
  }

  return '';
}

/** `true` cuando el error proviene de falta de red/DNS y no de Postgres. */
export function esErrorDeRed(causa: unknown): boolean {
  const texto = textoDe(causa).toLowerCase();
  return PATRONES_RED.some((patron) => texto.includes(patron));
}

function mensajeDeCodigo(codigo: string): string | null {
  switch (codigo) {
    case 'PGRST301':
    case 'PGRST302':
      return 'Tu sesión expiró. Vuelve a iniciar sesión.';
    case '42501':
      return 'No tienes permisos para esta acción.';
    case '23505':
      return 'Ya existe un registro con esos datos.';
    case 'PGRST202':
    case '42P01':
      return 'El servidor no está actualizado. Contacta al administrador.';
    case 'INVALID_CREDENTIALS':
      return 'Correo o contraseña incorrectos.';
    case 'EMAIL_NOT_CONFIRMED':
      return 'Confirma tu correo antes de iniciar sesión.';
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_REGISTERED':
      return 'Ya existe una cuenta con ese correo.';
    case 'WEAK_PASSWORD':
      return 'La contraseña es demasiado débil. Usa al menos 6 caracteres.';
    default:
      return null;
  }
}

function registrarEnDesarrollo(causa: unknown): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.warn('[error]', causa);
  }
}

/**
 * Devuelve un mensaje apto para mostrar al usuario. Nunca reenvía códigos ni
 * trazas técnicas: la causa original queda solo en la consola de desarrollo.
 */
export function mensajeDeError(causa: unknown, respaldo: string): string {
  registrarEnDesarrollo(causa);

  if (esErrorDeRed(causa)) {
    return MENSAJE_SIN_CONEXION;
  }

  // Errores lanzados a propósito por nuestras funciones SQL (RAISE EXCEPTION):
  // sus mensajes son de dominio y sí conviene mostrarlos.
  if (codigoDe(causa) === 'P0001') {
    const mensaje = mensajeDirecto(causa);
    if (mensaje) {
      return mensaje;
    }
  }

  const porCodigo = mensajeDeCodigo(codigoDe(causa));
  if (porCodigo) {
    return porCodigo;
  }

  return respaldo;
}
