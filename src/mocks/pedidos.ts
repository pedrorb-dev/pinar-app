import type {
  ComentarioPedido,
  EstadoPedido,
  Pedido,
  TipoPago,
  Vendedor,
} from '@/types/pedido';
import { diasDesdeHoy } from '@/utils/fecha';

/** Vendedores del dataset mock. */
export const VENDEDORES: Vendedor[] = [
  { id: 'vnd-001', nombre: 'Ana Ruiz' },
  { id: 'vnd-002', nombre: 'Luis Márquez' },
  { id: 'vnd-003', nombre: 'Sofía Hernández' },
];

/** Usuario simulado cuando el rol activo es `vendedor`. */
export const VENDEDOR_ACTUAL: Vendedor = VENDEDORES[0];

const VENDEDORES_POR_ID = Object.fromEntries(
  VENDEDORES.map((vendedor) => [vendedor.id, vendedor]),
) as Record<string, Vendedor>;

/** Timestamp ISO 8601 a `hora:minuto` de hace/desde `dias` días (en hora local). */
function iso(dias: number, hora: number, minuto = 0): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + dias);
  fecha.setHours(hora, minuto, 0, 0);
  return fecha.toISOString();
}

function comentario(
  id: string,
  autor: string,
  texto: string,
  haceDias: number,
): ComentarioPedido {
  const vendedor = VENDEDORES.find((candidato) => candidato.nombre === autor);

  return {
    id,
    autorId: vendedor?.id ?? VENDEDORES[0].id,
    autor,
    texto,
    creadoEn: iso(-haceDias, 12, 0),
  };
}

type SemillaPedido = {
  id: string;
  vendedorId: string;
  nombre: string;
  apellidos: string;
  telefono: string;
  calle: string;
  colonia: string;
  numeroCasa: string;
  observaciones: string;
  tipoPago: TipoPago;
  articulo: string;
  /** Días respecto a hoy; negativo = fecha pasada. */
  diasEntrega: number;
  estado: EstadoPedido;
  /** Días desde hoy en que se levantó el pedido. */
  creadoHaceDias: number;
  comentarios?: ComentarioPedido[];
};

function construirPedido(semilla: SemillaPedido): Pedido {
  const vendedor = VENDEDORES_POR_ID[semilla.vendedorId];

  return {
    id: semilla.id,
    vendedorId: semilla.vendedorId,
    vendedorNombre: vendedor.nombre,
    nombre: semilla.nombre,
    apellidos: semilla.apellidos,
    telefono: semilla.telefono,
    calle: semilla.calle,
    colonia: semilla.colonia,
    numeroCasa: semilla.numeroCasa,
    lat: null,
    lng: null,
    observaciones: semilla.observaciones,
    tipoPago: semilla.tipoPago,
    articulo: semilla.articulo,
    fechaEntrega: diasDesdeHoy(semilla.diasEntrega),
    estado: semilla.estado,
    fotos: [],
    comentarios: semilla.comentarios ?? [],
    creadoEn: iso(-semilla.creadoHaceDias, 9, 30),
    actualizadoEn: iso(-semilla.creadoHaceDias, 17, 0),
  };
}

/**
 * Dataset mock: 14 pedidos, 8 activos (`pendiente`/`atrasado`) y 6 de
 * historial (`completo`/`cancelado`). Las fechas son relativas a hoy para que
 * los filtros "Hoy" y "7 días" siempre tengan resultados.
 */
export const PEDIDOS_MOCK: Pedido[] = [
  // ── Activos ───────────────────────────────────────────────────────────────
  construirPedido({
    id: 'ped-001',
    vendedorId: 'vnd-001',
    nombre: 'María Fernanda',
    apellidos: 'Gómez Ríos',
    telefono: '5512345678',
    calle: 'Av. Insurgentes Sur',
    colonia: 'Del Valle Centro',
    numeroCasa: '1245',
    observaciones: '4:00 PM a 7:30 PM',
    tipoPago: 'credito',
    articulo: 'Juego de sábanas matrimonial',
    diasEntrega: 0,
    estado: 'pendiente',
    creadoHaceDias: 3,
  }),
  construirPedido({
    id: 'ped-002',
    vendedorId: 'vnd-001',
    nombre: 'José Luis',
    apellidos: 'Hernández Cruz',
    telefono: '5544332211',
    calle: 'Calle 5 de Mayo',
    colonia: 'Centro',
    numeroCasa: '32-B',
    observaciones: '9:00 AM a 2:00 PM',
    tipoPago: 'contado',
    articulo: 'Set de 6 vasos de vidrio',
    diasEntrega: 1,
    estado: 'pendiente',
    creadoHaceDias: 2,
  }),
  construirPedido({
    id: 'ped-003',
    vendedorId: 'vnd-001',
    nombre: 'Ana Karen',
    apellidos: 'Ramírez Soto',
    telefono: '5611223344',
    calle: 'Av. Universidad',
    colonia: 'Copilco Universidad',
    numeroCasa: '890',
    observaciones: '6:00 PM a 9:00 PM',
    tipoPago: 'credito',
    articulo: 'Colcha edredón queen size',
    diasEntrega: -2,
    estado: 'atrasado',
    creadoHaceDias: 9,
    comentarios: [
      comentario(
        'com-001',
        'Ana Ruiz',
        'El cliente no se encontraba en el domicilio.',
        2,
      ),
      comentario('com-002', 'Ana Ruiz', 'Se reagendó la entrega para esta semana.', 1),
    ],
  }),
  construirPedido({
    id: 'ped-004',
    vendedorId: 'vnd-002',
    nombre: 'Roberto',
    apellidos: 'Mendoza Aguilar',
    telefono: '5599887766',
    calle: 'Calle Morelos',
    colonia: 'Santa María la Ribera',
    numeroCasa: '14',
    observaciones: '10:00 AM a 1:00 PM',
    tipoPago: 'contado',
    articulo: 'Juego de ollas de acero inoxidable',
    diasEntrega: 2,
    estado: 'pendiente',
    creadoHaceDias: 1,
  }),
  construirPedido({
    id: 'ped-005',
    vendedorId: 'vnd-002',
    nombre: 'Lucía',
    apellidos: 'Torres Delgado',
    telefono: '5677889900',
    calle: 'Av. Revolución',
    colonia: 'San Pedro de los Pinos',
    numeroCasa: '2210',
    observaciones: '5:00 PM a 8:00 PM',
    tipoPago: 'credito',
    articulo: 'Cafetera eléctrica de 12 tazas',
    diasEntrega: -4,
    estado: 'atrasado',
    creadoHaceDias: 12,
  }),
  construirPedido({
    id: 'ped-006',
    vendedorId: 'vnd-003',
    nombre: 'Fernando',
    apellidos: 'Castillo Núñez',
    telefono: '5512009988',
    calle: 'Calle Pino',
    colonia: 'Roma Sur',
    numeroCasa: '77',
    observaciones: '11:00 AM a 3:00 PM',
    tipoPago: 'credito',
    articulo: 'Set de toallas de algodón de 4 piezas',
    diasEntrega: 5,
    estado: 'pendiente',
    creadoHaceDias: 1,
  }),
  construirPedido({
    id: 'ped-007',
    vendedorId: 'vnd-003',
    nombre: 'Patricia',
    apellidos: 'Vargas Lozano',
    telefono: '5644331122',
    calle: 'Av. Chapultepec',
    colonia: 'Doctores',
    numeroCasa: '455',
    observaciones: '3:00 PM a 6:00 PM',
    tipoPago: 'contado',
    articulo: 'Licuadora de 2 velocidades',
    diasEntrega: 6,
    estado: 'pendiente',
    creadoHaceDias: 0,
  }),
  construirPedido({
    id: 'ped-008',
    vendedorId: 'vnd-003',
    nombre: 'Gabriel',
    apellidos: 'Ortiz Valdez',
    telefono: '5522114433',
    calle: 'Callejón de los Rosales',
    colonia: 'Obrera',
    numeroCasa: '9-A',
    observaciones: '8:00 AM a 11:00 AM',
    tipoPago: 'credito',
    articulo: 'Plancha de ropa con vapor',
    diasEntrega: -9,
    estado: 'atrasado',
    creadoHaceDias: 18,
  }),

  // ── Historial ─────────────────────────────────────────────────────────────
  construirPedido({
    id: 'ped-009',
    vendedorId: 'vnd-001',
    nombre: 'Sofía',
    apellidos: 'Martínez Pérez',
    telefono: '5555667788',
    calle: 'Av. Coyoacán',
    colonia: 'Del Carmen',
    numeroCasa: '310',
    observaciones: '1:00 PM a 5:00 PM',
    tipoPago: 'contado',
    articulo: 'Juego de sábanas individual',
    diasEntrega: 0,
    estado: 'completo',
    creadoHaceDias: 6,
    comentarios: [
      comentario('com-003', 'Ana Ruiz', 'Entregado completo. El cliente pidió factura.', 0),
    ],
  }),
  construirPedido({
    id: 'ped-010',
    vendedorId: 'vnd-002',
    nombre: 'Ricardo',
    apellidos: 'Estrada Flores',
    telefono: '5533445566',
    calle: 'Calle Tonalá',
    colonia: 'Hipódromo Condesa',
    numeroCasa: '58',
    observaciones: '4:00 PM a 7:00 PM',
    tipoPago: 'credito',
    articulo: 'Vajilla de cerámica de 12 piezas',
    diasEntrega: -3,
    estado: 'completo',
    creadoHaceDias: 10,
  }),
  construirPedido({
    id: 'ped-011',
    vendedorId: 'vnd-003',
    nombre: 'Verónica',
    apellidos: 'Salazar Reyes',
    telefono: '5588776655',
    calle: 'Av. Patriotismo',
    colonia: 'San Pedro de los Pinos',
    numeroCasa: '1120',
    observaciones: '9:00 AM a 12:00 PM',
    tipoPago: 'contado',
    articulo: 'Par de almohadas viscoelásticas',
    diasEntrega: 2,
    estado: 'completo',
    creadoHaceDias: 5,
  }),
  construirPedido({
    id: 'ped-012',
    vendedorId: 'vnd-001',
    nombre: 'Miguel Ángel',
    apellidos: 'Paredes Muñoz',
    telefono: '5612334455',
    calle: 'Calle Xola',
    colonia: 'Narvarte Poniente',
    numeroCasa: '640',
    observaciones: '6:00 PM a 9:00 PM',
    tipoPago: 'credito',
    articulo: 'Freidora de aire de 5 litros',
    diasEntrega: -1,
    estado: 'cancelado',
    creadoHaceDias: 8,
  }),
  construirPedido({
    id: 'ped-013',
    vendedorId: 'vnd-002',
    nombre: 'Daniela',
    apellidos: 'Ibarra Cárdenas',
    telefono: '5566778899',
    calle: 'Av. Diagonal San Antonio',
    colonia: 'Narvarte Oriente',
    numeroCasa: '1033',
    observaciones: '10:00 AM a 2:00 PM',
    tipoPago: 'contado',
    articulo: 'Batidora de mano',
    diasEntrega: -14,
    estado: 'cancelado',
    creadoHaceDias: 22,
  }),
  construirPedido({
    id: 'ped-014',
    vendedorId: 'vnd-003',
    nombre: 'Héctor',
    apellidos: 'Ramón Jiménez',
    telefono: '5599001122',
    calle: 'Calle Mier y Pesado',
    colonia: 'Del Valle Norte',
    numeroCasa: '218',
    observaciones: '4:00 PM a 8:00 PM',
    tipoPago: 'credito',
    articulo: 'Set de cuchillos de cocina',
    diasEntrega: 3,
    estado: 'cancelado',
    creadoHaceDias: 2,
  }),
];
