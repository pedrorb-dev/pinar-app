import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import type { Pedido } from '@/types/pedido';

type MapaPedidosProps = {
  pedidos: Pedido[];
};

/**
 * Fallback de web: `@rnmapbox/maps` requiere `mapbox-gl` y no está disponible
 * en el navegador. En móvil se usa `mapa-pedidos.tsx` con el SDK nativo.
 */
export function MapaPedidos({ pedidos }: MapaPedidosProps) {
  return (
    <View style={styles.contenedor}>
      <EmptyState
        titulo="Mapa no disponible en web"
        mensaje={
          pedidos.length > 0
            ? `Hay ${pedidos.length} pedido(s) en la lista; abre la app móvil para verlos en el mapa.`
            : 'Abre la app móvil para ver el mapa con tu ubicación y los pedidos.'
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
  },
});
