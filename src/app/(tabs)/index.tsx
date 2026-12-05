import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DateFilterChips } from '@/components/date-filter-chips';
import { ListaPedidos } from '@/components/lista-pedidos';
import { SearchBar } from '@/components/search-bar';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import type { FiltroFechas } from '@/data/pedidos-repository';
import { useDebounce } from '@/hooks/use-debounce';
import { usePedidos } from '@/hooks/use-pedidos';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';

export default function PedidosScreen() {
  const theme = useTheme();
  const { rol, usuarioActual } = useAuth();

  const [busqueda, setBusqueda] = useState('');
  const busquedaDebounced = useDebounce(busqueda, 300);
  const [fechas, setFechas] = useState<FiltroFechas>('todas');

  const { pedidos, cargando, error, recargar } = usePedidos({
    busqueda: busquedaDebounced,
    fechas,
    vendedorId: usuarioActual?.id,
    historial: false,
  });

  const hayFiltros = busqueda.trim().length > 0 || fechas !== 'todas';
  const esVendedor = rol === 'vendedor';

  const limpiarFiltros = () => {
    setBusqueda('');
    setFechas('todas');
  };

  const abrirPedido = (id: string) => {
    router.push({ pathname: '/pedido/[id]', params: { id } });
  };

  return (
    <ThemedView style={styles.container}>
      <View style={styles.filtros}>
        <SearchBar valor={busqueda} onChangeTexto={setBusqueda} />
        <DateFilterChips valor={fechas} onChange={setFechas} />
      </View>

      <ListaPedidos
        pedidos={pedidos}
        cargando={cargando}
        error={error}
        onReintentar={recargar}
        mensajeCargando="Cargando pedidos…"
        tituloVacio="Sin pedidos"
        mensajeVacio="No hay pedidos activos por ahora."
        mensajeFiltros="No hay pedidos que coincidan con tu búsqueda y filtros."
        hayFiltros={hayFiltros}
        onLimpiarFiltros={limpiarFiltros}
        mostrarVendedor={!esVendedor}
        onAbrirPedido={abrirPedido}
        paddingBottom={esVendedor ? 96 : Spacing.four}
      />

      {esVendedor ? (
        <Pressable
          onPress={() => router.push('/pedido/nuevo')}
          accessibilityRole="button"
          accessibilityLabel="Nuevo pedido"
          style={({ pressed }) => [
            styles.fab,
            { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 },
          ]}>
          <SymbolView
            name={{ ios: 'plus', android: 'add', web: 'add' }}
            tintColor={theme.primaryContrast}
            size={28}
          />
        </Pressable>
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  filtros: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
  },
  fab: {
    position: 'absolute',
    right: Spacing.four,
    bottom: Spacing.four,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
});
