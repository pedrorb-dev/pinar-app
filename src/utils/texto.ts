const ACENTOS: Record<string, string> = {
  á: 'a',
  é: 'e',
  í: 'i',
  ó: 'o',
  ú: 'u',
  ü: 'u',
  ñ: 'n',
};

/**
 * Normaliza texto para búsquedas: minúsculas, sin acentos y sin espacios en
 * los extremos. Se usa tanto contra la columna `_busqueda` de Postgres como
 * sobre la caché local para que ambos filtros coincidan.
 */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/[áéíóúüñ]/g, (letra) => ACENTOS[letra] ?? letra)
    .trim();
}
