import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

const NOMBRE_BD = 'pinar.db';

let promesaBd: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * La sincronización offline solo aplica a Android/iOS. En web `expo-sqlite`
 * necesita el build `wa-sqlite` y cabeceras COOP/COEP, así que la capa local
 * queda deshabilitada sin romper la app.
 */
export function bdDisponible(): boolean {
  return Platform.OS !== 'web';
}

async function abrirBd(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(NOMBRE_BD);

  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    -- Caché de pedidos activos + cola de pendientes
    CREATE TABLE IF NOT EXISTS pedidos (
      id text primary key,
      vendedor_id text not null,
      vendedor_nombre text not null default '',
      nombre text not null,
      apellidos text not null,
      telefono text not null,
      calle text not null,
      colonia text not null,
      numero_casa text not null,
      lat real,
      lng real,
      observaciones text not null,
      tipo_pago text not null,
      articulo text not null,
      fecha_entrega text not null,
      estado text not null,
      fotos text not null default '[]',
      comentarios text not null default '[]',
      creado_en text not null,
      actualizado_en text not null,
      sync_estado text not null default 'sincronizado'
    );

    CREATE INDEX IF NOT EXISTS pedidos_vendedor_idx ON pedidos(vendedor_id);

    -- Comentarios creados sin conexión (pendientes de insertar)
    CREATE TABLE IF NOT EXISTS comentarios_pendientes (
      id text primary key,
      pedido_id text not null,
      autor_id text not null,
      texto text not null,
      creado_en text not null
    );
  `);

  // Migración defensiva para bases creadas antes de cachear el nombre del
  // vendedor: agrega la columna solo si todavía no existe.
  const columnas = await db.getAllAsync<{ name: string }>(
    'pragma table_info(pedidos)',
  );
  const tieneVendedorNombre = columnas.some(
    (columna) => columna.name === 'vendedor_nombre',
  );

  if (!tieneVendedorNombre) {
    await db.execAsync(
      `alter table pedidos add column vendedor_nombre text not null default ''`,
    );
  }

  return db;
}

/**
 * Devuelve la conexión única a SQLite, creándola y migrando el esquema la
 * primera vez. Si falla la apertura se descarta la promesa para reintentar.
 */
export async function obtenerBd(): Promise<SQLite.SQLiteDatabase> {
  if (!bdDisponible()) {
    throw new Error('La base de datos local no está disponible en web.');
  }

  if (!promesaBd) {
    promesaBd = abrirBd().catch((causa: unknown) => {
      promesaBd = null;
      throw causa;
    });
  }

  return promesaBd;
}
