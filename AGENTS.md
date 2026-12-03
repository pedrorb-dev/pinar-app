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
- The current app implements the **four product screens on in-memory mocks** (spec `specs/01-screens-estructura-mock.md`): Pedidos, DetallePedido, Historial and Dashboard, with a simulated role switch.
- Treat `README.md` as product/domain requirements. Do not assume README-described features, dependencies, or Clean Architecture folders exist unless you verify them in code.
- When implementing README features, update this file and keep docs/code aligned.

## Mock data & simulated role

- No backend, auth, SQLite or Supabase yet: all data lives in memory and resets on reload.
- `src/mocks/pedidos.ts` holds the 14-pedido dataset (3 vendors, 8 active, 6 history); editing it changes the fixtures.
- `src/data/pedidos-repository.ts` is the async data boundary (`listarPedidos`, `obtenerPedido`, `crearPedido`, `actualizarPedido`, `cambiarEstado`, `obtenerEstadisticas`). Screens/hooks must go through it so the mock can be swapped for a real repository later.
- `RETARDO_MOCK_MS = 400` simulates latency and `SIMULAR_ERROR` toggles the error states. Mock changes are shared across screens until a full reload.
- `src/hooks/use-rol.tsx` provides the simulated role (`admin` by default, switchable to `vendedor` from the Pedidos header) and `usuarioActual` (`vnd-001` for the vendor, `null` for admin).
- Business rules implemented in mocks: accent/case-insensitive search, `fechaEntrega` sorting and `hoy`/`7 días` filters, active vs. history split, and new orders defaulting to `pendiente`.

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
│   ├── _layout.tsx         # Root Stack + RolProvider + theme
│   ├── (tabs)/             # JS Tabs: index (Pedidos), historial, dashboard
│   └── pedido/             # nuevo.tsx (create) and [id].tsx (detail/edit)
├── components/     # Reusable UI (cards, form controls, empty/error states, modals)
├── constants/      # App constants (theme tokens in theme.ts)
├── data/           # Async repository backed by the in-memory mocks
├── hooks/          # Reusable hooks (data loading, form state, role, theme)
├── mocks/          # In-memory fixtures (pedidos + vendedores)
├── types/          # Domain types (Pedido, ComentarioPedido, etc.)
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
- Root layout: `src/app/_layout.tsx` wraps the app in `RolProvider` and a `Stack` with `(tabs)` (`headerShown: false`), `pedido/nuevo` and `pedido/[id]`.
- Tabs are **JavaScript tabs** (`Tabs` from `expo-router`) in `src/app/(tabs)/_layout.tsx`; the Dashboard tab is hidden with `href: null` when the role is `vendedor`.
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
- Layout components: `ListaPedidos` owns the loading/error/empty/list states shared by Pedidos and Historial; `PedidoForm` + `usePedidoForm` are shared by create and edit; `DiscardChangesModal` handles unsaved-changes exits.

## Config & Platform notes

- **App config**: `app.json` (scheme `pinarapp`, portrait, typed routes, React Compiler experiment enabled).
- **Web**: `app.json` sets `web.output: "server"`.
- **CNG**: If `ios/` and `android/` directories do not exist, they are generated. Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- **Expo Go**: Only includes its bundled native modules. After adding a library with native code, create a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries. Docs: https://docs.expo.dev/versions/latest/index.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`).
Run EAS CLI as `npx eas-cli@latest <command>` (npm project).
Docs: https://docs.expo.dev/eas/index.md
