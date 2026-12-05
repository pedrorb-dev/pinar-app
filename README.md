# Cambaceo Pedidos — Gestión de Pedidos en Campo

Aplicación móvil desarrollada en **React Native (Expo SDK 58)** para la captura, seguimiento y control de pedidos levantados casa por casa (_cambaceo_). Centraliza la operación en una arquitectura **Offline-First**, reemplazando el registro informal por chats de WhatsApp y notas manuales mediante validación estricta de datos y sincronización automática en la nube.

> **Estado actual:** las cuatro pantallas (Pedidos, DetallePedido, Historial y Dashboard) más Login y gestión de usuarios (tab Usuarios + detalle + alta) funcionan conectadas a **Supabase (Postgres + Auth)** con roles reales (`vendedor`/`admin`). Los usuarios pueden darse de baja lógicamente (reversible) y el login bloquea cuentas inactivas. La **foto de domicilio** (cámara/galería con `expo-image-picker` + Supabase Storage, hasta 5 fotos por pedido) y los **comentarios de seguimiento** (alta, edición y baja por su autor) ya están implementados. El **mapa en tiempo real** con Mapbox (posición propia, pines de los pedidos con coordenadas GPS capturadas al crear/editar y contador global de 4500 aperturas mensuales) también está implementado. La sincronización **offline** (SQLite/NetInfo/desalojo) sigue pendiente (ver _Arquitectura objetivo_ y pendientes).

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
  - **Pendiente:** soporte completo sin conexión a internet (offline-first).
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
- **Mapa en tiempo real:** tab **Mapa** visible para vendedor y admin, construida con `@rnmapbox/maps`. Muestra la posición propia en vivo (`UserLocation`), un pin numerado por cada pedido con coordenadas y abre la app de mapas nativa al tocar un pin. Los pedidos sin coordenadas no muestran pin. El uso está limitado a **4500 aperturas mensuales** mediante un contador global en Supabase; al alcanzarlo se muestra un aviso en lugar del mapa y el contador se reinicia automáticamente al cambiar de mes.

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
4. **Almacenamiento Local Efímero (SQLite):**
   - **Sin red:** Los pedidos y comentarios se persisten localmente en `expo-sqlite` junto con la ruta local de la fotografía.
   - **Con red:** Al detectar conexión (`NetInfo`), se sube la imagen a Supabase Storage, se inserta el registro en PostgreSQL y, tras confirmar `200 OK`, **se desaloja (elimina) el registro del almacenamiento local**.

---

## Stack Tecnológico

- **Core:** React Native + Expo SDK 58 + TypeScript
- **Navegación y UI:** Expo Router, React Native, `expo-symbols`
- **Backend & Cloud (conectado):** Supabase (`@supabase/supabase-js`) con PostgreSQL, Auth, RLS, RPC, `pg_cron` y Storage (bucket público `fachadas-pedidos`); cliente con `@react-native-async-storage/async-storage` y `react-native-url-polyfill`
- **Fotos:** `expo-image-picker` (cámara y galería) con plugin de permisos en `app.json`
- **Mapas:** `@rnmapbox/maps` (SDK nativo de Mapbox) + `expo-location` (permiso y captura GPS), con token público en `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN`; requiere development build (no funciona en Expo Go)
- **Pendiente:** `expo-sqlite` + `expo-file-system` + `@react-native-community/netinfo` (offline-first), TanStack Query / React Hook Form + Zod, `expo-sensors` (acelerómetro), `expo-haptics`

---

## Arquitectura del Proyecto

### Estructura actual (Supabase conectado)

La app implementa las pantallas del producto conectadas a Supabase (Postgres + Auth) con foto de domicilio y comentarios. Solo la sincronización offline sigue pendiente.

```text
src/
├── app/                    # Rutas Expo Router (file-based)
│   ├── _layout.tsx         # Stack raíz + AuthProvider + guards de sesión
│   ├── login.tsx           # Login email/contraseña
│   ├── admin/usuario/      # Alta y detalle/baja de usuarios (admin)
│   ├── (tabs)/             # Tabs JS: index (Pedidos), mapa, historial, dashboard, usuarios
│   └── pedido/             # nuevo.tsx (alta) y [id].tsx (detalle/edición)
├── components/             # UI reutilizable (tarjetas, formularios, foto, comentarios, mapa, modales)
├── constants/theme.ts      # Tokens Indigo (light/dark) y colores de estado
├── data/                   # Repositorios Supabase (pedidos, vendedores, storage, mapa)
├── hooks/                  # usePedidos, usePedido, useEstadisticas, useAuth, useTheme…
├── lib/supabase.ts         # Cliente Supabase (AsyncStorage + URL polyfill)
├── lib/mapbox.ts           # Token público de Mapbox (setAccessToken)
├── mocks/pedidos.ts        # Fixtures seed/referencia (sin uso en runtime)
├── types/pedido.ts         # Modelo de dominio (Pedido, ComentarioPedido, PerfilUsuario)
├── utils/                  # Fechas, validación y mapeo de inputs
└── global.css              # Variables de tipografía web
```

### Arquitectura objetivo (Clean Architecture)

La estructura por capas se introducirá cuando se implementen persistencia, sincronización y auth; hoy no existen estas carpetas:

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
- Las fotos se suben al guardar el pedido (no al capturarlas) en la ruta `fachadas/<uid>/<timestamp>-<nombre>` y las URLs públicas se persisten en `pedidos.pedido_fotos` (hasta 5, ordenadas).
- Al quitar una foto solo se elimina su fila en `pedido_fotos`; el archivo en Storage no se borra (limpieza de huérfanos pendiente).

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

- **Offline-first:** persistencia local con `expo-sqlite`, detección de red con `NetInfo` y desalojo tras sincronizar; hoy crear/editar pedidos, subir fotos y comentar requiere conexión.
- **Mapas avanzados:** seguimiento en vivo de la posición de cada vendedor, geocodificación de direcciones y rutas paso a paso dentro de la app (Mapbox Directions API). La captura GPS, el mapa con pines y el contador de aperturas ya están implementados.
