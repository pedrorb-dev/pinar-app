# Cambaceo Pedidos — Gestión de Pedidos en Campo

Aplicación móvil desarrollada en **React Native (Expo SDK 58)** para la captura, seguimiento y control de pedidos levantados casa por casa (_cambaceo_). Centraliza la operación en una arquitectura **Offline-First**, reemplazando el registro informal por chats de WhatsApp y notas manuales mediante validación estricta de datos y sincronización automática en la nube.

> **Estado actual:** las cuatro pantallas (Pedidos, DetallePedido, Historial y Dashboard) ya funcionan sobre datos mock en memoria con roles simulados (la app inicia como **Admin**; el switch del header permite pasar a **Vendedor**). Persistencia, sincronización y backend siguen siendo el objetivo (ver _Arquitectura objetivo_).

> **Alcance del sistema:** Enfocado exclusivamente en el levantamiento, edición y trazabilidad de pedidos (no incluye módulos de cobranza ni gestión de abonos).

---

## Características Principales

### Roles de Usuario

- **Vendedor:**
  - Visualiza únicamente sus propios pedidos activos e historial.
  - Registra nuevos pedidos con soporte completo **sin conexión a internet**.
  - Edita pedidos existentes, actualiza su estado y agrega comentarios adicionales.
- **Administrador:**
  - Acceso global a los pedidos de todos los vendedores.
  - **Mini Dashboard** con métricas en tiempo real (pedidos levantados vs. pedidos entregados/completados) y actualización rápida agitando el dispositivo (**Acelerómetro**).

### Experiencia de Usuario (UI/UX)

- **Sistema de Diseño Indigo:** Paleta centrada en Indigo (`#4F46E5` en modo claro / `#6366F1` en modo oscuro) con cambio dinámico mediante un `ThemeContext` global.
- **Navegación Fluida:** Stack Navigator combinado con JavaScript Bottom Tabs translúcidos (`BlurView`).
- **Lista Optimizada (`FlatList`):** Renderizado eficiente con tarjetas `PedidosCard`, búsqueda en tiempo real con **debounce**, filtros _chip inline_ por fecha y botón flotante `+`.
- **Pantalla Unificada (`DetallePedido`):** Un mismo formulario gestiona tanto la creación como la edición de pedidos, protegido con un modal de confirmación al intentar salir con cambios sin guardar (`usePreventRemove`).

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
| `foto_domicilio` | `string` |   **No**    | Único campo opcional (fachada del domicilio)                       |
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

> Dependencias objetivo; hoy la app usa únicamente Expo SDK 58, expo-router, expo-symbols y React Native.

- **Core:** React Native + Expo SDK 58 + TypeScript (enfocado en Android)
- **Persistencia Local:** `expo-sqlite` + `expo-file-system` + `@react-native-community/netinfo`
- **Backend & Cloud:** Supabase (PostgreSQL, Auth, Storage, `pg_cron`)
- **Estado y Formularios:** TanStack Query, React Hook Form + Zod
- **Navegación y UI:** `@react-navigation/native-stack`, `@react-navigation/bottom-tabs`, `expo-blur`
- **Hardware y Sensores:** `expo-sensors` (Accelerometer), `expo-image-picker`, `expo-haptics`

---

## Arquitectura del Proyecto

### Estructura actual (datos mock)

La app implementa las cuatro pantallas del producto sobre un repositorio mock en memoria (sin backend, auth ni persistencia todavía).

```text
src/
├── app/                    # Rutas Expo Router (file-based)
│   ├── _layout.tsx         # Stack raíz + RolProvider + tema
│   ├── (tabs)/             # Tabs JS: index (Pedidos), historial, dashboard
│   └── pedido/             # nuevo.tsx (alta) y [id].tsx (detalle/edición)
├── components/             # UI reutilizable (tarjetas, formularios, estados, modales)
├── constants/theme.ts      # Tokens Indigo (light/dark) y colores de estado
├── data/                   # Repositorio mock asíncrono (pedidos + estadísticas)
├── hooks/                  # usePedidos, usePedido, useEstadisticas, useRol, useTheme…
├── mocks/pedidos.ts        # Dataset de 14 pedidos y 3 vendedores
├── types/pedido.ts         # Modelo de dominio (Pedido, ComentarioPedido, roles)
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

### 1. Tablas y Automatización (`pg_cron`)

Ejecuta el siguiente script en el **SQL Editor** de tu proyecto en Supabase:

```sql
CREATE TABLE public.pedidos (
  id UUID PRIMARY KEY,
  vendedor_id UUID NOT NULL REFERENCES auth.users(id),
  nombre TEXT NOT NULL,
  apellidos TEXT NOT NULL,
  telefono VARCHAR(10) NOT NULL,
  calle TEXT NOT NULL,
  colonia TEXT NOT NULL,
  numero_casa TEXT NOT NULL,
  observaciones TEXT NOT NULL,
  tipo_pago TEXT NOT NULL CHECK (tipo_pago IN ('credito', 'contado')),
  articulo TEXT NOT NULL,
  fecha_entrega DATE NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'atrasado', 'completo', 'cancelado')),
  foto_domicilio_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.pedido_comentarios (
  id UUID PRIMARY KEY,
  pedido_id UUID NOT NULL REFERENCES public.pedidos(id) ON DELETE CASCADE,
  autor_id UUID NOT NULL REFERENCES auth.users(id),
  texto TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Job diario (00:05): marcar pedidos vencidos como 'atrasado'
SELECT cron.schedule(
  'marcar-pedidos-atrasados',
  '5 0 * * *',
  $$
    UPDATE public.pedidos
    SET estado = 'atrasado', updated_at = NOW()
    WHERE estado = 'pendiente' AND fecha_entrega < CURRENT_DATE;
  $$
);

-- Job diario (02:30): purgar historial mayor a 21 días
SELECT cron.schedule(
  'purgar-historial-21-dias',
  '30 2 * * *',
  $$
    DELETE FROM public.pedidos
    WHERE estado IN ('completo', 'cancelado')
      AND updated_at < NOW() - INTERVAL '21 days';
  $$
);
```

### 2. Storage

- Crea un bucket en **Supabase Storage** llamado `fachadas-pedidos` para almacenar las fotografías opcionales de los domicilios.

---

## Instalación y Ejecución (Android)

### 1. Clonar e instalar dependencias

```bash
git clone <url-del-repositorio>
cd cambaceo-pedidos
npm install
```

### 2. Variables de entorno

Crea un archivo `.env` en la raíz del proyecto:

```env
EXPO_PUBLIC_SUPABASE_URL=[https://tu-proyecto.supabase.co](https://tu-proyecto.supabase.co)
EXPO_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key
```

### 3. Prebuild y Compilación Local por USB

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

- **Geolocalización y Mapas:** Captura de coordenadas (`latitud`, `longitud`) al levantar el pedido y visualización del domicilio en mapa para el perfil `admin` (pendiente de definir integración entre Google Maps SDK o navegación externa).
