import * as Location from "expo-location";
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
  lat: null,
  lng: null,
  observaciones: "",
  tipoPago: "credito",
  articulo: "",
  fechaEntrega: diasDesdeHoy(1),
  estado: "pendiente",
  fotos: [],
};

/**
 * Estado y validación de un formulario de pedido. Compartido por las pantallas
 * de crear y editar para que ambas apliquen las mismas reglas.
 */
export function usePedidoForm(inicial: NuevoPedidoInput = PEDIDO_VACIO) {
  const [valor, setValor] = useState<NuevoPedidoInput>(inicial);
  const [errores, setErrores] = useState<ErroresPedido>({});
  const [tocado, setTocado] = useState(false);
  const [capturandoUbicacion, setCapturandoUbicacion] = useState(false);
  const [errorUbicacion, setErrorUbicacion] = useState<string | null>(null);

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
    setErrorUbicacion(null);
    setCapturandoUbicacion(false);
  }, []);

  /** Captura la ubicación actual del dispositivo y la guarda en el pedido. */
  const capturarUbicacion = useCallback(async () => {
    setErrorUbicacion(null);
    setCapturandoUbicacion(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setErrorUbicacion(
          "Se necesita permiso de ubicación para capturar las coordenadas.",
        );
        return;
      }

      const posicion = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      setValor((actual) => ({
        ...actual,
        lat: posicion.coords.latitude,
        lng: posicion.coords.longitude,
      }));
      setTocado(true);
    } catch {
      setErrorUbicacion("No se pudo obtener la ubicación. Intenta de nuevo.");
    } finally {
      setCapturandoUbicacion(false);
    }
  }, []);

  /** Quita las coordenadas capturadas del pedido. */
  const quitarUbicacion = useCallback(() => {
    setErrorUbicacion(null);
    setValor((actual) => ({ ...actual, lat: null, lng: null }));
    setTocado(true);
  }, []);

  return {
    valor,
    errores,
    tocado,
    cambiar,
    validar,
    cargar,
    capturarUbicacion,
    quitarUbicacion,
    capturandoUbicacion,
    errorUbicacion,
  };
}
