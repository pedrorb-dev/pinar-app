import * as Location from 'expo-location';
import { useEffect, useMemo } from 'react';
import {
  Linking,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import type { Pedido } from '@/types/pedido';

type MapboxModule = typeof import('@rnmapbox/maps');

/**
 * Carga el SDK nativo de forma diferida y protegida. En Expo Go (o en
 * cualquier build sin el módulo nativo) `require` lanza: devolvemos `null`
 * para mostrar un aviso en lugar de tumbar la app.
 */
const Mapbox: MapboxModule | null = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@rnmapbox/maps') as MapboxModule;
  } catch {
    return null;
  }
})();

type MapaPedidosProps = {
  /** Pedidos a pintar; los que no tienen coordenadas se omiten. */
  pedidos: Pedido[];
};

type PedidoConUbicacion = Pedido & { lat: number; lng: number };

/** Centro por defecto (Ciudad de México) cuando no hay pines ni posición. */
const CENTRO_POR_DEFECTO: [number, number] = [-99.1332, 19.4326];

/** Abre la app de mapas nativa con las coordenadas del pedido. */
async function abrirRutaEnMapas(pedido: PedidoConUbicacion): Promise<void> {
  const { lat, lng } = pedido;
  const etiqueta = encodeURIComponent(
    `${pedido.calle} ${pedido.numeroCasa}, ${pedido.colonia}`,
  );

  const url =
    Platform.OS === 'ios'
      ? `https://maps.apple.com/?daddr=${lat},${lng}&q=${etiqueta}`
      : Platform.OS === 'android'
        ? `geo:${lat},${lng}?q=${lat},${lng}(${etiqueta})`
        : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

  const respaldo = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

  try {
    const disponible = await Linking.canOpenURL(url);
    await Linking.openURL(disponible ? url : respaldo);
  } catch {
    // Si la app de mapas no está disponible, cae al navegador con Google Maps.
    await Linking.openURL(respaldo);
  }
}

/**
 * Mapa en vivo con la posición propia (`UserLocation`) y un pin por pedido con
 * coordenadas. Al tocar un pin se abre la app de mapas del dispositivo.
 */
export function MapaPedidos({ pedidos }: MapaPedidosProps) {
  const theme = useTheme();
  const scheme = useColorScheme();

  const conUbicacion = useMemo(
    () =>
      pedidos.filter(
        (pedido): pedido is PedidoConUbicacion =>
          pedido.lat !== null && pedido.lng !== null,
      ),
    [pedidos],
  );

  const centroInicial = useMemo<[number, number]>(() => {
    const primero = conUbicacion[0];
    return primero
      ? [primero.lng, primero.lat]
      : CENTRO_POR_DEFECTO;
  }, [conUbicacion]);

  useEffect(() => {
    if (!Mapbox) {
      return;
    }
    // Pide permiso al montar para que `UserLocation` pueda mostrar la posición.
    Location.requestForegroundPermissionsAsync().catch(() => undefined);
  }, []);

  if (!Mapbox) {
    return (
      <View style={styles.contenedor}>
        <EmptyState
          titulo="Mapa no disponible en Expo Go"
          mensaje="El mapa requiere un build de desarrollo (development build). El resto de la app funciona con normalidad."
        />
      </View>
    );
  }

  return (
    <View style={styles.contenedor}>
      <Mapbox.MapView
        style={styles.mapa}
        styleURL={
          scheme === 'dark' ? Mapbox.StyleURL.Dark : Mapbox.StyleURL.Light
        }
        logoEnabled={false}
        scaleBarEnabled={false}
      >
        <Mapbox.Camera
          centerCoordinate={centroInicial}
          zoomLevel={13}
          animationDuration={0}
        />

        <Mapbox.UserLocation
          visible
          androidRenderMode="normal"
          showsUserHeadingIndicator
        />

        {conUbicacion.map((pedido, indice) => (
          <Mapbox.PointAnnotation
            key={pedido.id}
            id={pedido.id}
            coordinate={[pedido.lng, pedido.lat]}
            onSelected={() => void abrirRutaEnMapas(pedido)}
          >
            <View
              style={[
                styles.pin,
                {
                  backgroundColor: theme.primary,
                  borderColor: theme.primaryContrast,
                },
              ]}
            >
              <Text
                style={[styles.pinTexto, { color: theme.primaryContrast }]}
              >
                {indice + 1}
              </Text>
            </View>
          </Mapbox.PointAnnotation>
        ))}
      </Mapbox.MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
  },
  mapa: {
    flex: 1,
  },
  pin: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: 14,
  },
  pinTexto: {
    fontSize: 12,
    fontWeight: '700',
  },
});
