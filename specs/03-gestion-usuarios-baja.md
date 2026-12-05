# SPEC 03 — Gestión de usuarios: tab propia, detalle y baja lógica

> **Estado:** Aprobado
> **Depende de:** SPEC 02
> **Fecha:** 2026-12-04
> **Objetivo:** Convertir la administración de usuarios en una tab propia con listado, detalle de cada usuario y baja lógica reversible, bloqueando el login de los usuarios dados de baja.

## Por qué existe este spec

Hoy `src/app/admin/usuarios.tsx` es una pantalla de Stack que se abre desde un botón del header de las tabs. Mezcla el formulario de alta con el listado, los items no son presionables y no existe forma de consultar el detalle de un usuario ni de darlo de baja.

La tabla `public.vendedores` solo guarda `id`, `nombre`, `rol` y `creado_en`: no tiene email ni estado. El email vive únicamente en `auth.users`, que no es accesible con la anon key. Este spec resuelve las tres cosas a la vez (tab, detalle y baja) porque comparten el mismo modelo de datos.

## Alcance

**Dentro:**

- Columnas `email`, `activo` y `baja_en` en `public.vendedores`, con backfill de `email` desde `auth.users` y trigger `handle_new_user` actualizado.
- RPC `dar_de_baja_vendedor(p_id)` y `reactivar_vendedor(p_id)`, `security definer`, con guard de admin y de auto-baja.
- Policy `vendedores_select` endurecida a `id = auth.uid() or es_admin()` para no exponer emails a cualquier autenticado.
- `PerfilUsuario` y `VendedorListado` extendidos; `listarVendedores`, `obtenerVendedor`, `darDeBajaVendedor` y `reactivarVendedor` en `src/data/vendedores-repository.ts`.
- Bloqueo de login para usuarios con `activo = false` en `src/hooks/use-auth.tsx`.
- Tab **Usuarios** en `src/app/(tabs)/usuarios.tsx`, visible solo para admin, con búsqueda y badge de estado.
- Pantalla de alta `src/app/admin/usuario/nuevo.tsx` (formulario movido desde `admin/usuarios.tsx`).
- Pantalla de detalle `src/app/admin/usuario/[id].tsx` con la información del usuario y las acciones de baja/reactivación.
- Eliminación de `src/app/admin/usuarios.tsx` y del botón "Usuarios" del header de las tabs.
- Actualización de `AGENTS.md` y `README.md`.

**Fuera de alcance (para specs futuros):**

- Eliminación definitiva del usuario (`deleteUser`/ban de Auth con `service_role` o Edge Function).
- Edición de `nombre` o `rol` desde el detalle; el detalle solo da de baja y reactiva.
- Envío de correos o notificaciones al dar de baja.
- Historial o auditoría de cambios de estado de usuarios.
- Paginación o búsqueda server-side (el listado se filtra en cliente).
- Offline-first, fotos, geolocalización y el resto del roadmap.
- Tests automatizados (el repo no tiene infraestructura de test).

## Modelo de datos

### SQL (Postgres, aplicado vía MCP)

```sql
-- Columnas nuevas
alter table public.vendedores
  add column email text,
  add column activo boolean not null default true,
  add column baja_en timestamptz;

-- Backfill del email para filas existentes
update public.vendedores v
set email = u.email
from auth.users u
where v.id = u.id and v.email is null;

-- Trigger de alta: guarda también el email
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.vendedores (id, nombre, rol, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nombre', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'rol', 'vendedor'),
    new.email
  );
  return new;
end;
$$;

-- Baja y reactivación (solo admin, sin auto-baja)
create or replace function public.dar_de_baja_vendedor(p_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not public.es_admin() then
    raise exception 'No autorizado';
  end if;
  if p_id = auth.uid() then
    raise exception 'No puedes darte de baja a ti mismo';
  end if;
  update public.vendedores set activo = false, baja_en = now() where id = p_id;
end;
$$;

create or replace function public.reactivar_vendedor(p_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not public.es_admin() then
    raise exception 'No autorizado';
  end if;
  update public.vendedores set activo = true, baja_en = null where id = p_id;
end;
$$;

-- RLS: solo el propio usuario o un admin leen filas de vendedores
drop policy if exists "vendedores_select" on public.vendedores;
create policy "vendedores_select" on public.vendedores
  for select to authenticated
  using (id = auth.uid() or public.es_admin());
```

Notas:

- `es_admin()` y `auth.uid()` funcionan dentro de las funciones `security definer`, así que el guard no depende de RLS.
- `reactivar_vendedor` limpia `baja_en`, de modo que una fila activa nunca queda con fecha de baja.
- El backfill es idempotente (`and v.email is null`), así que puede repetirse sin efecto.

### TypeScript

```ts
// src/types/pedido.ts
export type PerfilUsuario = {
  id: string; // = auth.users.id (UUID)
  nombre: string;
  rol: RolUsuario;
  activo: boolean;
};
```

```ts
// src/data/vendedores-repository.ts
export type VendedorListado = {
  id: string;
  nombre: string;
  email: string | null;
  rol: RolUsuario;
  activo: boolean;
  creadoEn: string; // ISO 8601
  bajaEn: string | null; // ISO 8601
};

export function listarVendedores(): Promise<VendedorListado[]>;
export function obtenerVendedor(id: string): Promise<VendedorListado | null>;
export function crearVendedor(
  email: string,
  password: string,
  nombre: string,
  rol: RolUsuario,
): Promise<void>;
export function darDeBajaVendedor(id: string): Promise<void>;
export function reactivarVendedor(id: string): Promise<void>;
```

Convenciones de mapeo (`snake_case` → `camelCase`): `email` → `email`, `activo` → `activo`, `creado_en` → `creadoEn`, `baja_en` → `bajaEn`.

La búsqueda del listado se hace en cliente reutilizando `normalizar()` sobre `nombre` y `email`; el dataset de usuarios es pequeño.

## Plan de implementación

1. **Migración en Supabase.** Aplicar el SQL de arriba vía MCP. Verificar con `execute_sql`: las columnas `email`, `activo` y `baja_en` existen; las filas actuales tienen `email` no nulo; `dar_de_baja_vendedor` y `reactivar_vendedor` aparecen en `pg_proc`. La app actual sigue funcionando sin cambios.
2. **Tipos y repositorio.** Añadir `activo` a `PerfilUsuario`; extender `VendedorListado`; actualizar `listarVendedores` y añadir `obtenerVendedor`, `darDeBajaVendedor` y `reactivarVendedor`. Verificar: `npx tsc --noEmit` limpio.
3. **Bloqueo de login.** En `use-auth.tsx`, `cargarPerfil` selecciona `activo`. En `iniciarSesion`, si el perfil cargado tiene `activo = false`, llamar a `signOut()` y devolver "Tu cuenta fue dada de baja. Contacta al administrador." En el loader de sesión (`getSession` y `onAuthStateChange`), hacer `signOut()` si el perfil está inactivo. Verificar: poner `activo = false` por SQL a un usuario de prueba e intentar login; recibe el mensaje y no entra.
4. **Tab Usuarios (listado).** Crear `src/app/(tabs)/usuarios.tsx` con guard de admin, `SearchBar` (filtro por nombre/email en cliente), badge **Activo**/**Baja** y filas presionables a `/admin/usuario/[id]`. Registrar `Tabs.Screen name="usuarios"` en `(tabs)/_layout.tsx` con `href` solo para admin. Quitar el botón "Usuarios" del `headerRight` (queda solo "Salir"). Verificar: el admin ve la tab; el vendedor no; la búsqueda y el badge funcionan.
5. **Alta en pantalla aparte.** Crear `src/app/admin/usuario/nuevo.tsx` moviendo el formulario de `admin/usuarios.tsx` (nombre, correo, contraseña, rol) con `router.back()` al terminar. Registrar la ruta en el Stack raíz. Conectar el FAB "+" de la tab a esa pantalla y refrescar el listado con `useFocusEffect`. Verificar: el alta crea el usuario y aparece en la lista al volver.
6. **Detalle y baja/reactivación.** Crear `src/app/admin/usuario/[id].tsx` con nombre, email, rol, fecha de alta y estado. Botón **Dar de baja** (danger, con modal de confirmación) o **Reactivar** según `activo`. Ocultar **Dar de baja** cuando el usuario es el propio admin. Registrar la ruta en el Stack raíz. Eliminar `src/app/admin/usuarios.tsx` y su `Stack.Screen`. Verificar: dar de baja deja la fila en **Baja**, reactivar la restaura, y el admin no puede darse de baja a sí mismo.
7. **Documentación y cierre.** Actualizar `AGENTS.md` (tab Usuarios, detalle, baja/reactivación, columnas nuevas, bloqueo de login) y `README.md` (estado actual de la gestión de usuarios). Verificar: `npx tsc --noEmit` y `npm run lint` limpios.

## Criterios de aceptación

- [ ] `npx tsc --noEmit` termina sin errores.
- [ ] `npm run lint` termina sin errores.
- [ ] La tab **Usuarios** aparece para el rol `admin` y no existe para el rol `vendedor`.
- [ ] El header de las tabs ya no muestra el botón "Usuarios"; solo queda "Salir".
- [ ] El listado muestra nombre, email, rol y badge de estado (**Activo**/**Baja**).
- [ ] La búsqueda filtra el listado por nombre o email sin acentos.
- [ ] Tocar una fila abre `/admin/usuario/[id]` con nombre, email, rol, fecha de alta y estado.
- [ ] **Dar de baja** pide confirmación, pone `activo = false` y la fila pasa a **Baja**.
- [ ] **Reactivar** pone `activo = true`, limpia `baja_en` y la fila vuelve a **Activo**.
- [ ] El admin no puede darse de baja a sí mismo: el botón no aparece y el RPC lo rechaza.
- [ ] Un usuario dado de baja no puede iniciar sesión y recibe el mensaje de baja.
- [ ] Una sesión abierta de un usuario dado de baja se cierra al recargar el perfil.
- [ ] El alta de usuario vive en su propia pantalla y, al terminar, la lista se refresca.
- [ ] La migración deja `email`, `activo` y `baja_en` en `vendedores` con el email backfilleado.
- [ ] `AGENTS.md` y `README.md` describen la tab Usuarios, el detalle y la baja lógica.

## Decisiones tomadas y descartadas

- **Sí:** baja lógica reversible con `activo` + `baja_en`. El usuario eligió "desactivar" frente a eliminar; conserva pedidos e historial.
- **No:** borrado definitivo (`deleteUser`/ban de Auth). Requiere `service_role` o Edge Function, es irreversible y borra en cascada los pedidos.
- **Sí:** guardar `email` en `vendedores` con backfill desde `auth.users`. `auth.users` no es accesible con la anon key, así que es la única forma de mostrar el correo en el detalle.
- **Sí:** bloquear el login de usuarios inactivos. Es lo coherente con "dar de baja"; se valida tanto en el login como en el loader de sesión.
- **Sí:** RPC `security definer` con guard de admin y de auto-baja. Reduce la superficie de escritura y evita que el cliente actualice columnas arbitrarias de `vendedores`.
- **Sí:** endurecer `vendedores_select` a `id = auth.uid() or es_admin()`. Evita que un vendedor liste y lea emails ajenos; su propio perfil sigue disponible.
- **Sí:** Usuarios como tab con `href: null` para vendedor. Mismo patrón que Dashboard; reemplaza el botón del header.
- **Sí:** alta en pantalla aparte. Deja la tab como listado limpio y sigue el patrón de `pedido/nuevo`.
- **Sí:** detalle como pantalla de Stack con `id` por ruta. Reutiliza el patrón de `pedido/[id]` y permite volver a la tab.
- **No:** editar nombre o rol desde el detalle. Queda en otro spec para mantener este acotado.
- **No:** búsqueda o paginación server-side. El volumen de usuarios es bajo y el filtro en cliente es suficiente.

## Riesgos

| Riesgo                                                        | Mitigación                                                                                      |
| :------------------------------------------------------------ | :---------------------------------------------------------------------------------------------- |
| Una sesión ya abierta sigue activa tras la baja               | El loader de sesión consulta `activo` y hace `signOut()` si el perfil está inactivo.            |
| El admin se da de baja a sí mismo y deja el sistema sin admin | Guard en `dar_de_baja_vendedor` + botón oculto en el detalle para el propio usuario.            |
| `vendedores_select` con `using (true)` filtrado por anon      | La policy queda limitada a `id = auth.uid() or es_admin()`; `es_admin()` es `security definer`. |
| El backfill de `email` no cubre nuevas altas                  | El trigger `handle_new_user` inserta `new.email`; las altas nuevas quedan completas.            |
| La migración con backfill falla a medias                      | El backfill es idempotente y el paso 1 se verifica con `execute_sql` antes de tocar el cliente. |

## Lo que **no** va en este spec

- Eliminación definitiva de usuarios y ban de Auth.
- Edición de nombre o rol desde el detalle.
- Auditoría o historial de bajas.
- Correos o notificaciones de baja.
- Paginación o búsqueda server-side.
- Offline-first, fotos y geolocalización.
- Tests automatizados.

Cada uno, si se implementa, va en su propio spec.
