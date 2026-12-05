# SPEC 02 — Backend Supabase: datos remotos y autenticación

> **Estado:** Aprobado
> **Depende de:** SPEC 01
> **Fecha:** 2026-12-02
> **Objetivo:** Conectar la app a Supabase (PostgreSQL + Auth) reemplazando el repositorio mock por uno real, con login por email/contraseña, roles reales vendedor/admin y una pantalla de admin para dar de alta vendedores.

## Por qué existe este spec

La app funciona sobre un repositorio mock en memoria (`src/data/pedidos-repository.ts`) y un rol simulado (`src/hooks/use-rol.tsx`). El `README.md` describe Supabase como backend objetivo, pero nada de eso existe aún. Este spec introduce el backend real (datos + auth) sin tocar aún offline ni fotos, que siguen pendientes.

## Alcance

**Dentro:**

- Cliente Supabase (`@supabase/supabase-js`) y variables `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
- Esquema en Postgres (proyecto `fxfanfwhrjzeewdpthes`, vía MCP): tablas `vendedores`, `pedidos`, `pedido_comentarios`, RLS, trigger de alta, función RPC de estadísticas y jobs de `pg_cron`.
- Reescritura de `src/data/pedidos-repository.ts` contra Supabase, manteniendo las mismas firmas.
- Autenticación real por email + contraseña (Supabase Auth) con pantalla de login y logout.
- Roles reales `vendedor` / `admin` vía la tabla `vendedores`.
- Pantalla de admin para listar vendedores y dar de alta uno (email, contraseña, nombre, rol).
- Búsqueda insensible a acentos en Postgres (`unaccent`).

**Fuera de alcance (para specs futuros):**

- Sincronización offline: `expo-sqlite`, `expo-file-system`, `NetInfo` y desalojo local tras `200 OK`.
- Fotos: `expo-image-picker` y subida a Storage; `fotoDomicilio` sigue siendo `null`.
- Crear/editar comentarios; siguen en solo lectura.
- Gestión completa de usuarios (editar nombre/rol, desactivar/ban).
- Magic link, OTP/SMS, SSO.
- Edge Functions.
- Módulos de cobranza/abonos y geolocalización.

## Modelo de datos

### SQL (Postgres, aplicado vía MCP)

```sql
-- Extensiones (no instaladas aún en el proyecto)
create extension if not exists unaccent;
create extension if not exists pg_trgm;

-- Wrapper inmutable para indexar/filtrar por acentos (esquema según donde quede unaccent)
create or replace function public.f_unaccent(text)
returns text language sql immutable strict parallel safe
as $$ select extensions.unaccent($1) $$;

create table public.vendedores (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  rol text not null default 'vendedor' check (rol in ('vendedor', 'admin')),
  creado_en timestamptz not null default now()
);

create table public.pedidos (
  id uuid primary key default gen_random_uuid(),
  vendedor_id uuid not null references public.vendedores(id) on delete cascade,
  nombre text not null,
  apellidos text not null,
  telefono varchar(10) not null,
  calle text not null,
  colonia text not null,
  numero_casa text not null,
  observaciones text not null,
  tipo_pago text not null check (tipo_pago in ('credito', 'contado')),
  articulo text not null,
  fecha_entrega date not null,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'atrasado', 'completo', 'cancelado')),
  foto_domicilio_url text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  _busqueda text generated always as (
    public.f_unaccent(lower(nombre || ' ' || apellidos || ' ' || telefono || ' ' || colonia))
  ) stored
);

create index pedidos_busqueda_idx on public.pedidos using gin (_busqueda gin_trgm_ops);

create table public.pedido_comentarios (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos(id) on delete cascade,
  autor_id uuid not null references public.vendedores(id) on delete cascade,
  texto text not null,
  creado_en timestamptz not null default now()
);

-- Trigger: crea la fila en vendedores al registrarse un usuario
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.vendedores (id, nombre, rol)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nombre', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'rol', 'vendedor')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helper y RLS
create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.vendedores where id = auth.uid() and rol = 'admin') $$;

alter table public.vendedores enable row level security;
alter table public.pedidos enable row level security;
alter table public.pedido_comentarios enable row level security;

create policy "vendedores_select" on public.vendedores
  for select to authenticated using (true);
create policy "vendedores_update" on public.vendedores
  for update to authenticated using (public.es_admin());

create policy "pedidos_select" on public.pedidos
  for select to authenticated
  using (vendedor_id = auth.uid() or public.es_admin());
create policy "pedidos_insert" on public.pedidos
  for insert to authenticated
  with check (vendedor_id = auth.uid());
create policy "pedidos_update" on public.pedidos
  for update to authenticated
  using (vendedor_id = auth.uid() or public.es_admin())
  with check (vendedor_id = auth.uid() or public.es_admin());

create policy "comentarios_select" on public.pedido_comentarios
  for select to authenticated
  using (exists (
    select 1 from public.pedidos p
    where p.id = pedido_id and (p.vendedor_id = auth.uid() or public.es_admin())
  ));

-- RPC de estadísticas del Dashboard
create or replace function public.obtener_estadisticas(p_vendedor_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare
  v_total int;
  v_por_estado jsonb;
  v_por_vendedor jsonb;
begin
  select count(*) into v_total from public.pedidos
  where p_vendedor_id is null or vendedor_id = p_vendedor_id;

  select coalesce(jsonb_object_agg(estado, n), '{}'::jsonb) into v_por_estado
  from (
    select estado, count(*) as n from public.pedidos
    where p_vendedor_id is null or vendedor_id = p_vendedor_id
    group by estado
  ) t;

  select coalesce(jsonb_agg(jsonb_build_object(
    'vendedor_id', v.id,
    'vendedor_nombre', v.nombre,
    'total', s.total,
    'pendientes', coalesce(s.pendientes, 0),
    'atrasados', coalesce(s.atrasados, 0),
    'completos', coalesce(s.completos, 0),
    'cancelados', coalesce(s.cancelados, 0)
  )), '[]'::jsonb) into v_por_vendedor
  from public.vendedores v
  left join lateral (
    select
      count(*) filter (where estado = 'pendiente') as pendientes,
      count(*) filter (where estado = 'atrasado') as atrasados,
      count(*) filter (where estado = 'completo') as completos,
      count(*) filter (where estado = 'cancelado') as cancelados,
      count(*) as total
    from public.pedidos p
    where p.vendedor_id = v.id
      and (p_vendedor_id is null or v.id = p_vendedor_id)
  ) s on true
  where p_vendedor_id is null or v.id = p_vendedor_id;

  return jsonb_build_object(
    'total', v_total,
    'por_estado', v_por_estado,
    'por_vendedor', v_por_vendedor
  );
end;
$$;

-- Jobs diarios (pg_cron): atrasados y purga de 21 días
select cron.schedule('marcar-pedidos-atrasados', '5 0 * * *',
  $$ update public.pedidos set estado = 'atrasado', actualizado_en = now()
     where estado = 'pendiente' and fecha_entrega < current_date $$);

select cron.schedule('purgar-historial-21-dias', '30 2 * * *',
  $$ delete from public.pedidos
     where estado in ('completo', 'cancelado')
       and actualizado_en < now() - interval '21 days' $$);
```

### TypeScript (se ajusta `src/types/pedido.ts`)

```ts
// Se añade: perfil del usuario logueado (fila de `vendedores`).
export type PerfilUsuario = {
  id: string; // = auth.users.id (UUID)
  nombre: string;
  rol: RolUsuario;
};
```

Convenciones de mapeo (`snake_case` de Postgres → `camelCase` de TS):

- `Pedido.id` y `vendedorId` pasan de `ped-001` a UUID; el tipo sigue siendo `string`, así que la ruta `pedido/[id]` no cambia.
- `vendedorNombre` sale del join con `vendedores.nombre` (ya no está desnormalizado en el pedido).
- `comentarios` sale de `pedido_comentarios` (embebido en el select); `autor` = `vendedores.nombre`.
- `fotoDomicilio` ← `foto_domicilio_url` (siempre `null` en esta fase).
- `creadoEn` / `actualizadoEn` ← `creado_en` / `actualizado_en` (ISO 8601).
- `fechaEntrega` sigue como `YYYY-MM-DD` (columna `date`).

## Plan de implementación

1. **Cliente y entorno.** Instalar `@supabase/supabase-js`, `@react-native-async-storage/async-storage` y `react-native-url-polyfill` (`npx expo install`). Crear `.env` con `EXPO_PUBLIC_SUPABASE_URL=https://fxfanfwhrjzeewdpthes.supabase.co` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` (anon key `legacy` del proyecto). Crear `src/lib/supabase.ts` con `createClient` + adapter de storage + polyfill de URL. Verificar: `npx tsc --noEmit` limpio y la app sigue abriendo sobre el mock.
2. **Esquema en Supabase (vía MCP).** Aplicar el SQL de arriba: extensiones, tablas, columna `_busqueda`, trigger, RLS, `es_admin`, RPC y jobs de `pg_cron`. Verificar con `execute_sql`: `select table_name from information_schema.tables where table_schema='public'` muestra `vendedores`, `pedidos`, `pedido_comentarios`; `select * from vendedores` devuelve vacío.
3. **Auth real (login, logout, sesión).** Crear `src/hooks/use-auth.tsx` con `AuthProvider` y `useAuth()` (`sesion`, `perfil`, `rol`, `usuarioActual`, `cargando`, `iniciarSesion`, `cerrarSesion`). Sustituir `RolProvider` por `AuthProvider` en `src/app/_layout.tsx` y proteger las rutas (tabs/pedido/admin) con guard de sesión redirigiendo a `/login`. Crear `src/app/login.tsx` (formulario email+contraseña reutilizando `form-field.tsx`, con estado de error). Sustituir `RolSwitch` por un botón de logout en el headerRight de `(tabs)/_layout.tsx`. Renombrar consumidores (`useRol`→`useAuth`, quitar `cambiarRol`) en `index.tsx`, `historial.tsx`, `dashboard.tsx`, `pedido/[id].tsx`, `pedido/nuevo.tsx`. Borrar `src/components/rol-switch.tsx` y `src/hooks/use-rol.tsx`. Verificar: sin sesión se ve login; con sesión se ven las tabs; logout vuelve a login. Los datos siguen saliendo del mock en este paso.
4. **Repositorio real.** Reescritura de `src/data/pedidos-repository.ts` contra Supabase manteniendo firmas (`listarPedidos`, `obtenerPedido`, `crearPedido`, `actualizarPedido`, `cambiarEstado`, `obtenerEstadisticas`). Añadir mapeo snake→camel y reutilizar `normalizar()` para la búsqueda sobre `_busqueda`. `obtenerEstadisticas` llama al RPC. Verificar: con un usuario real, crear/editar pedidos persiste en Postgres y se refleja al recargar; `src/mocks/pedidos.ts` deja de importarse en runtime (se conserva como referencia de seed).
5. **Pantalla de admin de usuarios.** Crear `src/data/vendedores-repository.ts` (`listarVendedores`, `crearVendedor(email, password, nombre, rol)`) y `src/app/admin/usuarios.tsx`: listado de `vendedores` + formulario de alta. `crearVendedor` llama a `supabase.auth.signUp` con `options.data = { nombre, rol }` (la confirmación por email evita cambiar la sesión del admin); el trigger `handle_new_user` crea la fila. Enlazar la pantalla desde el header solo para admin. Verificar: el admin da de alta un vendedor y aparece en la lista; el nuevo usuario existe en `auth.users` y en `vendedores`.
6. **Documentación.** Actualizar `AGENTS.md` (auth real, repositorio Supabase, roles reales, pantalla admin) y `README.md` (quitar el "mock" del estado actual, marcar Supabase como conectado y dejar offline/fotos como pendientes). Verificar: `npm run lint` y `npx tsc --noEmit` limpios.

## Criterios de aceptación

- [ ] `npx tsc --noEmit` y `npm run lint` terminan sin errores.
- [ ] Las extensiones `unaccent` y `pg_cron` quedan instaladas y los dos jobs (`marcar-pedidos-atrasados`, `purgar-historial-21-dias`) aparecen programados.
- [ ] Sin sesión, la app redirige a la pantalla de login y no muestra las tabs.
- [ ] Login con credenciales válidas abre las tabs; con credenciales inválidas muestra error y no entra.
- [ ] Logout vuelve a la pantalla de login; el switch de rol simulado ya no existe.
- [ ] Un vendedor ve únicamente sus pedidos; un admin ve los de todos (RLS + filtro).
- [ ] La pestaña Dashboard no aparece para el rol vendedor.
- [ ] Crear un pedido como vendedor lo inserta en Postgres y aparece en la lista tras recargar.
- [ ] Un admin también puede levantar un pedido; se guarda con su `vendedor_id` y aparece en Pedidos.
- [ ] Pasar un pedido a `completo`/`cancelado` lo mueve a Historial y persiste en la BD.
- [ ] La búsqueda es insensible a acentos: "Avila" encuentra "Ávila" (contra Postgres).
- [ ] El Dashboard (admin) muestra total, por estado y por vendedor correctos vía el RPC.
- [ ] El admin lista los vendedores y da de alta uno (email + contraseña + nombre + rol); el usuario aparece en `auth.users` y en `vendedores` (trigger).
- [ ] Dar de alta un vendedor no cierra la sesión del admin (confirmación por email activa).
- [ ] `src/data/pedidos-repository.ts` ya no importa `src/mocks/pedidos.ts`.

## Decisiones tomadas y descartadas

- **Sí:** Tabla `vendedores` (id = `auth.users.id`, `nombre`, `rol`) como fuente de rol y nombre. Descarta guardar el rol solo en JWT (`app_metadata`), que no da nombre ni lista para el desglose.
- **Sí:** Login por email + contraseña. Descartados magic link y OTP/SMS.
- **Sí:** Búsqueda insensible a acentos en Postgres con `unaccent` + columna generada `_busqueda` + índice `pg_trgm`. El cliente reutiliza `normalizar()` para que el término coincida. Descartado filtrar en cliente.
- **Sí:** Estadísticas vía función RPC `obtener_estadisticas` (una sola llamada, `security definer`). Descartado contar en cliente.
- **Sí:** Alta de vendedores con `supabase.auth.signUp` desde la app del admin (sin service_role ni Edge Function). Requiere "Confirmar email" activo para no pisar la sesión del admin.
- **Sí:** Primer admin creado a mano en el dashboard de Supabase (bootstrap de una vez).
- **Sí:** Trigger `handle_new_user` que crea la fila en `vendedores` (rol `vendedor` por defecto) al registrarse; la promoción a admin es manual.
- **Sí:** Reemplazo total del mock; `src/mocks/pedidos.ts` se conserva solo como referencia de seed. Descartado un flag `USE_MOCK`.
- **Sí:** Header con solo logout. Descartado mostrar nombre/rol y mantener un switch dev.
- **Sí:** `usuarioActual` sigue siendo `null` para admin (se usa solo para filtrar listas), para no tocar la lógica de filtros de `index.tsx`/`historial.tsx`. El admin **sí** puede levantar pedidos: se guardan a su nombre (`vendedor_id = auth.uid()`, su propia fila de `vendedores`).
- **No:** Offline (SQLite/NetInfo/desalojo) y Storage (fotos), que van en specs separados.
- **No:** Crear/editar comentarios (siguen en solo lectura).
- **No:** Gestión completa de usuarios (editar/ban) ni Edge Functions.

## Riesgos

| Riesgo                                                                                  | Mitigación                                                                                         |
| :-------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------- |
| RLS mal calibrada deja ver pedidos ajenos a un vendedor                                 | Probar con dos usuarios reales (vendedor y admin) y verificar visibilidad cruzada.                 |
| `unaccent` no es inmutable y rompe el índice/generación                                 | Usar el wrapper `f_unaccent` inmutable (y cualificar el esquema donde quedó la extensión).         |
| El término de búsqueda no coincide si el cliente no normaliza igual                     | Reutilizar `normalizar()` existente (lower + sin acentos).                                         |
| Si "Confirmar email" está desactivado, el `signUp` del admin pisa su sesión             | Verificar el ajuste del proyecto antes; documentar como prerequisito.                              |
| La purga de `pg_cron` borra definitivamente pedidos (corre como superuser y salta RLS)  | Aceptado: es la regla de 21 días del README.                                                       |
| `@supabase/supabase-js` en RN sin polyfill de URL/adapter de storage no persiste sesión | Incluir `react-native-url-polyfill` y `@react-native-async-storage/async-storage` desde el paso 1. |

## Lo que **no** va en este spec

- Sincronización offline (SQLite, `NetInfo`, desalojo local).
- Fotos reales (cámara y Storage).
- Crear, editar o borrar comentarios.
- Gestión completa de usuarios (editar/ban) y Edge Functions.
- Magic link, OTP/SMS y SSO.
- Cobranza/abonos y geolocalización.

Cada uno, si se implementa, va en su propio spec.
