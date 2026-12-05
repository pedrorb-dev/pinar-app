# SPEC 04 — Foto de domicilio y comentarios de seguimiento

> **Estado:** Aprobado
> **Depende de:** SPEC 02
> **Fecha:** 2026-12-04
> **Objetivo:** Añadir la captura de una foto de domicilio (cámara o galería) con `expo-image-picker` y su subida a Supabase Storage, y habilitar la creación, edición y borrado de comentarios de seguimiento en el detalle del pedido.

> **Actualización (2026-12-05):** la restricción de "varias fotos por pedido" quedó implementada como extensión posterior: hasta 5 fotos por pedido persistidas en `public.pedido_fotos` (una fila por foto, con `orden`).

## Por qué existe este spec

La columna `foto_domicilio_url` y la tabla `pedido_comentarios` ya existen en Postgres (SPEC 02), pero la app solo las lee: en `pedido/[id].tsx` hay un `FotoPlaceholder` de solo lectura y los comentarios se muestran sin poder agregarlos. Este spec añade el flujo de escritura de ambas, sin tocar offline (sigue pendiente en otro spec).

## Alcance

**Dentro:**

- Instalar `expo-image-picker` y configurar su plugin de permisos en `app.json`.
- Bucket público `fachadas-pedidos` en Supabase Storage con policies de lectura pública y escritura autenticada.
- `src/data/storage-repository.ts` con `subirFotoDomicilio(uri)` y `esUriLocal(uri)`.
- Componente `src/components/foto-domicilio.tsx`: capturar con cámara o galería, previsualizar y quitar.
- Captura de foto en `pedido/nuevo.tsx` (alta) y `pedido/[id].tsx` (edición).
- Subida de la foto a Storage en el momento de guardar y persistencia de la URL en `foto_domicilio_url`.
- Añadir `autorId` a `ComentarioPedido` y mapearlo desde `pedido_comentarios.autor_id`.
- Policies RLS de INSERT/UPDATE/DELETE sobre `pedido_comentarios`.
- Funciones `crearComentario`, `editarComentario` y `borrarComentario` en `src/data/pedidos-repository.ts`.
- UI de comentarios en `pedido/[id].tsx`: campo nuevo + enviar, y editar/borrar sobre los comentarios propios.
- Actualización de `AGENTS.md` y `README.md`.

**Fuera de alcance (para specs futuros):**

- Varias fotos por pedido (solo una `foto_domicilio`).
- Sincronización offline (SQLite/NetInfo/desalojo): la foto se sube en línea.
- Compresión/redimensionado avanzado, marca de agua o recorte manual.
- Moderación de comentarios: el admin no edita ni borra comentarios ajenos.
- Notificaciones o correos al agregar comentarios.
- Adjuntar imágenes dentro de un comentario.
- Limpieza de fotos huérfanas en Storage al reemplazar la foto.
- Tests automatizados (el repo no tiene infraestructura de test).

## Modelo de datos

### SQL (Postgres + Storage, aplicado vía MCP)

```sql
-- Bucket público de Storage para las fachadas
insert into storage.buckets (id, name, public)
values ('fachadas-pedidos', 'fachadas-pedidos', true)
on conflict (id) do nothing;

-- Storage: lectura pública, escritura solo autenticada (sobre el bucket)
create policy "fachadas_public_read" on storage.objects
  for select using (bucket_id = 'fachadas-pedidos');

create policy "fachadas_auth_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'fachadas-pedidos');

create policy "fachadas_auth_update" on storage.objects
  for update to authenticated using (bucket_id = 'fachadas-pedidos');

create policy "fachadas_auth_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'fachadas-pedidos');

-- Comentarios: el dueño del pedido o un admin crean; el autor edita/borra lo propio
create policy "comentarios_insert" on public.pedido_comentarios
  for insert to authenticated
  with check (
    autor_id = auth.uid()
    and exists (
      select 1 from public.pedidos p
      where p.id = pedido_id
        and (p.vendedor_id = auth.uid() or public.es_admin())
    )
  );

create policy "comentarios_update" on public.pedido_comentarios
  for update to authenticated
  using (autor_id = auth.uid())
  with check (autor_id = auth.uid());

create policy "comentarios_delete" on public.pedido_comentarios
  for delete to authenticated
  using (autor_id = auth.uid());
```

Notas:

- El `with check (autor_id = auth.uid())` de `comentarios_insert` impide que un usuario atribuya un comentario a otro autor.
- `comentarios_select` (SPEC 02) ya limita la lectura al dueño o admin; no se modifica.
- El bucket es público, así que la URL pública sirve para `Image` sin token adicional.

### TypeScript

```ts
// src/types/pedido.ts — se añade autorId
export type ComentarioPedido = {
  id: string;
  autorId: string; // = pedido_comentarios.autor_id
  autor: string;
  texto: string;
  creadoEn: string; // ISO 8601
};
```

```ts
// src/data/storage-repository.ts
export function esUriLocal(uri: string): boolean; // true si no empieza por http(s)://
export async function subirFotoDomicilio(uri: string): Promise<string>; // sube y devuelve la URL pública
```

```ts
// src/data/pedidos-repository.ts — nuevas funciones de comentarios
export async function crearComentario(
  pedidoId: string,
  texto: string,
): Promise<void>;
export async function editarComentario(
  comentarioId: string,
  texto: string,
): Promise<void>;
export async function borrarComentario(comentarioId: string): Promise<void>;
```

Cambios de mapeo en `pedidos-repository.ts`:

- `PEDIDO_SELECT` añade `autor_id` al subselect de `comentarios`.
- `ComentarioRow` añade `autor_id: string`.
- `mapearComentario` copia `autorId: row.autor_id`.
- `crearComentario` inserta `{ pedido_id, autor_id: <uid de sesión>, texto }`; `editarComentario`/`borrarComentario` operan por `id`.

## Plan de implementación

1. **Dependencia y permisos.** Instalar `expo-image-picker` (`npx expo install expo-image-picker`). Añadir a `app.json` el plugin `["expo-image-picker", { "photosPermission": "…", "cameraPermission": "…" }]` con textos en español. Verificar: `npx tsc --noEmit` limpio; la app sigue abriendo.
2. **Bucket de Storage (vía MCP).** Aplicar el SQL del bucket y sus policies. Verificar con `execute_sql`: `select id, public from storage.buckets where id = 'fachadas-pedidos'` devuelve la fila con `public = true`.
3. **RLS de comentarios (vía MCP).** Aplicar las policies `comentarios_insert`, `comentarios_update` y `comentarios_delete`. Verificar con `execute_sql` en `pg_policies` para `pedido_comentarios`. La app actual sigue funcionando sin cambios.
4. **Repositorio de fotos.** Crear `src/data/storage-repository.ts` con `esUriLocal` y `subirFotoDomicilio` (lee los bytes del `uri` con `fetch` → `arrayBuffer`, sube a `fachadas-pedidos` en una ruta `fachadas/<uid>/<timestamp>-<nombre>` y devuelve `getPublicUrl(...).data.publicUrl`). Verificar: `npx tsc --noEmit` limpio.
5. **Tipos y repositorio de comentarios.** Añadir `autorId` a `ComentarioPedido`; actualizar `PEDIDO_SELECT`, `ComentarioRow` y `mapearComentario`; añadir `crearComentario`, `editarComentario` y `borrarComentario`. Verificar: `npx tsc --noEmit` limpio.
6. **Componente de foto.** Crear `src/components/foto-domicilio.tsx` con `uri` y `onCambiar(uri | null)` y `deshabilitado`. Si no hay `uri`: botones "Tomar foto" (`launchCameraAsync`) y "Elegir de galería" (`launchImageLibraryAsync`), con manejo de permisos denegados y fallback a galería en web. Si hay `uri`: previsualización con `Image` y botón "Quitar". Verificar en un dispositivo: capturar, previsualizar y quitar.
7. **Integrar foto en alta y edición.** En `pedido/nuevo.tsx` agregar una sección "Foto de domicilio" (via `children` de `PedidoForm`) con `FotoDomicilio`. En `pedido/[id].tsx` reemplazar `FotoPlaceholder` por `FotoDomicilio` respetando `soloLectura`. En el `guardar` de ambas pantallas, resolver la foto: si `valor.fotoDomicilio` es local, `subirFotoDomicilio` y usar la URL antes de `crearPedido`/`actualizarPedido`. Verificar: crear y editar un pedido con foto persiste la URL y la imagen se ve al recargar.
8. **UI de comentarios.** En `pedido/[id].tsx` añadir bajo la lista un campo de texto + botón "Enviar" (oculto en `soloLectura`); al enviar, `crearComentario(pedido.id, texto)` y `recargar()`. Ampliar `src/components/comentario-item.tsx` con `esPropio` y acciones "Editar"/"Borrar" (edición inline con guardar/cancelar; borrado con confirmación) llamando a `editarComentario`/`borrarComentario` y `recargar()`. Verificar: crear, editar y borrar comentarios persisten y se reflejan.
9. **Documentación y cierre.** Actualizar `AGENTS.md` (foto con `expo-image-picker` + Storage, comentarios con alta/edición/baja) y `README.md` (marcar fotos y comentarios como implementados; dejar offline como pendiente). Verificar: `npx tsc --noEmit` y `npm run lint` limpios.

## Criterios de aceptación

- [ ] `npx tsc --noEmit` y `npm run lint` terminan sin errores.
- [ ] El bucket `fachadas-pedidos` existe y es público.
- [ ] "Tomar foto" abre la cámara y "Elegir de galería" abre la galería.
- [ ] La foto seleccionada se previsualiza antes de guardar y "Quitar" la elimina.
- [ ] Si el usuario niega permisos, se muestra un mensaje y la app no crashea.
- [ ] Al crear un pedido con foto, la imagen se sube a `fachadas-pedidos` y su URL queda en `foto_domicilio_url` (visible al recargar).
- [ ] Al editar y cambiar la foto, la URL se actualiza y la nueva imagen se muestra.
- [ ] Un vendedor puede capturar foto al crear y al editar su propio pedido.
- [ ] El dueño del pedido y el admin ven el campo de comentarios y pueden publicar; el comentario aparece con autor y fecha.
- [ ] Un vendedor que no es dueño ve los comentarios en solo lectura, sin campo ni acciones de edición.
- [ ] El autor puede editar su comentario y el cambio persiste.
- [ ] El autor puede borrar su comentario (con confirmación) y desaparece.
- [ ] No se puede insertar un comentario con `autor_id` distinto del usuario autenticado (lo rechaza RLS).
- [ ] `AGENTS.md` y `README.md` describen la captura de foto y los comentarios de seguimiento.

## Decisiones tomadas y descartadas

- **Sí:** una sola foto por pedido (`foto_domicilio`). Descartado varias fotos de referencia: requeriría una tabla/imágenes nueva y cambiar el modelo.
- **Sí:** cámara y galería. Descartado solo cámara (no siempre se puede capturar en el momento) y solo galería (pierde el caso de campo).
- **Sí:** subir a Storage y guardar la URL pública en `foto_domicilio_url`. Descartado guardar solo URI local: la URL es la única forma de que la imagen sea visible para otros usuarios y sobreviva al dispositivo.
- **Sí:** capturar foto en alta y edición. Es un campo del pedido; ocultarlo en el alta obligaría a editar después solo para la foto.
- **Sí:** subir la foto en el momento de guardar, no al capturar. Evita archivos huérfanos al descartar y persiste la URL de forma atómica con el pedido.
- **Sí:** ruta de Storage `fachadas/<uid>/<timestamp>-<nombre>` sin depender del id del pedido (aún no existe en el alta).
- **Sí:** comentarios con policies RLS sobre `pedido_comentarios` (mismo patrón que `pedidos`), no con RPC. La regla es simple (dueño/admin crean, autor edita/borra) y RLS la cubre.
- **Sí:** el autor edita y borra solo sus propios comentarios. Descartado que el admin modere comentarios ajenos: queda fuera para mantener el alcance acotado.
- **Sí:** `autorId` en `ComentarioPedido` para saber en cliente si el usuario actual es el autor y mostrar las acciones.

## Riesgos

| Riesgo                                                                 | Mitigación                                                                                                  |
| :--------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------- |
| Reemplazar la foto deja un archivo huérfano en Storage                 | Aceptado en este spec; la limpieza de huérfanos va en otro spec.                                            |
| Leer el `uri` local como `arrayBuffer` falla en Android (`content://`) | Usar el `uri` tipo `file://` que devuelve `expo-image-picker` y `fetch` → `arrayBuffer`; probar en Android. |
| La cámara no está disponible en web o emulador                         | En web se ofrece solo galería; en emulador, el picker muestra mensaje y se cae a galería.                   |
| Permisos denegados bloquean la captura                                 | Manejar el resultado `canceled`/denegado con un mensaje y sin crashear.                                     |
| La policy de delete de Storage permite borrar a cualquier autenticado  | Aceptado (bucket dedicado y sin datos críticos); se puede acotar por propietario en un spec futuro.         |
| `expo-image-picker` requiere build de desarrollo por ser módulo nativo | El módulo está incluido en Expo Go; para builds standalone el plugin de `app.json` añade los permisos.      |

## Lo que **no** va en este spec

- Varias fotos por pedido.
- Sincronización offline (SQLite, NetInfo, desalojo local).
- Compresión avanzada, marca de agua o recorte manual.
- Moderación de comentarios por parte del admin.
- Notificaciones o correos por comentarios.
- Imágenes dentro de comentarios.
- Limpieza de fotos huérfanas en Storage.
- Tests automatizados.

Cada uno, si se implementa, va en su propio spec.
