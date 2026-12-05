export type EstadoPedido = 'pendiente' | 'atrasado' | 'completo' | 'cancelado';

export type TipoPago = 'credito' | 'contado';

export type EstadoSincronizacion = 'pendiente' | 'modificado' | 'sincronizado';

export type RolUsuario = 'vendedor' | 'admin';

export type Vendedor = {
  id: string;
  nombre: string;
};

// Perfil del usuario autenticado (fila de `vendedores`).
export type PerfilUsuario = {
  id: string; // = auth.users.id (UUID)
  nombre: string;
  rol: RolUsuario;
  activo: boolean;
};

export type ComentarioPedido = {
  id: string;
  autorId: string; // = pedido_comentarios.autor_id
  autor: string;
  texto: string;
  creadoEn: string; // ISO 8601
};

export type FotoPedido = {
  id: string;
  url: string;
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
  lat: number | null;
  lng: number | null;
  observaciones: string;
  tipoPago: TipoPago;
  articulo: string;
  fechaEntrega: string; // YYYY-MM-DD
  estado: EstadoPedido;
  fotos: FotoPedido[];
  comentarios: ComentarioPedido[];
  creadoEn: string;
  actualizadoEn: string;
  /** `true` si la fila local tiene algo pendiente de subir a Supabase. */
  pendienteSync?: boolean;
};

// Campos que el formulario produce; el resto lo pone el repositorio.
// `fotos` en el input son URIs locales (aún sin subir) o URLs remotas.
export type NuevoPedidoInput = Omit<
  Pedido,
  | 'id'
  | 'vendedorId'
  | 'vendedorNombre'
  | 'comentarios'
  | 'creadoEn'
  | 'actualizadoEn'
  | 'fotos'
> & {
  fotos: string[];
};
