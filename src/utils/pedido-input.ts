import type { NuevoPedidoInput, Pedido } from '@/types/pedido';

/** Extrae solo los campos editables del pedido para inicializar el formulario. */
export function pedidoAInput(pedido: Pedido): NuevoPedidoInput {
  return {
    nombre: pedido.nombre,
    apellidos: pedido.apellidos,
    telefono: pedido.telefono,
    calle: pedido.calle,
    colonia: pedido.colonia,
    numeroCasa: pedido.numeroCasa,
    observaciones: pedido.observaciones,
    tipoPago: pedido.tipoPago,
    articulo: pedido.articulo,
    fechaEntrega: pedido.fechaEntrega,
    estado: pedido.estado,
    fotoDomicilio: pedido.fotoDomicilio,
  };
}

/** `true` si los campos editables de ambos pedidos coinciden. */
export function mismosDatos(a: NuevoPedidoInput, b: NuevoPedidoInput): boolean {
  return (Object.keys(a) as (keyof NuevoPedidoInput)[]).every(
    (campo) => a[campo] === b[campo],
  );
}
