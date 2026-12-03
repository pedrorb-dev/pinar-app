import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { PedidoCard } from '@/components/pedido-card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Pedido } from '@/types/pedido';

type ListaPedidosProps = {
  pedidos: Pedido[];
  cargando: boolean;
  error: string | null;
  onReintentar: () => void;
  /** Copy mientras llega la primera consulta. */
  mensajeCargando: string;
  /** Copy del estado vacío cuando no hay filtros activos. */
  tituloVacio: string;
  mensajeVacio: string;
  /** Copy del estado vacío cuando la búsqueda o los chips no tienen resultados. */
  mensajeFiltros: string;
  hayFiltros: boolean;
  onLimpiarFiltros: () => void;
  mostrarVendedor: boolean;
  onAbrirPedido: (id: string) => void;
  /** Espacio extra al final de la lista (p. ej. para dejar libre el FAB). */
  paddingBottom?: number;
};

/** Estados de carga, error, vacío y lista de pedidos que comparten Pedidos e Historial. */
export function ListaPedidos({
  pedidos,
  cargando,
  error,
  onReintentar,
  mensajeCargando,
  tituloVacio,
  mensajeVacio,
  mensajeFiltros,
  hayFiltros,
  onLimpiarFiltros,
  mostrarVendedor,
  onAbrirPedido,
  paddingBottom = Spacing.four,
}: ListaPedidosProps) {
  const theme = useTheme();

  if (cargando && pedidos.length === 0) {
    return (
      <View style={styles.centro}>
        <ActivityIndicator size="large" color={theme.primary} />
        <ThemedText themeColor="textSecondary">{mensajeCargando}</ThemedText>
      </View>
    );
  }

  if (error) {
    return (
      <EmptyState
        titulo="No se pudieron cargar los pedidos"
        mensaje={error}
        accionLabel="Reintentar"
        onAccion={onReintentar}
        tono="error"
      />
    );
  }

  if (pedidos.length === 0) {
    return (
      <EmptyState
        titulo={tituloVacio}
        mensaje={hayFiltros ? mensajeFiltros : mensajeVacio}
        accionLabel={hayFiltros ? 'Limpiar filtros' : undefined}
        onAccion={hayFiltros ? onLimpiarFiltros : undefined}
      />
    );
  }

  return (
    <FlatList
      data={pedidos}
      keyExtractor={(pedido) => pedido.id}
      renderItem={({ item }) => (
        <PedidoCard
          pedido={item}
          mostrarVendedor={mostrarVendedor}
          onPress={() => onAbrirPedido(item.id)}
        />
      )}
      ItemSeparatorComponent={() => <View style={styles.separador} />}
      contentContainerStyle={[styles.lista, { paddingBottom }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
    />
  );
}

const styles = StyleSheet.create({
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  lista: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.one,
  },
  separador: {
    height: Spacing.two,
  },
});
