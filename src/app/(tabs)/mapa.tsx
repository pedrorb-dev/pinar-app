import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { MapaPedidos } from '@/components/mapa-pedidos';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { abrirMapa, type EstadoMapa } from '@/data/mapa-repository';
import { useAuth } from '@/hooks/use-auth';
import { usePedidos } from '@/hooks/use-pedidos';
import { useTheme } from '@/hooks/use-theme';
import { MAPBOX_TOKEN } from '@/lib/mapbox';
import { formatearFechaHora } from '@/utils/fecha';

export default function MapaScreen() {
  const theme = useTheme();
  const { usuarioActual } = useAuth();

  const [estadoMapa, setEstadoMapa] = useState<EstadoMapa | null>(null);
  const [cargandoMapa, setCargandoMapa] = useState(true);
  const [errorMapa, setErrorMapa] = useState<string | null>(null);

  // El vendedor ve sus pedidos; el admin (usuarioActual = null) ve todos.
  const { pedidos, cargando, error, recargar } = usePedidos({
    historial: false,
    vendedorId: usuarioActual?.id,
  });

  const consultarMapa = useCallback(() => {
    // Sin token no se registra la apertura: evita gastar la cuota mensual.
    if (!MAPBOX_TOKEN) {
      setCargandoMapa(false);
      return undefined;
    }

    let activo = true;
    setCargandoMapa(true);
    setErrorMapa(null);

    abrirMapa()
      .then((estado) => {
        if (activo) {
          setEstadoMapa(estado);
        }
      })
      .catch((causa: unknown) => {
        if (activo) {
          setErrorMapa(
            causa instanceof Error
              ? causa.message
              : 'No se pudo abrir el mapa.',
          );
        }
      })
      .finally(() => {
        if (activo) {
          setCargandoMapa(false);
        }
      });

    return () => {
      activo = false;
    };
  }, []);

  // Cada vez que la tab recibe el foco se registra una apertura del mapa.
  useFocusEffect(consultarMapa);

  const reintentarMapa = () => {
    consultarMapa();
  };

  if (!MAPBOX_TOKEN) {
    return (
      <ThemedView style={styles.centro}>
        <EmptyState
          titulo="Falta configurar Mapbox"
          mensaje="Agrega EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN en el archivo .env y reinicia la app."
          tono="error"
        />
      </ThemedView>
    );
  }

  if (cargandoMapa) {
    return (
      <ThemedView style={styles.centro}>
        <ActivityIndicator size="large" color={theme.primary} />
      </ThemedView>
    );
  }

  if (errorMapa) {
    return (
      <ThemedView style={styles.centro}>
        <EmptyState
          titulo="No se pudo abrir el mapa"
          mensaje={errorMapa}
          accionLabel="Reintentar"
          onAccion={reintentarMapa}
          tono="error"
        />
      </ThemedView>
    );
  }

  if (estadoMapa?.bandera) {
    return (
      <ThemedView style={styles.centro}>
        <EmptyState
          titulo="Límite alcanzado"
          mensaje="Límite de peticiones de mapas alcanzado este mes. El mapa se habilitará de nuevo el próximo mes."
        />
      </ThemedView>
    );
  }

  if (cargando) {
    return (
      <ThemedView style={styles.centro}>
        <ActivityIndicator size="large" color={theme.primary} />
      </ThemedView>
    );
  }

  if (error) {
    return (
      <ThemedView style={styles.centro}>
        <EmptyState
          titulo="No se pudieron cargar los pedidos"
          mensaje={error}
          accionLabel="Reintentar"
          onAccion={recargar}
          tono="error"
        />
      </ThemedView>
    );
  }

  return (
    <View style={styles.contenedor}>
      <MapaPedidos pedidos={pedidos} />
      {estadoMapa?.origen === 'cache' ? (
        <View
          pointerEvents="none"
          style={[
            styles.avisoOffline,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
            },
          ]}
        >
          <ThemedText type="small" themeColor="textSecondary">
            {estadoMapa.actualizadoEn
              ? `Sin conexión · contador del ${formatearFechaHora(estadoMapa.actualizadoEn)}`
              : 'Sin conexión · contador no disponible'}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
  },
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avisoOffline: {
    position: 'absolute',
    top: Spacing.three,
    left: Spacing.three,
    right: Spacing.three,
    alignItems: 'center',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderWidth: 1,
    borderRadius: 999,
  },
});
