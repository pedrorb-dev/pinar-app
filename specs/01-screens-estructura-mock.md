# SPEC 01 — Estructura de screens con datos mock

> **Estado:** Aprobado
> **Depende de:** —
> **Fecha:** 2026-12-01
> **Objetivo:** Construir la navegación y las cuatro pantallas del producto (Pedidos, DetallePedido, Historial y Dashboard) sobre datos mock en memoria, con roles simulados y sin persistencia ni backend.

## Por qué existe este spec

El código actual es el scaffold de Expo: dos pantallas demo (`index`, `explore`) y `NativeTabs`. El `README.md` describe un producto completo con Supabase y SQLite, pero nada de eso existe todavía.

Se necesita una base visual y navegable para validar flujos de producto antes de invertir en persistencia, sincronización y auth. Todo lo que aquí se construye se apoya en un repositorio mock que después se reemplaza por la implementación real sin reescribir las pantallas.

## Alcance

**Dentro:**

- Root Stack con un grupo `(tabs)` de **JavaScript tabs** (`Tabs` de `expo-router`), reemplazando `NativeTabs`.
- `PedidosListScreen` en `(tabs)/index.tsx`: `FlatList` de pedidos activos, búsqueda con debounce, chips de fecha, FAB de nuevo pedido.
- `DetallePedidoScreen` en `pedido/nuevo.tsx` y `pedido/[id].tsx`: un mismo formulario para crear y editar, validación manual, modal de cambios sin guardar, comentarios mock de solo lectura.
- `HistorialScreen` en `(tabs)/historial.tsx`: pedidos `completo` y `cancelado`, misma búsqueda y filtros, sin FAB.
- `DashboardScreen` en `(tabs)/dashboard.tsx`: contadores por estado y desglose por vendedor, visible solo para admin.
- Rol mock `vendedor` / `admin` con selector en el header de Pedidos y tabs dinámicas.
- Datos mock en `src/mocks/pedidos.ts` expuestos por `src/data/pedidos-repository.ts` (async, en memoria, ~400 ms de latencia).
- Tokens de la paleta Indigo en `src/constants/theme.ts` (light y dark) y colores por estado.
- Estados de carga, vacío y error en las pantallas de listas.
- Limpieza de las pantallas y componentes demo del starter que queden sin uso.

**Fuera de alcance (para specs futuros):**

- Supabase, autenticación real, Storage, `pg_cron`.
- `expo-sqlite`, `expo-file-system`, `NetInfo`, sincronización offline y desalojo local.
- `expo-image-picker`, cámara y subida de fotos: `fotoDomicilio` siempre es `null`.
- Acelerómetro / `useShakeRefresh` y refresco por sacudida.
- Purga de historial a 21 días y marcado automático de atrasados por cron (los mocks ya traen atrasados).
- Crear o editar comentarios; solo se muestran los mock.
- React Hook Form, Zod, TanStack Query.
- Capas `domain/`, `infrastructure/`, `presentation/` de Clean Architecture.
- Tests automatizados (no hay infraestructura de test en el proyecto).
- Animaciones, `BlurView`, splash nuevo y branding definitivo.
- Módulos de cobranza o abonos.

## Modelo de datos

```ts
// src/types/pedido.ts
export type EstadoPedido = "pendiente" | "atrasado" | "completo" | "cancelado";
export type TipoPago = "credito" | "contado";
export type RolUsuario = "vendedor" | "admin";

export type Vendedor = {
  id: string;
  nombre: string;
};

export type ComentarioPedido = {
  id: string;
  autor: string;
  texto: string;
  creadoEn: string; // ISO 8601
};

export type Pedido = {
  id: string;
  vendedorId: string;
  vendedorNombre: string;
  nombre: string;
  apellidos: string;
  telefono: string;
  calle: string;
  colonia: string;
  numeroCasa: string;
  observaciones: string;
  tipoPago: TipoPago;
  articulo: string;
  fechaEntrega: string; // YYYY-MM-DD
  estado: EstadoPedido;
  fotoDomicilio: string | null;
  comentarios: ComentarioPedido[];
  creadoEn: string;
  actualizadoEn: string;
};

// Campos que el formulario produce; el resto lo pone el repositorio.
export type NuevoPedidoInput = Omit<
  Pedido,
  | "id"
  | "vendedorId"
  | "vendedorNombre"
  | "comentarios"
  | "creadoEn"
  | "actualizadoEn"
>;
```

```ts
// src/data/pedidos-repository.ts
export type FiltroFechas = "hoy" | "semana" | "todas";

export type FiltrosPedidos = {
  busqueda?: string;
  fechas?: FiltroFechas; // compara contra `fechaEntrega`
  vendedorId?: string; // undefined = todos (admin)
  historial?: boolean; // false = activos, true = completo/cancelado
};

export type VendedorStats = {
  vendedorId: string;
  vendedorNombre: string;
  total: number;
  pendientes: number;
  atrasados: number;
  completos: number;
  cancelados: number;
};

export type DashboardStats = {
  total: number; // "levantados"
  porEstado: Record<EstadoPedido, number>;
  porVendedor: VendedorStats[];
};

export const RETARDO_MOCK_MS = 400;
export const SIMULAR_ERROR = false; // se cambia a true a mano para probar el estado de error

export function listarPedidos(filtros?: FiltrosPedidos): Promise<Pedido[]>;
export function obtenerPedido(id: string): Promise<Pedido | null>;
export function crearPedido(
  input: NuevoPedidoInput,
  vendedor: Vendedor,
): Promise<Pedido>;
export function actualizarPedido(
  id: string,
  input: NuevoPedidoInput,
): Promise<Pedido>;
export function cambiarEstado(
  id: string,
  estado: EstadoPedido,
): Promise<Pedido>;
export function obtenerEstadisticas(
  vendedorId?: string,
): Promise<DashboardStats>;
```

```ts
// src/utils/validar-pedido.ts
export type ErroresPedido = Partial<Record<keyof NuevoPedidoInput, string>>;
export function validarPedido(input: NuevoPedidoInput): ErroresPedido;
```

Reglas de validación, idénticas al README:

| Campo           | Regla                                         |
| :-------------- | :-------------------------------------------- |
| `nombre`        | mínimo 2 caracteres                           |
| `apellidos`     | mínimo 2 caracteres                           |
| `telefono`      | exactamente 10 dígitos numéricos              |
| `calle`         | no vacío                                      |
| `colonia`       | no vacío                                      |
| `numeroCasa`    | no vacío                                      |
| `observaciones` | no vacío (horario del cliente)                |
| `articulo`      | no vacío                                      |
| `tipoPago`      | `credito` o `contado`                         |
| `fechaEntrega`  | `YYYY-MM-DD` válida y existente en calendario |
| `estado`        | uno de los cuatro valores                     |

Convenciones:

- El TS usa `camelCase`; el README usa `snake_case` porque describe columnas de Postgres. El mapeo se hará al implementar Supabase.
- Fechas de entrega como string `YYYY-MM-DD` en hora local; timestamps en ISO 8601.
- Los pedidos mock se generan con `diasDesdeHoy(n)` (`src/utils/fecha.ts`) para que los filtros "Hoy" y "7 días" siempre tengan resultados.
- Dataset: 14 pedidos, 3 vendedores (`vnd-001` Ana Ruiz, `vnd-002` Luis Márquez, `vnd-003` Sofía Hernández), 8 activos (mezcla `pendiente`/`atrasado`) y 6 de historial (`completo`/`cancelado`), 2 con comentarios.
- Usuario mock actual: `vnd-001` cuando el rol es `vendedor`.

## Plan de implementación

1. **Tema y tokens.** Extender `Colors` en `src/constants/theme.ts` con `primary` (`#4F46E5` / `#6366F1`), `primaryContrast`, `border`, `danger`, `warning`, `success` y `estadoPendiente`, `estadoAtrasado`, `estadoCompleto`, `estadoCancelado`. Verificar que `ThemeColor` sigue compilando y que `npm run lint` pasa. La app debe verse igual que antes.
2. **Dominio mock.** Crear `src/types/pedido.ts`, `src/utils/fecha.ts`, `src/utils/validar-pedido.ts`, `src/mocks/pedidos.ts` y `src/data/pedidos-repository.ts`. Prueba manual: una llamada temporal desde `index.tsx` imprime 14 pedidos y las estadísticas por consola; se borra después.
3. **Rol mock.** Crear `src/hooks/use-rol.tsx` con `RolProvider`, `useRol()` (`rol`, `cambiarRol`) y `usuarioActual`. Montar el provider en `src/app/_layout.tsx`. Sin cambios visibles todavía.
4. **Navegación.** Convertir `src/app/_layout.tsx` en Stack raíz con `(tabs)` (`headerShown: false`) y `pedido/nuevo` + `pedido/[id]`. Crear `src/app/(tabs)/_layout.tsx` con `Tabs` de `expo-router`, tres `Tabs.Screen` (`index` → Pedidos, `historial` → Historial, `dashboard` → Dashboard con `href: null` para vendedor), colores del tema e iconos con `SymbolView`. Mover las pantallas demo a placeholders con un `ThemedText`, y borrar `src/app/explore.tsx`, `src/components/app-tabs.tsx`, `app-tabs.web.tsx`, `web-badge.tsx`, `hint-row.tsx`, `external-link.tsx`, `src/components/ui/collapsible.tsx` y los PNG de `assets/images/tabIcons/` que no se usen. Prueba manual: la app arranca en Pedidos, se ven las tabs y el rol oculta/muestra Dashboard.
5. **Lista de pedidos.** Crear `src/hooks/use-debounce.ts` y `src/hooks/use-pedidos.ts` (fetch por filtros, `cargando`, `error`, `recargar`, refetch al enfocar). Implementar `search-bar.tsx`, `date-filter-chips.tsx`, `estado-badge.tsx`, `pedido-card.tsx`, `empty-state.tsx` y `rol-switch.tsx`; rellenar `(tabs)/index.tsx` con `FlatList`, FAB a `/pedido/nuevo` y header con `RolSwitch`. Prueba manual: búsqueda, filtros, spinner, vacío, error y navegación al detalle.
6. **Crear pedido.** Crear `form-field.tsx`, `segmented-control.tsx` y `pedido/nuevo.tsx`: todos los campos, validación inline al enviar, `usePreventRemove` con modal de descarte, guardado vía `crearPedido` y `router.back()`. Prueba manual: pedido válido aparece en la lista como `pendiente`; inválido no guarda.
7. **Editar pedido.** Crear `pedido/[id].tsx`: carga con `obtenerPedido`, mismos campos, selector de `estado`, bloque de foto placeholder cuando `fotoDomicilio` es `null`, comentarios con `comentario-item.tsx`, `usePreventRemove` y guardado con `actualizarPedido`. Prueba manual: pasar un pedido a `completo` lo saca de Pedidos y lo deja en Historial; el 404 de un id inexistente muestra estado vacío.
8. **Historial y Dashboard.** Rellenar `(tabs)/historial.tsx` reutilizando lista, búsqueda, chips y `empty-state` con `historial: true`. Implementar `(tabs)/dashboard.tsx` con `stat-card.tsx`, contadores y desglose por vendedor vía `obtenerEstadisticas`. Prueba manual: con rol vendedor no hay tab Dashboard y solo se ven sus pedidos; con admin se ven todos y los totales cuadran con los mocks.
9. **Sincronizar documentación.** Actualizar `AGENTS.md` (estructura real de `src/`, tabs JS, mocks, rol simulado) y la sección de estructura del `README.md` que hoy describe carpetas inexistentes. Prueba manual: `npm run lint` y `npx tsc --noEmit` limpios.

## Criterios de aceptación

- [ ] `npx tsc --noEmit` termina sin errores.
- [ ] `npm run lint` termina sin errores.
- [ ] Al abrir la app se muestra la tab **Pedidos** con 8 pedidos activos mock tras un spinner de ~400 ms.
- [ ] No queda ninguna importación de `expo-router/native-tabs` ni archivos demo (`explore.tsx`, `app-tabs.tsx`, `app-tabs.web.tsx`).
- [ ] La búsqueda filtra por nombre, apellidos, teléfono y colonia con un debounce de 300 ms.
- [ ] Los chips **Hoy / 7 días / Todas** filtran por `fechaEntrega` y se pueden combinar con la búsqueda.
- [ ] Tocar una `PedidoCard` abre `/pedido/[id]` a pantalla completa, sin tab bar.
- [ ] Crear un pedido con datos válidos lo agrega a la lista con estado `pendiente`.
- [ ] Enviar el formulario inválido resalta cada campo con su mensaje y no guarda nada.
- [ ] Salir del formulario con cambios abre el modal y permite seguir editando o descartar los cambios.
- [ ] Un pedido pasado a `completo` o `cancelado` desaparece de Pedidos y aparece en Historial.
- [ ] Historial solo muestra pedidos `completo` y `cancelado`, sin FAB.
- [ ] Con rol **Vendedor** solo se ven pedidos de `vnd-001` y no existe la tab Dashboard.
- [ ] Con rol **Admin** se ven los pedidos de los 3 vendedores y la tab Dashboard.
- [ ] El Dashboard muestra total, conteo por estado y desglose por vendedor coherentes con los mocks.
- [ ] Con `SIMULAR_ERROR = true` las listas muestran estado de error con botón **Reintentar** que vuelve a cargar al desactivarlo.
- [ ] Una búsqueda sin resultados muestra estado vacío con botón **Limpiar filtros**.
- [ ] Las cuatro pantallas se leen correctamente en modo claro y oscuro (texto y chips con contraste visible).
- [ ] `AGENTS.md` describe la estructura real de rutas, el repo mock y el rol simulado.

## Decisiones tomadas y descartadas

- **Sí:** JavaScript tabs (`Tabs` de `expo-router`) en lugar de `NativeTabs`. Elegido por el usuario: control total del estilo y un único layout que funciona igual en Android, iOS y web. `NativeTabs` queda descartado y se elimina `app-tabs.web.tsx`.
- **Sí:** Stack raíz con grupo `(tabs)`. El detalle se abre encima de las tabs, a pantalla completa, que es lo correcto para un formulario largo.
- **No:** `Stack` anidado dentro de cada tab. Mantiene la tab bar visible durante el formulario y multiplica layouts.
- **Sí:** Repositorio mock async en memoria con 400 ms de latencia. Permite implementar loading/error reales y cambiar a SQLite/Supabase sin tocar pantallas.
- **No:** `AsyncStorage` o persistencia de mocks. Los cambios se pierden al recargar; es lo esperado en esta fase.
- **No:** Clean Architecture (`domain/`, `infrastructure/`) todavía. Se introduce cuando haya implementación real que separar; ahora sería estructura vacía.
- **Sí:** `camelCase` en TypeScript y mapeo documentado contra el `snake_case` de Postgres.
- **Sí:** Lista principal = `pendiente` + `atrasado`; Historial = `completo` + `cancelado`. Es el ciclo de vida que describe el README.
- **No:** Chips de estado en la lista. El usuario eligió solo búsqueda + fecha; el estado se comunica con el color de `EstadoBadge`.
- **Sí:** Filtro de fecha sobre `fechaEntrega`. Es la fecha con significado operativo para el vendedor.
- **Sí:** Validación manual en `validarPedido`. Zod y RHF no están instalados y montarlos merece su propia spec.
- **No:** Regla de "fecha de entrega no pasada". El README no la define y bloquearía editar pedidos atrasados.
- **Sí:** Rol en contexto React en memoria, sin persistencia. Se reinicia en cada arranque a `vendedor`.
- **Sí:** FAB de nuevo pedido solo para vendedor. El alta es una acción del vendedor según el README; el admin queda en modo consulta.
- **No:** Crear comentarios. Solo lectura de los mock.
- **Sí:** `fotoDomicilio` siempre `null` con placeholder. La cámara entra con `expo-image-picker` en otra spec.
- **Sí:** Copy en español y dominio en español (`Pedido`, `listarPedidos`), con archivos de componentes en kebab-case como el starter (`pedido-card.tsx`).
- **No:** Tests automatizados. No hay Jest instalado; la verificación es lint, typecheck y checklist manual.

## Riesgos

| Riesgo                                                         | Mitigación                                                                                                             |
| :------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| Los mocks mutan en memoria y se pierden al recargar            | Aceptado para esta fase; `SIMULAR_ERROR` y el dataset viven en un módulo aislado para reemplazarlo por persistencia.   |
| Fechas relativas calculadas al montar el bundle                | `diasDesdeHoy` se evalúa al cargar el módulo; si la app queda abierta varios días, "Hoy" se desfasa hasta reiniciar.   |
| `SymbolView` cambia nombres de iconos entre plataformas        | Se declaran `ios`, `android` y `web` explícitos; si un nombre falla en Android, se cae a los PNG existentes.           |
| `usePreventRemove` bloquea más navegación de la esperada       | El estado `hayCambios` se deriva del formulario y se apaga antes de `repeat()`; se prueba también el botón de guardar. |
| Cambiar a `Tabs` rompe el layout web que hoy usa tabs headless | `Tabs` de `expo-router` cubre web; el paso 4 verifica `npm run web` además de Android.                                 |
| Borrar componentes del starter rompe imports en cascada        | El paso 4 corre `npx tsc --noEmit` antes de continuar; solo se borran archivos sin referencias.                        |

## Lo que **no** va en este spec

- Supabase, auth, Storage y sincronización.
- SQLite, sistema de archivos y detección de red.
- Cámara, fotos reales y geolocalización.
- Acelerómetro y refresco por sacudida.
- Purga de 21 días y job de atrasados.
- Crear, editar o borrar comentarios.
- Tests automatizados.
- Capas Clean Architecture.
- Branding, splash y animaciones definitivas.

Cada uno, si se implementa, va en su propio spec.
