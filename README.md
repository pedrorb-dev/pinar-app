# Cambaceo Pedidos — Gestión de Pedidos en Campo

Aplicación móvil desarrollada en **React Native (Expo SDK 58)** para la captura, seguimiento y control de pedidos levantados casa por casa (_cambaceo_). Centraliza la operación en una arquitectura **Offline-First**, reemplazando el registro informal por chats de WhatsApp y notas manuales mediante validación estricta de datos y sincronización automática en la nube.

> **Estado actual:** las cuatro pantallas (Pedidos, DetallePedido, Historial y Dashboard) más Login y gestión de usuarios (tab Usuarios + detalle + alta) funcionan conectadas a **Supabase (Postgres + Auth)** con roles reales (`vendedor`/`admin`). Los usuarios pueden darse de baja lógicamente (reversible) y el login bloquea cuentas inactivas. La **foto de domicilio** (cámara/galería con `expo-image-picker` + Supabase Storage, hasta 5 fotos por pedido) y los **comentarios de seguimiento** (alta, edición y baja por su autor) ya están implementados. La sincronización **offline** (SQLite/NetInfo/desalojo) sigue pendiente (ver _Arquitectura objetivo_ y pendientes).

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
  - **Pendiente:** soporte completo sin conexión a internet (offline-first).
- **Administrador:**
  - Acceso global a los pedidos de todos los vendedores.
  - Puede levantar pedidos a su nombre (quedan asignados a su propia fila de `vendedores`).
  - **Mini Dashboard** con métricas (total, por estado y por vendedor).
  - **Gestión de usuarios:** tab propia con listado (búsqueda por nombre/email, badge Activo/Baja), alta en pantalla aparte y detalle con baja lógica reversible/reactivación. Los usuarios dados de baja no pueden iniciar sesión.
  - Puede publicar comentarios en pedidos y editar/borrar solo los propios; no modera los de otros usuarios.
  - **Pendiente:** actualización rápida agitando el dispositivo (**Acelerómetro**).

### Experiencia de Usuario (UI/UX)

- **Sistema de Diseño Indigo:** Paleta centrada en Indigo (`#4F46E5` en modo claro / `#6366F1` en modo oscuro) con cambio dinámico mediante un `ThemeContext` global.
- **Navegación Fluida:** Stack Navigator combinado con JavaScript Bottom Tabs translúcidos (`BlurView`).
- **Lista Optimizada (`FlatList`):** Renderizado eficiente con tarjetas `PedidosCard`, búsqueda en tiempo real con **debounce**, filtros _chip inline_ por fecha y botón flotante `+`.
- **Pantalla Unificada (`DetallePedido`):** Un mismo formulario gestiona tanto la creación como la edición de pedidos, protegido con un modal de confirmación al intentar salir con cambios sin guardar (`usePreventRemove`).
- **Fotos y comentarios:** `FotoDomicilio` permite agregar hasta 5 fotos (cámara o galería), verlas en una grilla, tocarlas para verlas a pantalla completa (con navegación entre fotos) y quitarlas antes de guardar (en web solo se ofrece galería). Los comentarios se publican desde el detalle del pedido; cada autor puede editarlos en línea o borrarlos con confirmación, mientras el resto los ve en solo lectura.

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
│   ├── (tabs)/             # Tabs JS: index (Pedidos), historial, dashboard
│   └── pedido/             # nuevo.tsx (alta) y [id].tsx (detalle/edición)
├── components/             # UI reutilizable (tarjetas, formularios, foto, comentarios, modales)
├── constants/theme.ts      # Tokens Indigo (light/dark) y colores de estado
├── data/                   # Repositorios Supabase (pedidos, vendedores, storage)
├── hooks/                  # usePedidos, usePedido, useEstadisticas, useAuth, useTheme…
├── lib/supabase.ts         # Cliente Supabase (AsyncStorage + URL polyfill)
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

- Tablas: `public.vendedores`, `public.pedidos`, `public.pedido_fotos`, `public.pedido_comentarios`.
- RLS por rol (`vendedor` ve lo propio, `admin` ve todo) y trigger `handle_new_user` para alta en `vendedores`.
- RLS de `pedido_fotos`: el dueño del pedido o un admin leen, insertan y borran fotos.
- RLS de `pedido_comentarios`: el dueño del pedido o un admin crean (`autor_id = auth.uid()`); solo el autor edita y borra lo propio.
- Bucket público `fachadas-pedidos` en Supabase Storage (lectura pública; escritura autenticada).
- Búsqueda insensible a acentos con `unaccent` + columna generada `_busqueda` + índice `pg_trgm`.
- RPC `obtener_estadisticas` para el Dashboard.
- Jobs `pg_cron`: `marcar-pedidos-atrasados` y `purgar-historial-21-dias`.

### Variables de entorno

Crea un archivo `.env` en la raíz (gitignored):

```env
EXPO_PUBLIC_SUPABASE_URL=https://<tu-proyecto>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<tu-anon-key>
```

> Usa solo la anon/publishable key en `EXPO_PUBLIC_*`. Nunca expongas `sb_secret_*` en el cliente.

### Storage

- Bucket público `fachadas-pedidos` con lectura pública y escritura autenticada (policies RLS sobre `storage.objects`).
- Las fotos se suben al guardar el pedido (no al capturarlas) en la ruta `fachadas/<uid>/<timestamp>-<nombre>` y las URLs públicas se persisten en `pedidos.pedido_fotos` (hasta 5, ordenadas).
- Al quitar una foto solo se elimina su fila en `pedido_fotos`; el archivo en Storage no se borra (limpieza de huérfanos pendiente).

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

### 4. Generar APK instalable con EAS CLI

```bash
# Build de desarrollo
npx eas build --platform android --profile development

# APK independiente para distribución interna
npx eas build --platform android --profile preview
```

---

## Pendientes (Roadmap)

- **Offline-first:** persistencia local con `expo-sqlite`, detección de red con `NetInfo` y desalojo tras sincronizar; hoy crear/editar pedidos, subir fotos y comentar requiere conexión.
- **Geolocalización y Mapas:** Captura de coordenadas (`latitud`, `longitud`) al levantar el pedido y visualización del domicilio en mapa para el perfil `admin` (pendiente de definir integración entre Google Maps SDK o navegación externa).
