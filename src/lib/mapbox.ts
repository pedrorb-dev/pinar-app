import { Platform } from 'react-native';

/** Token público de Mapbox (se define en `.env`, nunca uno `sk.…`). */
export const MAPBOX_TOKEN =
  process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN ?? '';

let configurado = false;

/**
 * Inicializa el token de Mapbox una sola vez al arrancar la app.
 *
 * El SDK `@rnmapbox/maps` es nativo: se carga con `require` diferido y se omite
 * en web/SSR, donde no debe evaluarse. Si falta el token, el mapa mostrará un
 * error claro en su pantalla sin romper el arranque.
 */
export function configurarMapbox(): void {
  if (configurado) {
    return;
  }
  configurado = true;

  if (!MAPBOX_TOKEN) {
    console.warn(
      'Falta EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN; el mapa no estará disponible.',
    );
    return;
  }

  if (Platform.OS === 'web') {
    return;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Mapbox = require('@rnmapbox/maps').default as {
      setAccessToken: (token: string | null) => unknown;
    };
    Mapbox.setAccessToken(MAPBOX_TOKEN);
  } catch {
    // En Expo Go (o cualquier build sin el módulo nativo) `require` lanza.
    // No rompemos el arranque: la pantalla del mapa mostrará un aviso.
    console.warn(
      '@rnmapbox/maps no está disponible (¿Expo Go?); el mapa mostrará un aviso.',
    );
  }
}
