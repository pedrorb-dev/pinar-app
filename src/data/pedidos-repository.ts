import { PEDIDOS_MOCK, VENDEDORES } from "@/mocks/pedidos";
import type {
  EstadoPedido,
  NuevoPedidoInput,
  Pedido,
  Vendedor,
} from "@/types/pedido";
import { diasDesdeHoy, hoy } from "@/utils/fecha";

export type FiltroFechas = "hoy" | "semana" | "todas";

export type FiltrosPedidos = {
  busqueda?: string;
  /** Compara contra `fechaEntrega`. `semana` = hoy … hoy+6. */
  fechas?: FiltroFechas;
  /** `undefined` = todos los vendedores (admin). */
  vendedorId?: string;
  /** `false` = activos (`pendiente`/`atrasado`); `true` = `completo`/`cancelado`. */
  historial?: boolean;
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
  /** Pedidos levantados en total. */
  total: number;
  porEstado: Record<EstadoPedido, number>;
  porVendedor: VendedorStats[];
};

export const RETARDO_MOCK_MS = 400;

export const SIMULAR_ERROR = false;

const ESTADOS_ACTIVOS: readonly EstadoPedido[] = ["pendiente", "atrasado"];
const ESTADOS_HISTORIAL: readonly EstadoPedido[] = ["completo", "cancelado"];

const ACENTOS: Record<string, string> = {
  á: "a",
  é: "e",
  í: "i",
  ó: "o",
  ú: "u",
  ü: "u",
  ñ: "n",
};

/**
 * Estado en memoria del "backend" mock. Se reinicia al recargar el bundle,
 * que es lo esperado en esta fase sin persistencia.
 */
let pedidos: Pedido[] = PEDIDOS_MOCK.map((pedido) => ({
  ...pedido,
  comentarios: [...pedido.comentarios],
}));

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/[áéíóúüñ]/g, (letra) => ACENTOS[letra] ?? letra)
    .trim();
}

function esperar<T>(resultado: () => T): Promise<T> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (SIMULAR_ERROR) {
        reject(
          new Error("No se pudieron cargar los datos. Revisa tu conexión."),
        );
        return;
      }

      try {
        resolve(resultado());
      } catch (error) {
        reject(error);
      }
    }, RETARDO_MOCK_MS);
  });
}

function coincideBusqueda(pedido: Pedido, busqueda?: string): boolean {
  const termino = normalizar(busqueda ?? "");
  if (!termino) {
    return true;
  }

  return [
    pedido.nombre,
    pedido.apellidos,
    pedido.telefono,
    pedido.colonia,
  ].some((campo) => normalizar(campo).includes(termino));
}

function coincideFecha(fechaEntrega: string, fechas?: FiltroFechas): boolean {
  if (!fechas || fechas === "todas") {
    return true;
  }

  if (fechas === "hoy") {
    return fechaEntrega === hoy();
  }

  // `semana`: próximos 7 días, hoy incluido.
  return fechaEntrega >= hoy() && fechaEntrega <= diasDesdeHoy(6);
}

function siguienteId(): string {
  const ultimo = pedidos.reduce((max, pedido) => {
    const numero = Number(pedido.id.replace(/\D/g, ""));
    return Number.isFinite(numero) ? Math.max(max, numero) : max;
  }, 0);

  return `ped-${String(ultimo + 1).padStart(3, "0")}`;
}

function buscarPedido(id: string): Pedido {
  const pedido = pedidos.find((candidato) => candidato.id === id);
  if (!pedido) {
    throw new Error(`No existe el pedido ${id}.`);
  }

  return pedido;
}

function contarEstados(pedidos: Pedido[]): Record<EstadoPedido, number> {
  const porEstado: Record<EstadoPedido, number> = {
    pendiente: 0,
    atrasado: 0,
    completo: 0,
    cancelado: 0,
  };

  for (const pedido of pedidos) {
    porEstado[pedido.estado] += 1;
  }

  return porEstado;
}

/** Lista pedidos aplicando búsqueda, fecha, vendedor y ciclo de vida. */
export function listarPedidos(filtros: FiltrosPedidos = {}): Promise<Pedido[]> {
  return esperar(() =>
    pedidos
      .filter((pedido) => {
        if (filtros.historial === undefined) {
          return true;
        }

        const estados = filtros.historial ? ESTADOS_HISTORIAL : ESTADOS_ACTIVOS;
        return estados.includes(pedido.estado);
      })
      .filter((pedido) =>
        filtros.vendedorId ? pedido.vendedorId === filtros.vendedorId : true,
      )
      .filter((pedido) => coincideBusqueda(pedido, filtros.busqueda))
      .filter((pedido) => coincideFecha(pedido.fechaEntrega, filtros.fechas))
      .sort((a, b) => a.fechaEntrega.localeCompare(b.fechaEntrega)),
  );
}

/** Devuelve el pedido indicado o `null` si no existe. */
export function obtenerPedido(id: string): Promise<Pedido | null> {
  return esperar(() => pedidos.find((pedido) => pedido.id === id) ?? null);
}

/** Crea un pedido para el vendedor indicado y lo deja al inicio de la lista. */
export function crearPedido(
  input: NuevoPedidoInput,
  vendedor: Vendedor,
): Promise<Pedido> {
  return esperar(() => {
    const ahora = new Date().toISOString();
    const nuevo: Pedido = {
      ...input,
      id: siguienteId(),
      vendedorId: vendedor.id,
      vendedorNombre: vendedor.nombre,
      comentarios: [],
      creadoEn: ahora,
      actualizadoEn: ahora,
    };

    pedidos = [nuevo, ...pedidos];
    return nuevo;
  });
}

/** Actualiza los campos editables de un pedido existente. */
export function actualizarPedido(
  id: string,
  input: NuevoPedidoInput,
): Promise<Pedido> {
  return esperar(() => {
    const actual = buscarPedido(id);
    const actualizado: Pedido = {
      ...actual,
      ...input,
      actualizadoEn: new Date().toISOString(),
    };

    pedidos = pedidos.map((pedido) =>
      pedido.id === id ? actualizado : pedido,
    );
    return actualizado;
  });
}

/** Cambia solo el estado de un pedido. */
export function cambiarEstado(
  id: string,
  estado: EstadoPedido,
): Promise<Pedido> {
  return esperar(() => {
    const actual = buscarPedido(id);
    const actualizado: Pedido = {
      ...actual,
      estado,
      actualizadoEn: new Date().toISOString(),
    };

    pedidos = pedidos.map((pedido) =>
      pedido.id === id ? actualizado : pedido,
    );
    return actualizado;
  });
}

/** Estadísticas globales o de un solo vendedor para el Dashboard. */
export function obtenerEstadisticas(
  vendedorId?: string,
): Promise<DashboardStats> {
  return esperar(() => {
    const delAlcance = vendedorId
      ? pedidos.filter((pedido) => pedido.vendedorId === vendedorId)
      : pedidos;

    const porVendedor: VendedorStats[] = VENDEDORES.filter(
      (vendedor) => !vendedorId || vendedor.id === vendedorId,
    ).map((vendedor) => {
      const propios = pedidos.filter(
        (pedido) => pedido.vendedorId === vendedor.id,
      );
      const estados = contarEstados(propios);

      return {
        vendedorId: vendedor.id,
        vendedorNombre: vendedor.nombre,
        total: propios.length,
        pendientes: estados.pendiente,
        atrasados: estados.atrasado,
        completos: estados.completo,
        cancelados: estados.cancelado,
      };
    });

    return {
      total: delAlcance.length,
      porEstado: contarEstados(delAlcance),
      porVendedor,
    };
  });
}
