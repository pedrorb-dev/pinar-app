# Cambaceo Pedidos — Gestión de Pedidos en Campo

Aplicación móvil desarrollada en **React Native (Expo SDK 58)** para la captura, seguimiento y control de pedidos levantados casa por casa (_cambaceo_). Centraliza la operación en una arquitectura **Offline-First**, reemplazando el registro informal por chats de WhatsApp y notas manuales mediante validación estricta de datos y sincronización automática en la nube.

> **Estado actual:** las cuatro pantallas (Pedidos, DetallePedido, Historial y Dashboard) más Login y gestión de usuarios (tab Usuarios + detalle + alta) funcionan conectadas a **Supabase (Postgres + Auth)** con roles reales (`vendedor`/`admin`). Los usuarios pueden darse de baja lógicamente (reversible) y el login bloquea cuentas inactivas. La **foto de domicilio** (cámara/galería con `expo-image-picker` + Supabase Storage, hasta 5 fotos por pedido) y los **comentarios de seguimiento** (alta, edición y baja por su autor) ya están implementados. El **mapa en tiempo real** con Mapbox (posición propia, pines de los pedidos con coordenadas GPS capturadas al crear/editar y contador global de 4500 aperturas mensuales) también está implementado. La **sincronización offline** está implementada: caché local en SQLite de pedidos activos, cola de pedidos/fotos/comentarios creados sin red, sincronización automática al reconectar y desalojo de fotos tras subirlas. El **Dashboard** y el **Mapa** también toleran la falta de conexión: el primero muestra la última instantánea guardada con su fecha, y el segundo sigue mostrando los pines cacheados sin consumir cuota del contador; en ambos casos se indica "Sin conexión". Los errores de red/DNS se traducen a mensajes amables en toda la app.

> **Alcance del sistema:** Enfocado exclusivamente en el levantamiento, edición y trazabilidad de pedidos (no incluye módulos de cobranza ni gestión de abonos).

---

## Características Principales

### Roles de Usuario

- **Vendedor:**
  - Inicia sesión con email y contraseña.
  - Visualiza únicamente sus propios pedidos activos e historial.
  - Registra nuevos pedidos y edita los existentes, actualiza su estado y publica comentarios de seguimiento.
  - Captura o elige hasta **5 fotos del domicilio** (cámara o galería); se previsualizan en una grilla y se suben a Storage al guardar.
  - Puede editar y borrar **solo sus propios** comentarios (con confirmación al borrar); los de otros vendedores los ve en solo lectura.
  - Captura las coordenadas GPS del domicilio con **“Usar mi ubicación actual”** y ve sus pedidos activos en la tab **Mapa** (posición propia en vivo + un pin por pedido con coordenadas).
  - Funciona **sin conexión**: crear, editar, cambiar el estado y comentar pedidos se guarda en SQLite con la insignia "Pendiente de sincronizar"; al recuperar internet se suben pedido, fotos y comentarios en orden y se limpia la marca. La tab **Mapa** sigue mostrando los pines guardados sin consumir el contador mensual y el **Dashboard** (admin) muestra la última instantánea con aviso de "Sin conexión".
- **Administrador:**
  - Acceso global a los pedidos de todos los vendedores.
  - Puede levantar pedidos a su nombre (quedan asignados a su propia fila de `vendedores`).
  - **Mini Dashboard** con métricas (total, por estado y por vendedor).
  - **Gestión de usuarios:** tab propia con listado (búsqueda por nombre/email, badge Activo/Baja), alta en pantalla aparte y detalle con baja lógica reversible/reactivación. Los usuarios dados de baja no pueden iniciar sesión.
  - Puede publicar comentarios en pedidos y editar/borrar solo los propios; no modera los de otros usuarios.
  - Ve **todos** los pedidos con coordenadas en la tab **Mapa** y también puede capturar ubicación al levantar sus propios pedidos.
  - **Pendiente:** actualización rápida agitando el dispositivo (**Acelerómetro**).

### Experiencia de Usuario (UI/UX)

- **Sistema de Diseño Indigo:** Paleta centrada en Indigo (`#4F46E5` en modo claro / `#6366F1` en modo oscuro) con cambio dinámico mediante un `ThemeContext` global.
- **Navegación Fluida:** Stack Navigator combinado con JavaScript Bottom Tabs translúcidos (`BlurView`).
- **Lista Optimizada (`FlatList`):** Renderizado eficiente con tarjetas `PedidosCard`, búsqueda en tiempo real con **debounce**, filtros _chip inline_ por fecha y botón flotante `+`.
- **Pantalla Unificada (`DetallePedido`):** Un mismo formulario gestiona tanto la creación como la edición de pedidos, protegido con un modal de confirmación al intentar salir con cambios sin guardar (`usePreventRemove`).
- **Fotos y comentarios:** `FotoDomicilio` permite agregar hasta 5 fotos (cámara o galería), verlas en una grilla, tocarlas para verlas a pantalla completa (con navegación entre fotos) y quitarlas antes de guardar (en web solo se ofrece galería). Los comentarios se publican desde el detalle del pedido; cada autor puede editarlos en línea o borrarlos con confirmación, mientras el resto los ve en solo lectura.
- **Mapa en tiempo real:** tab **Mapa** visible para vendedor y admin, construida con `@rnmapbox/maps`. Muestra la posición propia en vivo (`UserLocation`), un pin numerado por cada pedido con coordenadas y abre la app de mapas nativa al tocar un pin. Los pedidos sin coordenadas no muestran pin. El uso está limitado a **4500 aperturas mensuales** mediante un contador global en Supabase; al alcanzarlo se muestra un aviso en lugar del mapa y el contador se reinicia automáticamente al cambiar de mes. **Sin conexión** el mapa se abre con los pines cacheados y un aviso de "Sin conexión"; esa apertura no consume cuota y el contador se actualiza al volver a abrir la tab con red.
- **Manejo de errores:** los fallos de red/DNS (por ejemplo `java.net.UnknownHostException`) y los códigos de Postgres se traducen a mensajes claros; el detalle técnico solo aparece en la consola de desarrollo. El Dashboard y el Mapa usan instantáneas locales (`AsyncStorage`) para no romperse sin conexión.

---

## 📋 Reglas de Negocio y Modelo de Datos

### Campos del Pedido

| Campo            | Tipo     | Obligatorio | Validación / Regla                                                 |
| :--------------- | :------- | :---------: | :----------------------------------------------------------------- |
| `nombre`         | `string` |     Sí      | Mínimo 2 caracteres                                                |
| `apellidos`      | `string` |     Sí      | Mínimo 2 caracteres                                                |
| `telefono`       | `string` |     Sí      | Exactamente 10 dígitos numéricos                                   |
| `calle`          | `string` |     Sí      | Texto no vacío                                                     |
| `colonia`        | `string` |     Sí      | Texto no vacío                                                     |
| `numero_casa`    | `string` |     Sí      | Número exterior / interior                                         |
| `observaciones`  | `string` |     Sí      | Horario en que se encuentra el cliente (ej. _"4:00 PM a 7:30 PM"_) |
| `tipo_pago`      | `enum`   |     Sí      | `credito` \| `contado`                                             |
| `articulo`       | `string` |     Sí      | Descripción del artículo solicitado                                |
| `fecha_entrega`  | `date`   |     Sí      | Formato `YYYY-MM-DD`                                               |
| `estado`         | `enum`   |     Sí      | Por defecto `pendiente` al crear                                   |
| `lat`            | `number` |   **No**    | Latitud del domicilio capturada con GPS (nullable en pedidos previos) |
| `lng`            | `number` |   **No**    | Longitud del domicilio capturada con GPS (nullable en pedidos previos) |
| `fotos`          | `array`  |   **No**    | Hasta 5 fotos de la fachada del domicilio (`pedido_fotos`)         |
| `comentarios`    | `array`  |   **No**    | `0` o muchos comentarios asociados al pedido                       |

### Ciclo de Vida y Retención

1. **Estados:** `pendiente` (inicial), `atrasado`, `completo` y `cancelado`.
2. **Atraso Automático:** Si un pedido permanece en estado `pendiente` y supera su `fecha_entrega`, pasa automáticamente a `atrasado`.
3. **Historial y Purga (21 días):** Al marcar un pedido como `completo` o `cancelado` durante la edición, se traslada automáticamente al **Historial de Pedidos**, donde permanece visible durante **21 días** antes de ser eliminado definitivamente de Supabase.
4. **Almacenamiento Local y Sincronización (SQLite + NetInfo):**
   - **Caché local:** los pedidos activos se guardan en `expo-sqlite` al leerlos online, para poder navegarlos sin conexión. El historial no se cachea.
   - **Sin red:** crear, editar, cambiar estado y comentar persiste en SQLite; el pedido queda `pendiente` (nuevo) o `modificado` (ya sincronizado) y las fotos se guardan como URIs locales. Los comentarios nuevos esperan en una cola.
   - **Con red:** al iniciar sesión, reanudar la app o recuperar la conexión, el sincronizador sube en orden pedido → fotos → comentarios, reemplaza el id local por el id del servidor, limpia las marcas y **desaloja (elimina) los archivos locales** de las fotos ya subidas. Si algo falla, queda pendiente para el siguiente intento.

---

## Stack Tecnológico

- **Core:** React Native + Expo SDK 58 + TypeScript
- **Navegación y UI:** Expo Router, React Native, `expo-symbols`
- **Backend & Cloud (conectado):** Supabase (`@supabase/supabase-js`) con PostgreSQL, Auth, RLS, RPC, `pg_cron` y Storage (bucket público `fachadas-pedidos`); cliente con `@react-native-async-storage/async-storage` y `react-native-url-polyfill`
- **Fotos:** `expo-image-picker` (cámara y galería) con plugin de permisos en `app.json`
- **Mapas:** `@rnmapbox/maps` (SDK nativo de Mapbox) + `expo-location` (permiso y captura GPS), con token público en `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN`; requiere development build (no funciona en Expo Go)
- **Offline:** `expo-sqlite` (caché y cola local), `@react-native-community/netinfo` (conectividad) y `expo-crypto` (UUID local de pedidos/comentarios); fotos locales con `expo-file-system`
- **Pendiente:** TanStack Query / React Hook Form + Zod, `expo-sensors` (acelerómetro), `expo-haptics`

---

## Arquitectura del Proyecto

### Estructura actual (Supabase conectado)

La app implementa las pantallas del producto conectadas a Supabase (Postgres + Auth) con foto de domicilio, comentarios, mapa y una capa offline-first sobre SQLite. La migración a Clean Architecture sigue pendiente.

```text
src/
├── app/                    # Rutas Expo Router (file-based)
│   ├── _layout.tsx         # Stack raíz + AuthProvider + sincronización + guards de sesión
│   ├── login.tsx           # Login email/contraseña
│   ├── admin/usuario/      # Alta y detalle/baja de usuarios (admin)
│   ├── (tabs)/             # Tabs JS: index (Pedidos), mapa, historial, dashboard, usuarios
│   └── pedido/             # nuevo.tsx (alta) y [id].tsx (detalle/edición)
├── components/             # UI reutilizable (tarjetas, formularios, foto, comentarios, mapa, modales)
├── constants/theme.ts      # Tokens Indigo (light/dark) y colores de estado
├── data/                   # Repositorios (pedidos local-first, vendedores, storage, mapa) + sincronizacion.ts
├── hooks/                  # usePedidos, usePedido, useEstadisticas, useAuth, useSincronizacion, useTheme…
├── lib/db.ts               # SQLite local (tablas de caché y cola de comentarios)
├── lib/red.ts              # NetInfo: hayConexion() y useRed()
├── lib/supabase.ts         # Cliente Supabase (AsyncStorage + URL polyfill)
├── lib/mapbox.ts           # Token público de Mapbox (setAccessToken)
├── mocks/pedidos.ts        # Fixtures seed/referencia (sin uso en runtime)
├── types/pedido.ts         # Modelo de dominio (Pedido, ComentarioPedido, PerfilUsuario)
├── utils/                  # Fechas, validación, normalización y mapeo de inputs
└── global.css              # Variables de tipografía web
```

### Arquitectura objetivo (Clean Architecture)

La estructura por capas se introducirá cuando se migre la app; hoy no existen estas carpetas (la persistencia y la sincronización ya viven en la estructura plana actual):

```text
src/
├── core/
│   ├── theme/              # Tokens Indigo (light/dark) y ThemeContext
│   ├── validation/         # Esquemas Zod (teléfono 10 dígitos, campos requeridos)
│   └── utils/              # Hooks utilitarios (useDebounce, formateo de fechas)
├── domain/
│   ├── entities/           # Modelos puros: Pedido, ComentarioPedido, UserRole
│   ├── repositories/       # Contratos/Interfaces (IPedidoRepository, IStorageRepository)
│   └── use-cases/          # CreatePedido, UpdatePedido, SyncOfflinePedidos, GetDashboardStats
├── infrastructure/
│   ├── local-sqlite/       # Inicialización de tablas SQLite, DAO y desalojo post-sync
│   ├── remote-supabase/    # Cliente Supabase, consultas filtradas y subida a Storage
│   └── network/            # Monitor de conectividad para disparo de sincronización
└── presentation/
    ├── navigation/         # RootStack + MainTabNavigator (tabs dinámicos por rol)
    ├── hooks/              # useShakeRefresh (acelerómetro), usePedidosQuery
    ├── components/         # PedidosCard, DateFilterChips, DebouncedSearchBar, UnsavedChangesModal
    └── screens/            # PedidosListScreen, DetallePedidoScreen, HistorialScreen, DashboardScreen
```

---

## Configuración de Supabase

El backend está conectado a Supabase (Postgres + Auth). El esquema real aplicado está en `specs/02-supabase-backend.md` e incluye:

- Tablas: `public.vendedores`, `public.pedidos`, `public.pedido_fotos`, `public.pedido_comentarios`, `public.mapa_uso`.
- RLS por rol (`vendedor` ve lo propio, `admin` ve todo) y trigger `handle_new_user` para alta en `vendedores`.
- RLS de `pedido_fotos`: el dueño del pedido o un admin leen, insertan y borran fotos.
- RLS de `pedido_comentarios`: el dueño del pedido o un admin crean (`autor_id = auth.uid()`); solo el autor edita y borra lo propio.
- Bucket público `fachadas-pedidos` en Supabase Storage (lectura pública; escritura autenticada).
- Búsqueda insensible a acentos con `unaccent` + columna generada `_busqueda` + índice `pg_trgm`.
- RPC `obtener_estadisticas` para el Dashboard.
- Columnas `lat`/`lng` (`double precision`, nullable) en `public.pedidos` para el mapa.
- Tabla `public.mapa_uso` (fila única) y RPC `incrementar_mapa_contador` (`security definer`) para el contador global de aperturas del mapa: incrementa de forma atómica, activa `bandera` a las 4500 y reinicia el conteo al cambiar de mes.
- Jobs `pg_cron`: `marcar-pedidos-atrasados` y `purgar-historial-21-dias`.

### Variables de entorno

Crea un archivo `.env` en la raíz (gitignored):

```env
EXPO_PUBLIC_SUPABASE_URL=https://<tu-proyecto>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<tu-anon-key>
EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=pk.<token-publico-de-mapbox>
```

> Usa solo la anon/publishable key en `EXPO_PUBLIC_*`. Nunca expongas `sb_secret_*` en el cliente.

### Storage

- Bucket público `fachadas-pedidos` con lectura pública y escritura autenticada (policies RLS sobre `storage.objects`).
- Las fotos se suben al guardar el pedido cuando hay red (en la ruta `fachadas/<uid>/<timestamp>-<nombre>`) y las URLs públicas se persisten en `pedidos.pedido_fotos` (hasta 5, ordenadas). Si el pedido se guardó sin conexión, la foto queda como archivo local y la sube el sincronizador al recuperar internet.
- Al quitar una foto solo se elimina su fila en `pedido_fotos`; el archivo en Storage no se borra (limpieza de huérfanos pendiente).

### Sincronización offline

- **SQLite local** (`src/lib/db.ts`, base `pinar.db`): tabla `pedidos` con caché de activos y cola (`sync_estado` = `pendiente`, `modificado` o `sincronizado`) y tabla `comentarios_pendientes` para comentarios creados sin red.
- **Lectura local-first** (`src/data/pedidos-repository.ts`): sin conexión (`NetInfo`) se lee de SQLite; con conexión se consulta Supabase y se refresca la caché de activos sin pisar los cambios locales pendientes. El historial no se cachea.
- **Escritura local-first**: sin red, crear/editar/cambiar estado persiste en SQLite (`pendiente` o `modificado`) y los comentarios se encolan; las fotos quedan como archivos locales. Con red se escribe en Supabase y se cachea el resultado.
- **Sincronizador** (`src/data/sincronizacion.ts`): sube en orden pedido → fotos → comentarios, reemplaza el id local (`Crypto.randomUUID`) por el id del servidor, reasocia la cola de comentarios, limpia las marcas y desaloja las fotos locales. Los pendientes se asocian al `vendedor_id` del usuario y se reintentan en el siguiente disparo si algo falla.
- **Disparadores** (`src/hooks/use-sincronizacion.ts`): inicio de sesión/montaje, `AppState` → `active` y reconexión de `NetInfo`.
- En **web** la capa local y la sincronización no aplican: la app sigue funcionando online sin crash.
- **Fuera de alcance:** caché del historial, edición/baja de comentarios sincronizados sin conexión, conflictos avanzados ("última escritura gana") y sincronización en web.

### Mapbox

- Token **público** de Mapbox en `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN` (`.env`, gitignored). Se inicializa una sola vez con `Mapbox.setAccessToken` desde `src/lib/mapbox.ts`.
- `@rnmapbox/maps` es un módulo nativo: **no funciona en Expo Go**. Requiere un development build (`npx expo run:android` / `npx expo run:ios` o `npx eas build --profile development`).
- En web la tab **Mapa** muestra un aviso, ya que el SDK nativo no está disponible (`mapbox-gl` no instalado).
- En **Expo Go** la app arranca sin crash: la tab **Mapa** muestra un aviso de que requiere development build, y el resto de la app funciona con normalidad.
- Cada apertura de la tab **Mapa** incrementa el contador `mapa_uso`; a las 4500 aperturas se activa la bandera y se muestra el aviso de límite. El reinicio es automático al cambiar de mes.

---

## Instalación y Ejecución (Android)

### 1. Clonar e instalar dependencias

```bash
git clone <url-del-repositorio>
cd cambaceo-pedidos
npm install
```

### 2. Prebuild y Compilación Local por USB

Conecta un dispositivo Android físico con depuración USB activada y ejecuta:

```bash
npx expo prebuild --platform android
npx expo run:android
```

### 4. Development build con EAS (necesario para probar Mapbox)

`eas.json` define los perfiles `development`, `preview` y `production`. El perfil `development` usa `expo-dev-client` y genera un APK interno que carga el JS desde Metro:

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile development
```

Instala el APK resultante en el dispositivo y levanta el servidor con `npx expo start --dev-client`. Los cambios de JS se recargan en caliente; si agregas otro módulo nativo o cambias `app.json`/plugins, hay que repetir el build. `@rnmapbox/maps` **no funciona en Expo Go**.

```bash
# APK independiente para distribución interna
npx eas-cli@latest build --platform android --profile preview
```

---

## Pendientes (Roadmap)

- **Offline-first:** implementado para Android/iOS. `src/lib/db.ts` mantiene la caché de pedidos activos y la cola de comentarios; `src/data/local-pedidos.ts` hace el CRUD local y `src/data/sincronizacion.ts` sube pedidos, fotos y comentarios pendientes al iniciar sesión, reanudar la app o recuperar conexión (`NetInfo`). La app muestra la insignia "Pendiente de sincronizar". Fuera de alcance por ahora: caché del historial, editar/borrar comentarios sincronizados sin conexión, resolución de conflictos avanzada y sincronización en web (la capa local es no-op ahí).
- **Mapas avanzados:** seguimiento en vivo de la posición de cada vendedor, geocodificación de direcciones y rutas paso a paso dentro de la app (Mapbox Directions API). La captura GPS, el mapa con pines y el contador de aperturas ya están implementados.
