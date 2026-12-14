# AGENTS.md

This is **pinar-app**, an Expo/React Native mobile app (Android, iOS, web) built with TypeScript.

- **Expo SDK**: 58 (`expo ~58.1.0`)
- **React Native**: `0.88.1`
- **React**: `19.3.0`
- **Routing**: Expo Router (`expo-router ~58`)
- **Package manager**: npm (`package-lock.json` present) — use `npx`, not `bunx`

Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Product direction

- `README.md` describes the target product: **"Cambaceo Pedidos"**, an offline-first field order-capture app (roles, Supabase sync, SQLite, dashboard, etc.).
- The current app implements the four product screens backed by **Supabase (Postgres + Auth)** per `specs/01-screens-estructura-mock.md` and `specs/02-supabase-backend.md`: Pedidos, DetallePedido, Historial, Dashboard, Login and Admin/Usuarios. `specs/03-gestion-usuarios-baja.md` adds the admin Usuarios tab with detalle y baja lógica (reactivable). `specs/04-foto-domicilio-y-comentarios.md` adds domicile photo capture/upload (Storage, up to 5 photos per order in `pedido_fotos`) and comment CRUD in the order detail. `specs/05-mapas-tiempo-real.md` adds a real-time Mapbox map with the user's own location and order pins (vendor: own; admin: all), GPS capture on create/edit (`pedidos.lat/lng`) and a global monthly usage counter capped at 4500 openings. `specs/06-sincronizacion-offline-sqlite.md` adds the offline-first layer: SQLite cache of active orders, pending queue (orders, photos, comments), NetInfo-driven sync and the "Pendiente de sincronizar" badge. `specs/07-offline-dashboard-mapa.md` adds offline snapshots for the Dashboard and map counter, cached pins without consuming quota and user-friendly error normalization.
- Treat `README.md` as product/domain requirements. Do not assume README-described features, dependencies, or Clean Architecture folders exist unless you verify them in code (offline SQLite/NetInfo sync is implemented; Clean Architecture layers are still pending).
- When implementing README features, update this file and keep docs/code aligned.

## Backend, auth & data

- **Supabase** (project configured via env): `src/lib/supabase.ts` creates the client with `@react-native-async-storage/async-storage` session storage and `react-native-url-polyfill`. Requires `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env` (gitignored); never put `sb_secret_*` in `EXPO_PUBLIC_*`.
- **Auth real**: `src/hooks/use-auth.tsx` provides `AuthProvider/useAuth` (`sesion`, `perfil`, `rol`, `usuarioActual`, `cargando`, `iniciarSesion`, `cerrarSesion`). `src/app/login.tsx` handles email/password login. `src/app/_layout.tsx` guards routes by session; unauthenticated users see `/login`. `PerfilUsuario` includes `activo`; login and session reload block inactive users (`activo = false`) with `signOut()` and the message "Tu cuenta fue dada de baja. Contacta al administrador."
- **Roles reales**: `vendedor` / `admin` come from `public.vendedores`. `usuarioActual` is the vendedor id for vendors and `null` for admin (keeps existing list filtering). The admin **can also create pedidos**: they are saved under the admin's own `vendedores` row (`vendedor_id = auth.uid()`), so the FAB/new-pedido flow is available to both roles. The Dashboard and Usuarios tabs are hidden for vendors (`href: null`).
- **Repositorios Supabase**: `src/data/pedidos-repository.ts` is the async data boundary (`listarPedidos`, `obtenerPedido`, `crearPedido`, `actualizarPedido`, `cambiarEstado`, `obtenerEstadisticas`, `crearComentario`, `editarComentario`, `borrarComentario`) against Postgres/RPC, keeping the same signatures and snake_case↔camelCase mapping. Photos live in `public.pedido_fotos` (`pedido_id`, `url`, `orden`; max 5 enforced in the UI); `crearPedido`/`actualizarPedido` replace the order's photo rows in order. `src/data/storage-repository.ts` (`esUriLocal`, `subirFotoDomicilio`, `subirFotosDomicilio`) uploads each photo to the public `fachadas-pedidos` bucket under `fachadas/<uid>/<timestamp>-<nombre>` and returns the public URL. `src/data/vendedores-repository.ts` handles users (`listarVendedores`, `obtenerVendedor`, `crearVendedor`, `darDeBajaVendedor`, `reactivarVendedor`); `VendedorListado` includes `email`, `activo`, `creadoEn`, `bajaEn`. Alta uses `supabase.auth.signUp` with `options.data={nombre,rol}` (trigger `handle_new_user` inserts `id,nombre,rol,email` into `public.vendedores`; email confirmation should stay enabled to avoid replacing the admin session). Baja/reactivación use RPCs `dar_de_baja_vendedor` / `reactivar_vendedor` (`security definer`, admin-only; self-deactivation blocked).
- **Fotos de domicilio (UI)**: `src/components/foto-domicilio.tsx` uses `expo-image-picker` to capture (`launchCameraAsync`) or pick from the gallery (`launchImageLibraryAsync`) up to 5 photos per order, shows them in a grid with per-photo remove, and opens a full-screen viewer with prev/next navigation; camera permission denial shows an inline message and on web only the gallery is offered. Photos are uploaded when saving online (or by the sync layer when the order was created/edited offline), so discarding the form leaves no orphan file. `app.json` configures the plugin with Spanish `photosPermission` / `cameraPermission` texts.
- **Comentarios**: `public.pedido_comentarios` has RLS for INSERT/UPDATE/DELETE: the order owner or an admin inserts with `autor_id = auth.uid()`, and only the author edits/deletes. `ComentarioPedido` includes `autorId` for client-side authorship checks. In `src/app/pedido/[id].tsx` the owner/admin can publish comments; `src/components/comentario-item.tsx` shows Editar/Borrar only when `esPropio`, with inline editing and a delete confirmation modal.
- **Modelo `vendedores` (gestión de usuarios)**: `public.vendedores` includes `email`, `activo` (default `true`) and `baja_en`. `vendedores_select` RLS is limited to `id = auth.uid() or es_admin()` (so vendor emails are not exposed to other vendors).
- **Admin users (UI)**: tab `Usuarios` (`src/app/(tabs)/usuarios.tsx`, admin-only) lists users with search (nombre/email, client-side, normalized) and Activo/Baja badge. Alta en `src/app/admin/usuario/nuevo.tsx`. Detalle en `src/app/admin/usuario/[id].tsx` con baja lógica (confirmación) y reactivación; el admin no puede darse de baja a sí mismo (UI + RPC).
- **Mapas (Mapbox)**: `public.pedidos` incluye `lat`/`lng` (`double precision`, nullable; los pedidos previos no tienen). `src/hooks/use-pedido-form.ts` expone `capturarUbicacion`/`quitarUbicacion` con `expo-location` y `src/components/pedido-form.tsx` muestra la sección "Ubicación (para el mapa)". `src/components/mapa-pedidos.tsx` usa `@rnmapbox/maps` (`MapView`, `Camera`, `UserLocation`, un `PointAnnotation` por pedido con coordenadas) y abre la app de mapas nativa con `Linking` al tocar un pin; `mapa-pedidos.web.tsx` es el fallback de web (el SDK nativo no está disponible ahí). La tab `Mapa` (`src/app/(tabs)/mapa.tsx`) es visible para ambos roles: el vendedor ve sus pedidos activos y el admin todos. `src/data/mapa-repository.ts` (`abrirMapa()`) llama al RPC `incrementar_mapa_contador` en cada foco de la tab; `public.mapa_uso` es de solo lectura para autenticados, reinicia por mes y activa `bandera` al llegar a 4500 (la tab muestra el aviso de límite). `src/lib/mapbox.ts` configura `Mapbox.setAccessToken` una vez desde `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN` (llamado en `_layout.tsx`); el módulo es nativo y se prueba en development build, no en Expo Go. El `require('@rnmapbox/maps')` está protegido con `try/catch` en `lib/mapbox.ts` y `mapa-pedidos.tsx`, así que en Expo Go la app arranca igual y la tab Mapa muestra un aviso en lugar de crashear.
- **Sincronización offline (SQLite + NetInfo)**: `src/lib/db.ts` abre `pinar.db` (`expo-sqlite`) con las tablas `pedidos` (caché de activos + cola, con `sync_estado` `pendiente`/`modificado`/`sincronizado`) y `comentarios_pendientes`; `bdDisponible()` es `false` en web. `src/lib/red.ts` expone `estadoConectado`, `hayConexion()` (`NetInfo.fetch`) y `useRed()`. `src/data/local-pedidos.ts` es el CRUD local (`leerPedidosLocales`, `leerPedidoLocal`, `guardarPedidoLocal`, `marcarModificado`, `encolarComentario`, `listarPedidosPendientes`, `listarComentariosPendientes`, `remapearPedidoLocal`, `desalojarFotoLocal`, `reemplazarCacheActivos`…). `src/data/pedidos-repository.ts` mantiene sus firmas pero es local-first: sin red lee/escribe SQLite; con red consulta Supabase, refresca la caché de activos sin pisar pendientes y cachea el resultado. Las fotos de pedidos offline se guardan como URIs `file://` y se suben al sincronizar. `src/data/sincronizacion.ts` (`sincronizarPendientes`) sube en orden pedido → fotos → comentarios, remapea el id local (`Crypto.randomUUID`) al id del servidor y desaloja los archivos locales; si una fila falla queda para el siguiente disparo. `src/hooks/use-sincronizacion.ts` (montado en `_layout.tsx`) dispara al iniciar sesión, al volver de segundo plano (`AppState`) y al recuperar conexión (NetInfo). `Pedido.pendienteSync` pinta la insignia "Pendiente de sincronizar" en `PedidoCard`. Solo se cachean pedidos activos (el historial no); editar/borrar comentarios sincronizados offline y la sincronización en web quedan fuera de alcance. `src/lib/instantaneas.ts` guarda en `AsyncStorage` la última respuesta buena del Dashboard (`obtenerEstadisticas`) y del contador del mapa (`abrirMapa`) como `{ datos, actualizadoEn }`; sin red se devuelve la instantánea (el mapa no consume cuota) y ambas pantallas muestran un aviso "Sin conexión". `src/utils/errores.ts` (`esErrorDeRed`/`mensajeDeError`) traduce fallos de red/DNS (`java.net.UnknownHostException`) y códigos PostgREST a mensajes amables; el detalle técnico solo va a `console.warn` en `__DEV__`.
- **Mocks**: `src/mocks/pedidos.ts` is seed/reference only; it must not be imported at runtime.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

```bash
npx expo install <package>  # ALWAYS use instead of npm install/add — resolves SDK-compatible versions
npx expo start              # start the dev server
npm run android             # start on Android
npm run ios                 # start on iOS
npm run web                 # start on web
npm run lint                # lint (expo lint)
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
npm run reset-project       # reset to a blank starter (scripts/reset-project.js)
```

Run `npm run lint` and `npx tsc --noEmit` before declaring any task done.

## Project structure (current)

```text
src/
├── app/            # Expo Router routes (file-based). Every file is a screen; _layout.tsx defines navigators.
│   ├── _layout.tsx         # Root Stack + AuthProvider + session guards + theme
│   ├── login.tsx           # Email/password login
│   ├── admin/usuario/      # Admin-only user alta (nuevo.tsx) y detalle/baja/reactivación ([id].tsx)
│   ├── (tabs)/             # JS Tabs: index (Pedidos), mapa, historial, dashboard, usuarios
│   └── pedido/             # nuevo.tsx (create) and [id].tsx (detail/edit)
├── components/     # Reusable UI (cards, form controls, empty/error states, modals, mapa)
├── constants/      # App constants (theme tokens in theme.ts)
├── data/           # Repositorios Supabase + local-pedidos.ts + sincronizacion.ts
├── hooks/          # Reusable hooks (data loading, form state, auth, theme, use-sincronizacion)
├── lib/            # Supabase client, Mapbox token, SQLite (db.ts) y red (red.ts)
├── mocks/          # Seed/reference fixtures only (no runtime imports)
├── types/          # Domain types (Pedido, ComentarioPedido, PerfilUsuario, etc.)
├── utils/          # Dates, validation and input mapping helpers
└── global.css      # Web font CSS variables imported by theme.ts
assets/             # Images, fonts, and static assets
scripts/            # Project scripts (reset-project.js)
```

- **Path aliases** (from `tsconfig.json`): `@/*` → `./src/*`, `@/assets/*` → `./assets/*`.
- Keep non-route code (components, hooks, utils, constants) outside `src/app/`.
- `README.md` describes a target Clean Architecture layout; only create/migrate to it when implementing that work, and keep imports/config consistent.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/`.
- Root layout: `src/app/_layout.tsx` wraps the app in `AuthProvider` and guards routes by session. Unauthenticated users are routed to `login`; authenticated users get a `Stack` with `(tabs)` (`headerShown: false`), `pedido/nuevo`, `pedido/[id]`, `admin/usuario/nuevo`, and `admin/usuario/[id]`.
- Tabs are **JavaScript tabs** (`Tabs` from `expo-router`) in `src/app/(tabs)/_layout.tsx`: `dashboard`, `index` (Pedidos), `mapa`, `historial`, `usuarios`. Dashboard and Usuarios are hidden with `href: null` when the role is `vendedor`; Mapa is visible to both roles. The tabs header shows only “Salir”.
- Import `Link`, `router`, `useLocalSearchParams` from `expo-router` when needed.
- `app.json` enables `experiments.typedRoutes` — prefer typed routes.
- Docs: https://docs.expo.dev/router/introduction.md

## Styling & Theming

- Theme tokens live in `src/constants/theme.ts`: `Colors` (light/dark, including estado and semantic colors), `Spacing`, `Fonts`, `BottomTabInset`, `MaxContentWidth`.
- Use `useTheme()` from `src/hooks/use-theme.ts` for theme-aware colors; use `useColorScheme()` when scheme selection is needed.
- Prefer existing themed primitives: `ThemedText`, `ThemedView`, `EmptyState`, `EstadoBadge`, etc., before adding new styling patterns.
- Support light and dark mode. `app.json` sets `userInterfaceStyle: "automatic"`.
- Keep styles consistent with existing `StyleSheet.create` patterns and `Spacing` tokens.
- On web, inactive tabs stay mounted inside `[inert]` containers; scope DOM-based checks to active elements.
- Layout components: `ListaPedidos` owns the loading/error/empty/list states shared by Pedidos and Historial; `PedidoForm` + `usePedidoForm` are shared by create and edit; `DiscardChangesModal` handles unsaved-changes exits; `FotoDomicilio` handles multi-photo capture/grid with a full-screen navigable viewer and remove; `ComentarioItem` renders comments and the author's edit/delete actions; `MapaPedidos` renders the native Mapbox map and pins (web fallback in `mapa-pedidos.web.tsx`).

## Config & Platform notes

- **App config**: `app.json` (scheme `pinarapp`, portrait, typed routes, React Compiler experiment enabled).
- **Permisos cámara/galería**: `app.json` includes the `expo-image-picker` plugin with Spanish `photosPermission` / `cameraPermission`; Expo Go already bundles the module.
- **Permisos ubicación / Mapbox**: `app.json` includes the `expo-location` plugin with Spanish `locationWhenInUsePermission` and the `@rnmapbox/maps` config plugin. `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN` (public `pk.…`) goes in `.env` (gitignored). `@rnmapbox/maps` is native and **not available in Expo Go**: test in a development build (`npx expo run:ios|android` or `eas build --profile development`). On web the map shows a fallback because `mapbox-gl` is not installed.
- **Web**: `app.json` sets `web.output: "server"`.
- **Offline**: `expo-sqlite`, `@react-native-community/netinfo` y `expo-crypto` están instalados (Expo Go los incluye). `app.json` incluye el plugin `expo-sqlite` que agregó `npx expo install`. La capa local y la sincronización son no-op en web (`bdDisponible()`), que mantiene el flujo online.
- **CNG**: If `ios/` and `android/` directories do not exist, they are generated. Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- **Expo Go**: Only includes its bundled native modules. After adding a library with native code, create a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries. Docs: https://docs.expo.dev/versions/latest/index.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`).
Run EAS CLI as `npx eas-cli@latest <command>` (npm project).
Docs: https://docs.expo.dev/eas/index.md

- `eas.json` defines the profiles: `development` (`developmentClient: true`, internal APK), `preview` (internal APK) and `production` (auto-increment).
- `expo-dev-client` is installed. Install the development build once (`npx eas-cli@latest build --profile development --platform android`), then run `npx expo start --dev-client`; JS changes hot-reload, but new native modules or `app.json`/plugin changes require a new build.
- App IDs: Android `com.pedrorb.pinarapp`, iOS `com.pedrorb.pinarapp`; the EAS `projectId` lives in `app.json` under `expo.extra.eas`. `@rnmapbox/maps` is native and never runs in Expo Go.
