# SPEC 07 — Dashboard y mapa sin conexión

> **Estado:** Aprobado
> **Depende de:** SPEC 02, SPEC 05, SPEC 06
> **Fecha:** 2026-12-08
> **Objetivo:** Evitar errores crudos de Supabase cuando no hay red y permitir que el Dashboard y el Mapa sigan siendo útiles con la última información disponible, sin consumir cuota del contador de mapas.

## Por qué existe este spec

La sincronización offline de SPEC 06 dejó fuera el Dashboard y el Mapa. Ambos siguen llamando directo a Supabase (`obtener_estadisticas` e `incrementar_mapa_contador`), así que sin conexión muestran el error de fetch/DNS en crudo (`java.net.UnknownHostException`) y el mapa ni siquiera llega a pintar los pines que sí están cacheados en SQLite.

La caché local solo guarda pedidos activos, por lo que el Dashboard no puede recalcularse desde SQLite: necesita el total y los estados `completo`/`cancelado`, que no se cachean. El contador del mapa, además, es una cuota mensual del servidor.

## Alcance

**Dentro:**

- Normalizador de errores (`src/utils/errores.ts`) que traduce fallos de red/DNS y códigos PostgREST a mensajes amables. El detalle técnico solo se registra en consola bajo `__DEV__`.
- Instantáneas locales (`src/lib/instantaneas.ts`, `AsyncStorage`) con la forma `{ datos, actualizadoEn }`.
- Dashboard: guardar cada respuesta buena de `obtenerEstadisticas` y, sin red (o ante un fallo de DNS/red), devolver la última instantánea con `origen: 'cache'` y aviso con fecha.
- Mapa: guardar el último `EstadoMapa`; sin red `abrirMapa()` no llama al RPC, no lanza y devuelve el estado cacheado. La pantalla muestra los pines locales y un aviso "Sin conexión". Esa apertura no consume cuota.
- Normalizar también los rechazos de red en `vendedores-repository.ts`, `listarPedidos`/`obtenerPedido` y el login, para no filtrar códigos técnicos.
- Actualización de `AGENTS.md` y `README.md`.

**Fuera de alcance (para specs futuros):**

- Cachear el perfil (`vendedores`) para arranques en frío sin red. Limitación conocida: sin conexión desde cero, `rol`/`usuarioActual` quedan `null` hasta recuperar red, lo que afecta a qué tabs se ven y al filtro por vendedor.
- Encolar aperturas del mapa hechas sin conexión para incrementar la cuota al reconectar.
- Caché offline del historial de pedidos.
- Tests automatizados (el repo no tiene infraestructura de test).

## Diseño

### Instantáneas (`src/lib/instantaneas.ts`)

- `claveEstadisticas(vendedorId?)` → `pinar.estadisticas.v1:<vendedorId|global>`.
- `CLAVE_MAPA` → `pinar.mapa.estado.v1`.
- `leerInstantanea<T>(clave)` / `guardarInstantanea(clave, datos)`. Cualquier fallo de `AsyncStorage` se ignora: la instantánea es una mejora, nunca debe romper la pantalla.
- Funciona también en web (AsyncStorage está instalado); no depende de SQLite.

### Dashboard

- `DashboardStats` gana `origen: 'remoto' | 'cache'` y `actualizadoEn?: string`.
- `obtenerEstadisticas` es remoto-first:
  1. Sin red (`hayConexion()` falso) → instantánea.
  2. Con red → RPC; si responde, se guarda la instantánea y se devuelve `origen: 'remoto'`.
  3. Si el RPC falla por red/DNS → instantánea (cubre portales cautivos).
  4. Otro error → mensaje amable del normalizador.
  5. Sin instantánea y sin red → "Sin conexión y aún no hay datos guardados del dashboard…".
- `dashboard.tsx` muestra un banner con la fecha de la instantánea cuando `origen === 'cache'`.

### Mapa

- `EstadoMapa` gana `origen` y `actualizadoEn`.
- `abrirMapa()`:
  1. Sin red → último estado guardado (o estado neutro `peticiones: 0`, `bandera: false`) sin llamar al RPC.
  2. Con red → RPC; cada éxito refresca la instantánea.
  3. Fallo de red/DNS → último estado guardado, sin lanzar.
  4. Error real (RPC inexistente, permisos) → mensaje amable.
- `mapa.tsx` ya no se bloquea por el contador: renderiza `MapaPedidos` con los pines de `usePedidos` (local-first) y muestra un chip "Sin conexión" cuando el estado viene de caché. Si la instantánea trae `bandera: true`, se respeta el límite mensual.
- La bandera cacheada solo se respeta si su `mes` coincide con el mes en curso: al cambiar de mes el RPC reinicia el contador, así que una instantánea vieja no debe seguir bloqueando el mapa.

### Errores

- `esErrorDeRed` detecta `unknownhostexception`, `unable to resolve host`, `network request failed`, `failed to fetch`, `enotfound`, `etimedout`, `econnrefused`, `socket`, `timeout`, `AuthRetryableFetchError`, entre otros.
- `mensajeDeError(causa, respaldo)` mapea códigos conocidos (`PGRST301/302`, `42501`, `23505`, `PGRST202`, `42P01`, códigos de Auth) y conserva los mensajes de dominio de `RAISE EXCEPTION` (`P0001`). Cualquier otro caso devuelve el respaldo amable.

## Criterios de aceptación

- En modo avión, el Dashboard muestra la última instantánea con su fecha y nunca un código crudo.
- En modo avión, la tab Mapa abre con los pines cacheados, muestra el chip "Sin conexión" y no consume cuota.
- Al recuperar conexión, el siguiente foco del mapa vuelve a incrementar el contador y el Dashboard refresca su instantánea.
- `npx tsc --noEmit` y `npm run lint` pasan.
