import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { SearchBar } from '@/components/search-bar';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { normalizar } from '@/data/pedidos-repository';
import {
  listarVendedores,
  type VendedorListado,
} from '@/data/vendedores-repository';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';

export default function UsuariosScreen() {
  const theme = useTheme();
  const { rol } = useAuth();

  const [usuarios, setUsuarios] = useState<VendedorListado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await listarVendedores();
      setUsuarios(data);
    } catch (causa: unknown) {
      setError(
        causa instanceof Error
          ? causa.message
          : 'No se pudieron cargar los usuarios.',
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (rol !== 'admin') return;
      void cargar();
    }, [rol, cargar]),
  );

  const filtrados = useMemo(() => {
    const termino = normalizar(busqueda);
    if (!termino) return usuarios;
    return usuarios.filter((u) => {
      const nombre = normalizar(u.nombre);
      const email = normalizar(u.email ?? '');
      return nombre.includes(termino) || email.includes(termino);
    });
  }, [usuarios, busqueda]);

  if (rol !== 'admin') {
    return (
      <ThemedView style={styles.pantalla}>
        <EmptyState
          titulo="Solo administradores"
          mensaje="Esta sección está disponible únicamente para administradores."
        />
      </ThemedView>
    );
  }

  const hayBusqueda = busqueda.trim().length > 0;

  const abrirDetalle = (id: string) => {
    router.push({ pathname: '/admin/usuario/[id]', params: { id } });
  };

  return (
    <ThemedView style={styles.pantalla}>
      <View style={styles.filtros}>
        <SearchBar
          valor={busqueda}
          onChangeTexto={setBusqueda}
          placeholder="Buscar por nombre o correo"
        />
      </View>

      {cargando ? (
        <View style={styles.centro}>
          <ActivityIndicator color={theme.primary} />
          <ThemedText type="small" themeColor="textSecondary">
            Cargando usuarios…
          </ThemedText>
        </View>
      ) : error ? (
        <View style={styles.centro}>
          <ThemedText type="small" style={{ color: theme.danger }}>
            {error}
          </ThemedText>
          <Pressable
            onPress={() => void cargar()}
            accessibilityRole="button"
            style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
          >
            <ThemedText type="smallBold" style={{ color: theme.primary }}>
              Reintentar
            </ThemedText>
          </Pressable>
        </View>
      ) : filtrados.length === 0 ? (
        <EmptyState
          titulo={hayBusqueda ? 'Sin resultados' : 'Sin usuarios'}
          mensaje={
            hayBusqueda
              ? 'No hay usuarios que coincidan con tu búsqueda.'
              : 'No hay usuarios registrados.'
          }
        />
      ) : (
        <FlatList
          data={filtrados}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.lista}
          renderItem={({ item }) => {
            const estadoColor = item.activo ? theme.success : theme.danger;
            const estadoTexto = item.activo ? 'Activo' : 'Baja';
            return (
              <Pressable
                onPress={() => abrirDetalle(item.id)}
                accessibilityRole="button"
                accessibilityLabel={`Ver detalle de ${item.nombre}`}
                style={({ pressed }) => [
                  styles.item,
                  {
                    backgroundColor: theme.backgroundElement,
                    borderColor: theme.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <View style={styles.itemInfo}>
                  <ThemedText type="default" style={{ fontWeight: '600' }}>
                    {item.nombre}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {item.email ?? 'Sin correo'}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {item.rol === 'admin' ? 'Administrador' : 'Vendedor'}
                  </ThemedText>
                </View>
                <View style={styles.itemDerecha}>
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor: item.activo
                          ? theme.backgroundSelected
                          : theme.backgroundSelected,
                        borderColor: estadoColor,
                      },
                    ]}
                  >
                    <ThemedText type="smallBold" style={{ color: estadoColor }}>
                      {estadoTexto}
                    </ThemedText>
                  </View>
                  <SymbolView
                    name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                    tintColor={theme.textSecondary}
                    size={18}
                  />
                </View>
              </Pressable>
            );
          }}
        />
      )}

      <Pressable
        onPress={() => router.push('/admin/usuario/nuevo')}
        accessibilityRole="button"
        accessibilityLabel="Nuevo usuario"
        style={({ pressed }) => [
          styles.fab,
          { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <SymbolView
          name={{ ios: 'plus', android: 'add', web: 'add' }}
          tintColor={theme.primaryContrast}
          size={28}
        />
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  pantalla: {
    flex: 1,
  },
  filtros: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
  },
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    padding: Spacing.four,
  },
  lista: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingBottom: 96,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.three,
    borderRadius: 12,
    borderWidth: 1,
    gap: Spacing.two,
  },
  itemInfo: {
    flex: 1,
    gap: 2,
  },
  itemDerecha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  badge: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: 999,
    borderWidth: 1,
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
