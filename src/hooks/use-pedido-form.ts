import { useCallback, useState } from "react";

import type { NuevoPedidoInput } from "@/types/pedido";
import { diasDesdeHoy } from "@/utils/fecha";
import { validarPedido, type ErroresPedido } from "@/utils/validar-pedido";

export type CambiarCampo = <K extends keyof NuevoPedidoInput>(
  campo: K,
  valor: NuevoPedidoInput[K],
) => void;

// Valores iniciales de un pedido nuevo; la entrega se propone para mañana.
export const PEDIDO_VACIO: NuevoPedidoInput = {
  nombre: "",
  apellidos: "",
  telefono: "",
  calle: "",
  colonia: "",
  numeroCasa: "",
  observaciones: "",
  tipoPago: "credito",
  articulo: "",
  fechaEntrega: diasDesdeHoy(1),
  estado: "pendiente",
  fotoDomicilio: null,
};

/**
 * Estado y validación de un formulario de pedido. Compartido por las pantallas
 * de crear y editar para que ambas apliquen las mismas reglas.
 */
export function usePedidoForm(inicial: NuevoPedidoInput = PEDIDO_VACIO) {
  const [valor, setValor] = useState<NuevoPedidoInput>(inicial);
  const [errores, setErrores] = useState<ErroresPedido>({});
  const [tocado, setTocado] = useState(false);

  const cambiar = useCallback<CambiarCampo>((campo, nuevoValor) => {
    setValor((actual) => ({ ...actual, [campo]: nuevoValor }));
    setErrores((actuales) => {
      if (!actuales[campo]) {
        return actuales;
      }

      const siguientes = { ...actuales };
      delete siguientes[campo];
      return siguientes;
    });
    setTocado(true);
  }, []);

  /** Valida todos los campos; devuelve `true` si no hay errores. */
  const validar = useCallback(() => {
    const encontrados = validarPedido(valor);
    setErrores(encontrados);
    return Object.keys(encontrados).length === 0;
  }, [valor]);

  /** Reemplaza el formulario con otro pedido (p. ej. al cargar la edición). */
  const cargar = useCallback((siguiente: NuevoPedidoInput) => {
    setValor(siguiente);
    setErrores({});
    setTocado(false);
  }, []);

  return { valor, errores, tocado, cambiar, validar, cargar };
}
