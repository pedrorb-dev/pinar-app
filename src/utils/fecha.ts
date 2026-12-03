/**
 * Utilidades de fecha del dominio. Las fechas de entrega viajan como string
 * `YYYY-MM-DD` en hora local para evitar desfases de zona horaria.
 */

const FORMATO_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const MS_POR_DIA = 24 * 60 * 60 * 1000;

function aISO(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/** Fecha de hoy como `YYYY-MM-DD` en hora local. */
export function hoy(): string {
  return aISO(new Date());
}

/** Suma `dias` (puede ser negativo) a hoy y devuelve `YYYY-MM-DD`. */
export function diasDesdeHoy(dias: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + dias);
  return aISO(fecha);
}

/** Convierte `YYYY-MM-DD` a un `Date` local a medianoche; `null` si no existe en el calendario. */
export function parsearFecha(fecha: string): Date | null {
  const partes = FORMATO_ISO.exec(fecha);
  if (!partes) {
    return null;
  }

  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  const date = new Date(anio, mes - 1, dia);

  if (
    date.getFullYear() !== anio ||
    date.getMonth() !== mes - 1 ||
    date.getDate() !== dia
  ) {
    return null;
  }

  return date;
}

/** `true` si `fecha` es un `YYYY-MM-DD` válido y existente en el calendario. */
export function esFechaValida(fecha: string): boolean {
  return parsearFecha(fecha) !== null;
}

/** Formatea `YYYY-MM-DD` como `1 dic 2026`. */
export function formatearFecha(fecha: string): string {
  const date = parsearFecha(fecha);
  if (!date) {
    return fecha;
  }

  return `${date.getDate()} ${MESES[date.getMonth()]} ${date.getFullYear()}`;
}

/** Formatea un timestamp ISO 8601 como `2 dic 2026, 09:30`. */
export function formatearFechaHora(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) {
    return iso;
  }

  const hora = String(fecha.getHours()).padStart(2, '0');
  const minuto = String(fecha.getMinutes()).padStart(2, '0');
  const dia = `${fecha.getDate()} ${MESES[fecha.getMonth()]} ${fecha.getFullYear()}`;

  return `${dia}, ${hora}:${minuto}`;
}

/**
 * Días entre dos fechas `YYYY-MM-DD` (`hasta - desde`).
 * Positivo si `hasta` es posterior. `null` si alguna fecha es inválida.
 */
export function diasEntre(desde: string, hasta: string): number | null {
  const inicio = parsearFecha(desde);
  const fin = parsearFecha(hasta);
  if (!inicio || !fin) {
    return null;
  }

  return Math.round((fin.getTime() - inicio.getTime()) / MS_POR_DIA);
}
