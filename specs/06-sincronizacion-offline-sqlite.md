# SPEC 06 — Sincronización offline con SQLite

> **Estado:** Aprobado
> **Depende de:** SPEC 02, SPEC 04, SPEC 05
> **Fecha:** 2026-12-05
> **Objetivo:** Agregar almacenamiento local con SQLite y sincronización automática con Supabase para que crear, editar, comentar y cambiar el estado de pedidos funcione sin conexión y suba (desalojando lo pendiente) al recuperar internet.

## Por qué existe este spec

Hoy todo pasa por Supabase: `listarPedidos`, `obtenerPedido`, `crearPedido`, `actualizarPedido`, `cambiarEstado` y `crearComentario` llaman directo a Postgres/Storage y fallan sin red. El README define el producto como offline-first y deja esta pieza pendiente. Este spec añade una capa local (SQLite) y un sincronizador que sube lo pendiente al volver la conexión.

## Alcance

**Dentro:**

- Instalar `expo-sqlite`, `@react-native-community/netinfo` y `expo-crypto` (`npx expo install`). `expo-file-system` ya está instalado.
- Capa de BD local (`src/lib/db.ts`) con caché de pedidos activos y cola de comentarios pendientes.
- Detección de red con NetInfo (`src/lib/red.ts`) y disparo de sincronización en inicio, resume y reconexión.
- Modelo caché local de pedidos activos + cola de pendientes, con estado de sincronización por fila.
- Lectura local-first: sin red se lee de SQLite; con red se lee de Supabase y se refresca la caché.
- Escritura local-first: crear, editar, cambiar estado y comentar persisten en SQLite y se marcan pendientes.
- Sincronización (`src/data/sincronizacion.ts`): subir nuevos (INSERT), modificados (UPDATE), fotos locales y comentarios pendientes; limpiar marcas y desalojar archivos locales.
- Insignia "Pendiente de sincronizar" en la tarjeta del pedido.
- Conservar pendientes por usuario (se asocian a `vendedor_id` y se sincronizan al volver a iniciar sesión).
- Actualización de `AGENTS.md` y `README.md`.

**Fuera de alcance (para specs futuros):**

- Caché offline del historial (`completo`/`cancelado`): solo se cachean activos.
- Editar o borrar comentarios ya sincronizados sin conexión (solo se encolan comentarios nuevos).
- Detección y resolución de conflictos avanzada (se usa "última escritura gana").
- Sincronización en web (solo Android/iOS).
- Dashboard/estadísticas, mapa o gestión de usuarios offline.
- Clean Architecture (se mantiene la estructura plana actual).
- Tests automatizados (el repo no tiene infraestructura de test).

## Modelo de datos

### SQLite (`src/lib/db.ts`)

```sql
-- Caché de pedidos activos + cola de pendientes
create table if not exists pedidos (
  id text primary key,                  -- UUID servidor o local (nuevos)
  vendedor_id text not null,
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
  fotos text not null default '[]',      -- JSON string[] (URLs remotas o file:// locales)
  comentarios text not null default '[]',-- JSON ComentarioPedido[]
  creado_en text not null,
  actualizado_en text not null,
  sync_estado text not null default 'sincronizado' -- 'pendiente' | 'modificado' | 'sincronizado'
);

create index if not exists pedidos_vendedor_idx on pedidos(vendedor_id);

-- Comentarios creados sin conexión (pendientes de insertar)
create table if not exists comentarios_pendientes (
  id text primary key,                  -- UUID local
  pedido_id text not null,              -- id del pedido (local o servidor)
  autor_id text not null,
  texto text not null,
  creado_en text not null
);
```

Notas:

- `sync_estado = 'pendiente'` = pedido nuevo creado offline (falta INSERT). `'modificado'` = pedido ya sincronizado editado offline (falta UPDATE). `'sincronizado'` = limpio.
- El id local de un pedido nuevo se genera en cliente con `Crypto.randomUUID()` (de `expo-crypto`); tras el INSERT se reemplaza por el id del servidor.
- `fotos` guarda URIs `file://` (aún sin subir) y URLs remotas mezcladas; al sincronizar se suben las locales, se borran los archivos y se deja solo URLs.

### TypeScript (`src/types/pedido.ts`)

```ts
export type EstadoSincronizacion = "pendiente" | "modificado" | "sincronizado";

// Pedido gana una marca de lectura para la UI (no se persiste en Supabase)
export type Pedido = {
  // ... existentes
  pendienteSync?: boolean; // true si la fila local tiene sync_estado !== 'sincronizado'
};
```

Mapeo: el repositorio local convierte la fila SQLite en `Pedido` (wrappea `fotos` como `FotoPedido[]` con `id: ''` para URIs locales) y fija `pendienteSync`.

## Plan de implementación

1. **Dependencias.** `npx expo install expo-sqlite @react-native-community/netinfo expo-crypto`. Verificar: `npx tsc --noEmit` limpio y la app abre. Sin cambios en `app.json` (autolinking).
2. **Capa de BD y red.** Crear `src/lib/db.ts` (abre la BD, crea las tablas de arriba) y `src/lib/red.ts` (`hayConexion()` con `NetInfo.fetch()` y hook `useRed()` suscrito al estado). Verificar: `npx tsc --noEmit` limpio.
3. **Repositorio local.** Crear `src/data/local-pedidos.ts` con CRUD sobre SQLite: `leerPedidosLocales(filtros)`, `leerPedidoLocal(id)`, `guardarPedidoLocal(pedido, syncEstado)`, `marcarModificado(id)`, `encolarComentario(...)`, `listarPedidosPendientes()`, `desalojarFotoLocal(uri)`. Verificar: `npx tsc --noEmit` limpio.
4. **Routing local-first.** En `src/data/pedidos-repository.ts`, hacer que `listarPedidos`/`obtenerPedido` lean de SQLite si no hay conexión (y refresquen caché al leer en línea), y que `crearPedido`/`actualizarPedido`/`cambiarEstado`/`crearComentario` escriban en SQLite marcando `pendiente`/`modificado`/encolando cuando no hay red. Verificar en device: crear sin red persiste localmente.
5. **Sincronizador.** Crear `src/data/sincronizacion.ts` con `sincronizarPendientes()`: por cada fila `pendiente`, subir fotos locales (`subirFotoDomicilio`) → INSERT → remapear id local a id servidor; por cada `modificado`, subir fotos y UPDATE (última escritura gana); luego insertar los `comentarios_pendientes` cuyo pedido ya está sincronizado; borrar archivos locales y limpiar marcas. Si un paso falla, la fila queda como estaba para el próximo disparo. Verificar alternando red.
6. **Disparador.** Crear `src/hooks/use-sincronizacion.ts` y montarlo en `src/app/_layout.tsx` (dentro de `AuthProvider`): al montar, al pasar `AppState` a `active` y al pasar NetInfo de desconectado a conectado, llamar `sincronizarPendientes()`. Verificar sincronización automática al reconectar.
7. **Insignia en UI.** En `src/components/pedido-card.tsx`, mostrar "Pendiente de sincronizar" cuando `pedido.pendienteSync` sea `true`. Verificar visible en pedidos creados/editados sin red.
8. **Documentación y cierre.** Actualizar `AGENTS.md` (SQLite + NetInfo + desalojo + sincronización local-first) y `README.md` (marcar offline-first como implementado). Verificar: `npx tsc --noEmit` y `npm run lint` limpios.

## Criterios de aceptación

- [ ] `npx tsc --noEmit` y `npm run lint` terminan sin errores.
- [ ] Sin conexión se puede crear un pedido (con foto y comentario) y persiste en SQLite.
- [ ] Un pedido creado offline aparece en la lista con la insignia "Pendiente de sincronizar".
- [ ] Sin conexión se puede editar un pedido ya sincronizado y queda marcado `modificado`.
- [ ] Sin conexión se puede cambiar el estado de un pedido y queda marcado `modificado`.
- [ ] Sin conexión se pueden navegar los pedidos activos desde la caché local.
- [ ] Al recuperar conexión (o al abrir/reanudar la app) los pendientes se suben en orden: pedido → fotos → comentarios.
- [ ] Tras sincronizar, el pedido creado offline existe en Supabase, su foto está en Storage y su comentario está asociado.
- [ ] Tras sincronizar, las marcas pendientes se limpian y los archivos de fotos locales se desalojan.
- [ ] Un pedido nuevo offline recibe el id del servidor y sus comentarios quedan vinculados a ese id.
- [ ] Si la sincronización falla, los pendientes se conservan y se reintentan en el siguiente disparo.
- [ ] Los pendientes se conservan por usuario al cerrar sesión y se sincronizan cuando el mismo usuario vuelve.
- [ ] En web la app no crashea aunque la sincronización no aplique.
- [ ] `AGENTS.md` y `README.md` describen la sincronización offline.

## Decisiones tomadas y descartadas

- **Sí:** caché local completa de pedidos activos + cola de pendientes. Descartado solo-cola (no permitiría editar offline pedidos ya sincronizados) y caché del historial (la infla sin necesidad).
- **Sí:** estructura plana actual (`src/data`, `src/hooks`, `src/lib`). Descartado introducir Clean Architecture ahora: más churn sin beneficio inmediato.
- **Sí:** local-first por conectividad (NetInfo) dentro de `pedidos-repository.ts`, sin cambiar los hooks. Descartado un facade nuevo y reescribir los hooks.
- **Sí:** "última escritura gana" en edición. Descartado servidor-gana y detectar/avisar conflictos: complejidad innecesaria para el modelo actual.
- **Sí:** disparo por NetInfo + inicio + resume. Descartado solo NetInfo (pierde casos de app en segundo plano) y botón manual.
- **Sí:** reintento en el siguiente disparo. Descartado backoff agresivo (batería/complejidad) y reintento manual.
- **Sí:** conservar pendientes por usuario (`vendedor_id`). Descartado bloquear logout y descartar al logout.
- **Sí:** comentarios offline solo de alta (cola). Descartado editar/borrar comentarios offline (deferido).
- **Sí:** id local `Crypto.randomUUID()` y remapeo a id servidor tras INSERT. Evita colisiones y ata fotos/comentarios al pedido correcto.
- **Sí:** solo Android/iOS. Descartado web (superficie de prueba extra y `expo-sqlite` web usa wa-sqlite).
- **Sí:** insignia "Pendiente de sincronizar" en la tarjeta.
- **Sí:** desalojar fotos locales tras subirlas a Storage.

## Riesgos

| Riesgo                                                            | Mitigación                                                                                                        |
| :---------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------- |
| `expo-sqlite`/`netinfo` son nativos                               | Se prueban en device o development build; `expo-sqlite` y `netinfo` están en Expo Go.                             |
| "Última escritura gana" pisa cambios de otro usuario o del cron   | Aceptado; el UPDATE solo manda los campos editados y el cron `atrasado` se reaplica en servidor tras sincronizar. |
| El cron "atrasado" no corre en local                              | Un pedido pendiente no pasa a `atrasado` hasta sincronizar; se acepta y se computa en servidor.                   |
| Foto subida pero INSERT falla (desalojo parcial)                  | Se conserva la URI local hasta que el pedido se inserte; se reusa en el reintento.                                |
| Caché desincronizada tras leer online y cerrar la app             | Se refresca la caché en cada lectura online y tras sincronizar.                                                   |
| Pedido creado offline no visible en otro device hasta sincronizar | Aceptado: la fuente de verdad es Supabase tras la sincronización.                                                 |
| Admin cachea todos los pedidos (puede crecer)                     | Se cachean solo activos y se limpia la caché de historial al leer; aceptado para el volumen esperado.             |

## Lo que **no** va en este spec

- Caché offline del historial (completo/cancelado).
- Editar o borrar comentarios ya sincronizados sin conexión.
- Detección/resolución de conflictos avanzada.
- Sincronización en web.
- Dashboard/estadísticas, mapa o gestión de usuarios offline.
- Clean Architecture.
- Tests automatizados.

Cada uno, si se implementa, va en su propio spec.
