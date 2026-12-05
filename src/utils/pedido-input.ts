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
    lat: pedido.lat,
    lng: pedido.lng,
    observaciones: pedido.observaciones,
    tipoPago: pedido.tipoPago,
    articulo: pedido.articulo,
    fechaEntrega: pedido.fechaEntrega,
    estado: pedido.estado,
    fotos: pedido.fotos.map((foto) => foto.url),
  };
}

/** `true` si los campos editables de ambos pedidos coinciden. */
export function mismosDatos(a: NuevoPedidoInput, b: NuevoPedidoInput): boolean {
  return (Object.keys(a) as (keyof NuevoPedidoInput)[]).every((campo) => {
    const valorA = a[campo];
    const valorB = b[campo];

    if (Array.isArray(valorA) && Array.isArray(valorB)) {
      return (
        valorA.length === valorB.length &&
        valorA.every((elemento, indice) => elemento === valorB[indice])
      );
    }

    return valorA === valorB;
  });
}
