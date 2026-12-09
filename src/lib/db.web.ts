import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * En web la capa offline está deshabilitada: `expo-sqlite` depende del build
 * `wa-sqlite` y de cabeceras COOP/COEP, que no están configuradas. Este archivo
 * evita importar el módulo en el bundle web (Metro resuelve `.web.ts`
 * automáticamente) manteniendo la misma API que `db.ts`.
 */
export function bdDisponible(): boolean {
  return false;
}

export function obtenerBd(): Promise<SQLiteDatabase> {
  return Promise.reject(
    new Error('La base de datos local no está disponible en web.'),
  );
}
