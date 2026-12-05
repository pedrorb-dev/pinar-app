import { router, usePreventRemove } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { DiscardChangesModal } from '@/components/discard-changes-modal';
import { EmptyState } from '@/components/empty-state';
import { FotoDomicilio } from '@/components/foto-domicilio';
import { PedidoForm } from '@/components/pedido-form';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { crearPedido } from '@/data/pedidos-repository';
import { subirFotosDomicilio } from '@/data/storage-repository';
import { usePedidoForm } from '@/hooks/use-pedido-form';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';

export default function NuevoPedidoScreen() {
  const theme = useTheme();
  const headerHeight = useHeaderHeight();
  const { perfil } = useAuth();
  const {
    valor,
    errores,
    tocado,
    cambiar,
    validar,
    capturarUbicacion,
    quitarUbicacion,
    capturandoUbicacion,
    errorUbicacion,
  } = usePedidoForm();

  // El vendedor dueño del pedido. Para un vendedor es él mismo; para un admin,
  // su propia fila de `vendedores` (el admin también puede levantar pedidos).
  const vendedorPropio = perfil
    ? { id: perfil.id, nombre: perfil.nombre }
    : null;

  const [guardando, setGuardando] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);
  const [errorValidacion, setErrorValidacion] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [descartando, setDescartando] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const repetirSalida = useRef<(() => void) | null>(null);

  const tieneCambios = tocado && !descartando && !saliendo;

  const disablePrevention = usePreventRemove(tieneCambios, ({ repeat }) => {
    repetirSalida.current = repeat;
    setModalVisible(true);
  });

  const seguirEditando = () => setModalVisible(false);

  const descartar = () => {
    const repetir = repetirSalida.current;
    setModalVisible(false);
    setDescartando(true);
    repetir?.();
  };

  const guardar = async () => {
    if (!vendedorPropio || guardando) {
      return;
    }

    setErrorGuardado(null);

    if (!validar()) {
      setErrorValidacion(true);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }

    setErrorValidacion(false);
    setGuardando(true);

    try {
      const fotos = await subirFotosDomicilio(valor.fotos);
      const input = { ...valor, fotos };

      await crearPedido(input, vendedorPropio);
      setSaliendo(true);
      disablePrevention();
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/');
      }
    } catch (causa) {
      setErrorGuardado(
        causa instanceof Error ? causa.message : 'No se pudo guardar el pedido.',
      );
      setGuardando(false);
    }
  };

  if (!vendedorPropio) {
    return (
      <ThemedView style={styles.pantalla}>
        <EmptyState
          titulo="Perfil no disponible"
          mensaje="No se pudo cargar tu perfil. Vuelve a iniciar sesión para levantar un pedido."
        />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.pantalla}>
      <KeyboardAvoidingView
        style={styles.pantalla}
        behavior="padding"
        keyboardVerticalOffset={headerHeight}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.contenido}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag">
          {errorValidacion ? (
            <View style={[styles.banner, { borderColor: theme.danger }]}>
              <ThemedText type="small" style={{ color: theme.danger }}>
                Revisa los campos marcados para poder guardar el pedido.
              </ThemedText>
            </View>
          ) : null}

          {errorGuardado ? (
            <View style={[styles.banner, { borderColor: theme.danger }]}>
              <ThemedText type="small" style={{ color: theme.danger }}>
                {errorGuardado}
              </ThemedText>
            </View>
          ) : null}

          <PedidoForm
            valor={valor}
            errores={errores}
            onCambiar={cambiar}
            onCapturarUbicacion={() => void capturarUbicacion()}
            onQuitarUbicacion={quitarUbicacion}
            capturandoUbicacion={capturandoUbicacion}
            errorUbicacion={errorUbicacion}
          >
            <Seccion titulo="Fotos del domicilio">
              <FotoDomicilio
                uris={valor.fotos}
                onCambiar={(fotos) => cambiar('fotos', fotos)}
              />
            </Seccion>
          </PedidoForm>

          <Pressable
            onPress={guardar}
            disabled={guardando}
            accessibilityRole="button"
            accessibilityLabel="Guardar pedido"
            accessibilityState={{ disabled: guardando, busy: guardando }}
            style={({ pressed }) => [
              styles.botonGuardar,
              {
                backgroundColor: theme.primary,
                opacity: guardando ? 0.6 : pressed ? 0.8 : 1,
              },
            ]}>
            {guardando ? (
              <ActivityIndicator color={theme.primaryContrast} />
            ) : (
              <ThemedText type="smallBold" style={{ color: theme.primaryContrast }}>
                Guardar pedido
              </ThemedText>
            )}
          </Pressable>

          <ThemedText type="small" themeColor="textSecondary" style={styles.nota}>
            El pedido se guarda como Pendiente y aparece en la lista de activos.
          </ThemedText>
        </ScrollView>
      </KeyboardAvoidingView>

      <DiscardChangesModal
        visible={modalVisible}
        onSeguirEditando={seguirEditando}
        onDescartar={descartar}
      />
    </ThemedView>
  );
}

function Seccion({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.seccion}>
      <ThemedText style={styles.tituloSeccion}>{titulo}</ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: {
    flex: 1,
  },
  contenido: {
    gap: Spacing.three,
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  banner: {
    padding: Spacing.two,
    borderWidth: 1,
    borderRadius: 10,
  },
  seccion: {
    gap: Spacing.two,
  },
  tituloSeccion: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: 700,
  },
  botonGuardar: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    marginTop: Spacing.two,
  },
  nota: {
    textAlign: 'center',
  },
});
