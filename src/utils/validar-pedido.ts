import type { EstadoPedido, NuevoPedidoInput, TipoPago } from '@/types/pedido';
import { esFechaValida } from '@/utils/fecha';

export type ErroresPedido = Partial<Record<keyof NuevoPedidoInput, string>>;

const ESTADOS: readonly EstadoPedido[] = ['pendiente', 'atrasado', 'completo', 'cancelado'];

const TIPOS_PAGO: readonly TipoPago[] = ['credito', 'contado'];

function estaVacio(valor: string): boolean {
  return valor.trim().length === 0;
}

/** Valida el formulario de pedido. Devuelve un mensaje por campo inválido. */
export function validarPedido(input: NuevoPedidoInput): ErroresPedido {
  const errores: ErroresPedido = {};

  if (input.nombre.trim().length < 2) {
    errores.nombre = 'El nombre debe tener al menos 2 caracteres.';
  }

  if (input.apellidos.trim().length < 2) {
    errores.apellidos = 'Los apellidos deben tener al menos 2 caracteres.';
  }

  if (!/^\d{10}$/.test(input.telefono.trim())) {
    errores.telefono = 'El teléfono debe tener exactamente 10 dígitos.';
  }

  if (estaVacio(input.calle)) {
    errores.calle = 'Escribe la calle.';
  }

  if (estaVacio(input.colonia)) {
    errores.colonia = 'Escribe la colonia.';
  }

  if (estaVacio(input.numeroCasa)) {
    errores.numeroCasa = 'Escribe el número de casa.';
  }

  if (estaVacio(input.observaciones)) {
    errores.observaciones = 'Escribe el horario en que se encuentra el cliente.';
  }

  if (estaVacio(input.articulo)) {
    errores.articulo = 'Describe el artículo solicitado.';
  }

  if (!TIPOS_PAGO.includes(input.tipoPago)) {
    errores.tipoPago = 'Elige crédito o contado.';
  }

  if (!esFechaValida(input.fechaEntrega)) {
    errores.fechaEntrega = 'Usa una fecha válida con formato AAAA-MM-DD.';
  }

  if (!ESTADOS.includes(input.estado)) {
    errores.estado = 'Elige un estado válido.';
  }

  return errores;
}
