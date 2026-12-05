# SPEC 05 — Mapa en tiempo real con Mapbox

> **Estado:** Aprobado
> **Depende de:** SPEC 02
> **Fecha:** 2026-12-05
> **Objetivo:** Agregar un mapa en tiempo real con Mapbox que muestra la posición propia del usuario y los pines de los pedidos (vendedor: los suyos; admin: todos), capturando coordenadas GPS al crear/editar y limitando el uso a 4500 aperturas mensuales mediante un contador en Supabase.

## Por qué existe este spec

Los pedidos solo guardan la dirección en texto (`calle`, `colonia`, `numero_casa`); no hay coordenadas ni forma de ver en un mapa dónde están las entregas ni la propia ubicación del vendedor en campo. Este spec añade la captura de lat/long al alta/edición y una pantalla de mapa con pines y posición propia, con un contador de uso para no pasarse de la cuota de Mapbox.

## Alcance

**Dentro:**

- Instalar `@rnmapbox/maps` y `expo-location` (`npx expo install`).
- Columnas `lat` y `lng` (nullable) en `public.pedidos`.
- Captura de coordenadas con `expo-location` (`getCurrentPositionAsync`) en el alta y edición del pedido.
- Tab **Mapa** en `src/app/(tabs)/mapa.tsx`, visible para `vendedor` y `admin`.
- Mapa con `@rnmapbox/maps`: `MapView` + `UserLocation` (posición propia en vivo) + `PointAnnotation` por pedido con coordenadas.
- Pines según rol: el vendedor ve sus pedidos; el admin ve todos.
- Al tocar un pin, abrir la app de mapas nativa del celular con las coordenadas (`Linking`).
- Contador global de aperturas del mapa en una tabla `public.mapa_uso` y RPC `incrementar_mapa_contador`.
- Bandera que se activa al llegar a 4500 y deshabilita el mapa (muestra aviso de límite).
- Reinicio automático del contador al cambiar de mes.
- Token `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN` en `.env` (gitignored) e inicialización de `Mapbox.setAccessToken`.
- Actualización de `AGENTS.md` y `README.md`.

**Fuera de alcance (para specs futuros):**

- Seguimiento en vivo de los vendedores por el admin (cada vendedor reportando posición continua a la BD).
- Geocodificación de direcciones (convertir calle/colonia a lat/lng).
- Rutas paso a paso dentro de la app (Mapbox Directions API).
- Reintentos automáticos, caché offline del mapa o modo sin conexión.
- Panel del admin para consultar el uso del contador.
- Reset manual del contador.
- Tests automatizados (el repo no tiene infraestructura de test).

## Modelo de datos

### SQL (Postgres, aplicado vía MCP)

```sql
-- Coordenadas del domicilio en pedidos (nullable: los pedidos previos no tienen)
alter table public.pedidos
  add column lat double precision,
  add column lng double precision;

-- Contador global de aperturas del mapa y bandera de cuota (fila única id = 1)
create table if not exists public.mapa_uso (
  id int primary key default 1 check (id = 1),
  mes text not null,                      -- 'YYYY-MM' del periodo actual
  peticiones int not null default 0,
  bandera boolean not null default false,
  actualizado_en timestamptz not null default now()
);

-- RPC: incrementa y devuelve el estado; reinicia solo al cambiar de mes.
-- Concurrencia segura por la fila única y `for update`.
create or replace function public.incrementar_mapa_contador()
returns table (peticiones int, bandera boolean, mes text)
language plpgsql security definer set search_path = public
as $$
declare
  actual text := to_char(now(), 'YYYY-MM');
  umbral int := 4500;
  fila public.mapa_uso;
begin
  select * into fila from public.mapa_uso where id = 1 for update;

  if not found then
    insert into public.mapa_uso (id, mes, peticiones, bandera)
    values (1, actual, 1, false)
    returning * into fila;
  elsif fila.mes <> actual then
    update public.mapa_uso
      set mes = actual, peticiones = 1, bandera = false, actualizado_en = now()
      where id = 1
      returning * into fila;
  else
    update public.mapa_uso
      set peticiones = peticiones + 1,
          bandera = (peticiones + 1 >= umbral),
          actualizado_en = now()
      where id = 1
      returning * into fila;
  end if;

  return query select fila.peticiones, fila.bandera, fila.mes;
end;
$$;

-- El cliente solo usa el RPC; mapa_uso queda en solo lectura para autenticados.
alter table public.mapa_uso enable row level security;

create policy "mapa_uso_select" on public.mapa_uso
  for select to authenticated using (true);

grant execute on function public.incrementar_mapa_contador() to authenticated;
```

Notas:

- `lat`/`lng` son `double precision` y `null` en los pedidos que aún no capturan ubicación.
- El cliente no inserta ni actualiza `mapa_uso` directamente: todo pasa por el RPC `security definer`, que bloquea la fila con `for update` y garantiza un conteo atómico.
- El reinicio mensual se resuelve comparando `mes` con `to_char(now(), 'YYYY-MM')`; no requiere `pg_cron`.

### TypeScript

```ts
// src/types/pedido.ts — Pedido gana lat/lng
export type Pedido = {
  // ... existentes
  lat: number | null; // latitud del domicilio
  lng: number | null; // longitud del domicilio
};
```

`NuevoPedidoInput` ya es `Omit<Pedido, ...>` + `{ fotos: string[] }`, así que hereda `lat`/`lng` automáticamente.

```ts
// src/data/mapa-repository.ts
export type EstadoMapa = {
  peticiones: number;
  bandera: boolean;
  mes: string; // 'YYYY-MM'
};

export async function abrirMapa(): Promise<EstadoMapa>; // llama a incrementar_mapa_contador
```

Cambios en `src/data/pedidos-repository.ts`:

- `PedidoRow` añade `lat: number | null` y `lng: number | null`.
- `mapearPedido` copia `lat` y `lng`.
- `crearPedido`/`actualizarPedido` insertan/actualizan `lat` y `lng`.

## Plan de implementación

1. **Dependencias y permisos.** Instalar `@rnmapbox/maps` y `expo-location` (`npx expo install @rnmapbox/maps expo-location`). Añadir a `app.json` el plugin `["expo-location", { "locationWhenInUsePermission": "…" }]` con texto en español. Verificar: `npx tsc --noEmit` limpio. Nota: `@rnmapbox/maps` es nativo y no está en Expo Go; se prueba en development build.
2. **Migración SQL (vía MCP).** Aplicar el SQL de arriba. Verificar con `execute_sql`: existen `lat`/`lng` en `pedidos`; existe la tabla `mapa_uso`; `incrementar_mapa_contador` aparece en `pg_proc`. La app actual sigue funcionando sin cambios.
3. **Tipos y repositorio de pedidos.** Añadir `lat`/`lng` a `Pedido` y mapearlos en `PedidoRow`/`mapearPedido`; incluirlos en `crearPedido` y `actualizarPedido`. Verificar: `npx tsc --noEmit` limpio.
4. **Repositorio del mapa.** Crear `src/data/mapa-repository.ts` con `abrirMapa()` que llama al RPC `incrementar_mapa_contador` y devuelve `EstadoMapa`. Verificar: `npx tsc --noEmit` limpio.
5. **Captura de ubicación en el formulario.** Añadir `lat`/`lng` al estado de `use-pedido-form` y una acción `capturarUbicacion` con `getCurrentPositionAsync`. En `pedido-form.tsx`, sección "Ubicación (para el mapa)" con botón "Usar mi ubicación actual", resumen de coordenadas y "Quitar". Al guardar, pasar `lat`/`lng` a `crearPedido`/`actualizarPedido`. Verificar en device: capturar, ver coordenadas y quitar; el pedido persiste lat/lng.
6. **Token de Mapbox.** Añadir `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=pk.…` a `.env` y llamar a `Mapbox.setAccessToken(...)` una vez en el arranque (`src/app/_layout.tsx` o un módulo `src/lib/mapbox.ts`). Verificar: la app arranca sin error.
7. **Componente de mapa.** Crear `src/components/mapa-pedidos.tsx` con `MapView`, `UserLocation`, `Camera` inicial y un `PointAnnotation` por pedido con coordenadas; al seleccionar un pin, abrir la app de mapas nativa con `Linking` (URL por plataforma: `maps.apple.com` en iOS, `geo:` en Android, fallback `google.com/maps/dir`). Verificar en device: se ven la posición propia y los pines; tocar un pin abre la navegación.
8. **Pantalla tab Mapa.** Crear `src/app/(tabs)/mapa.tsx`: al montar, `abrirMapa()`; si `bandera` es `true`, mostrar `EmptyState` "Límite de peticiones de mapas alcanzado este mes"; si no, cargar pedidos activos con `usePedidos({ historial: false, vendedorId: usuarioActual?.id })` y renderizar `MapaPedidos`. Registrar `Tabs.Screen name="mapa"` en `(tabs)/_layout.tsx` (visible para ambos roles, sin `href: null`). Verificar: el vendedor ve sus pedidos, el admin ve todos; cada apertura incrementa el contador.
9. **Documentación y cierre.** Actualizar `AGENTS.md` (mapa con `@rnmapbox/maps` + `expo-location`, contador `mapa_uso`, bandera a 4500, tab Mapa) y `README.md` (marcar mapa como implementado). Verificar: `npx tsc --noEmit` y `npm run lint` limpios.

## Criterios de aceptación

- [ ] `npx tsc --noEmit` y `npm run lint` terminan sin errores.
- [ ] Existen las columnas `lat` y `lng` en `public.pedidos`.
- [ ] Existen la tabla `mapa_uso` y el RPC `incrementar_mapa_contador`.
- [ ] Al crear o editar un pedido se puede capturar lat/lng con "Usar mi ubicación actual" y persisten en la BD.
- [ ] La tab **Mapa** aparece para `vendedor` y para `admin`.
- [ ] El mapa muestra la posición propia en vivo y un pin por cada pedido con coordenadas.
- [ ] El vendedor ve solo sus pedidos; el admin ve todos.
- [ ] Cada apertura de la tab **Mapa** incrementa `peticiones` en 1.
- [ ] Al llegar a 4500, `bandera` se pone en `true` y la tab muestra el aviso de límite en lugar del mapa.
- [ ] El contador se reinicia a 1 automáticamente al cambiar de mes.
- [ ] Tocar un pin abre la app de mapas nativa con las coordenadas del pedido.
- [ ] Los pedidos sin coordenadas no muestran pin.
- [ ] Denegar el permiso de ubicación no crashea la app.
- [ ] `AGENTS.md` y `README.md` describen el mapa, la captura de coordenadas y el contador.

## Decisiones tomadas y descartadas

- **Sí:** `@rnmapbox/maps` (SDK nativo). Descartado WebView + Mapbox GL JS (peor rendimiento e integración frágil con GPS) y Static Images (sin interactividad ni tiempo real). Implica development build, no Expo Go.
- **Sí:** capturar GPS al crear/editar y guardar `lat`/`lng`. Descartado geocodificar la dirección: la captura es más precisa, no consume peticiones de Geocoding y deja los pedidos previos sin pin (aceptado).
- **Sí:** `lat`/`lng` nullable. Los pedidos existentes sin coordenadas simplemente no muestran pin hasta editar y capturar.
- **Sí:** contador global en Supabase (`mapa_uso`). Descartado AsyncStorage por dispositivo: la cuenta de Mapbox es una sola y el límite es compartido.
- **Sí:** "petición" = cada apertura de la tab Mapa. Con el SDK nativo no hay conteo por tile (factura por MAU) ni rutas en la app; la apertura es la unidad simple y predecible.
- **Sí:** bandera a 4500 que deshabilita el mapa. Descartado solo mostrar aviso: se reservan 500 aperturas de margen para no pasarse del límite de 5000.
- **Sí:** reinicio automático mensual comparando `mes` en el RPC. Descartado `pg_cron` (dependencia extra) y reset manual (no pedido).
- **Sí:** abrir mapas nativos del celular al tocar un pin. Descartado rutas paso a paso con Directions API: añade peticiones facturables y complejidad.
- **Sí:** tab **Mapa** como punto de entrada, visible para ambos roles. Sigue el patrón de tabs existente.

## Riesgos

| Riesgo                                                      | Mitigación                                                                                   |
| :---------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| `@rnmapbox/maps` no funciona en Expo Go                     | Se desarrolla y prueba en development build (EAS), patrón ya presente en el proyecto.        |
| Token `pk.…` expuesto en el cliente                         | Es un token público de solo mapa; se restringe por dominio/referrer en la consola de Mapbox. |
| Concurrencia al incrementar el contador                     | Fila única `id = 1` + `for update` dentro del RPC `security definer`.                        |
| El reinicio mensual depende de la zona horaria del servidor | Aceptado: `to_char(now(), 'YYYY-MM')` usa la hora del servidor de Supabase.                  |
| Pedidos previos sin coordenadas no aparecen en el mapa      | Aceptado en este spec; se captura al editar el pedido.                                       |
| Permiso de ubicación denegado                               | La captura y el `UserLocation` muestran mensaje y no crashean (patrón de `foto-domicilio`).  |
| Sin `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN` la pantalla falla     | Se configura en `.env`; la pantalla muestra un error claro si falta el token.                |

## Lo que **no** va en este spec

- Seguimiento en vivo de los vendedores por el admin.
- Geocodificación de direcciones.
- Rutas paso a paso dentro de la app (Directions API).
- Caché o modo offline del mapa.
- Panel del admin para ver el uso del contador.
- Reset manual del contador.
- Tests automatizados.

Cada uno, si se implementa, va en su propio spec.
