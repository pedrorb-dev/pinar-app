import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from "react-native";

import { ComentarioItem } from "@/components/comentario-item";
import { DiscardChangesModal } from "@/components/discard-changes-modal";
import { EmptyState } from "@/components/empty-state";
import { EstadoBadge } from "@/components/estado-badge";
import { PedidoForm } from "@/components/pedido-form";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Spacing } from "@/constants/theme";
import { actualizarPedido } from "@/data/pedidos-repository";
import { usePedido } from "@/hooks/use-pedido";
import { usePedidoForm } from "@/hooks/use-pedido-form";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/hooks/use-theme";
import { mismosDatos, pedidoAInput } from "@/utils/pedido-input";

export default function DetallePedidoScreen() {
  const theme = useTheme();
  const { rol, usuarioActual } = useAuth();

  const parametros = useLocalSearchParams<{ id: string }>();
  const id =
    typeof parametros.id === "string" ? parametros.id : parametros.id?.[0];

  const { pedido, cargando, error, recargar } = usePedido(id);
  const { valor, errores, tocado, cambiar, validar, cargar } = usePedidoForm();

  const [guardando, setGuardando] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);
  const [errorValidacion, setErrorValidacion] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [descartando, setDescartando] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const repetirSalida = useRef<(() => void) | null>(null);

  // Copia los datos editables al formulario cada vez que llega un pedido.
  useEffect(() => {
    if (pedido) {
      cargar(pedidoAInput(pedido));
    }
  }, [pedido, cargar]);

  const hayCambios = Boolean(
    pedido && tocado && !mismosDatos(valor, pedidoAInput(pedido)),
  );

  // El admin puede editar cualquier pedido; el vendedor solo los suyos.
  const esAdmin = rol === "admin";
  const esDeOtroVendedor = Boolean(
    pedido && !esAdmin && usuarioActual?.id !== pedido.vendedorId,
  );
  const soloLectura = esDeOtroVendedor;

  const disablePrevention = usePreventRemove(
    hayCambios && !descartando && !saliendo,
    ({ repeat }) => {
      repetirSalida.current = repeat;
      setModalVisible(true);
    },
  );

  const seguirEditando = () => setModalVisible(false);

  const descartar = () => {
    const repetir = repetirSalida.current;
    setModalVisible(false);
    setDescartando(true);
    repetir?.();
  };

  const volverALista = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  const guardar = async () => {
    if (!pedido || soloLectura || guardando) {
      return;
    }

    setErrorGuardado(null);
    setSaliendo(true);

    if (!validar()) {
      setErrorValidacion(true);
      setSaliendo(false);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }

    setErrorValidacion(false);
    setGuardando(true);

    try {
      await actualizarPedido(pedido.id, valor);
      disablePrevention();
      volverALista();
    } catch (causa) {
      setSaliendo(false);
      setGuardando(false);
      setErrorGuardado(
        causa instanceof Error
          ? causa.message
          : "No se pudo guardar el pedido.",
      );
    }
  };

  if (!id) {
    return (
      <ThemedView style={styles.pantalla}>
        <EmptyState
          titulo="Pedido no encontrado"
          mensaje="No se indicó qué pedido abrir."
          accionLabel="Volver a pedidos"
          onAccion={volverALista}
        />
      </ThemedView>
    );
  }

  if (cargando && !pedido) {
    return (
      <ThemedView style={[styles.pantalla, styles.centro]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <ThemedText themeColor="textSecondary">Cargando pedido…</ThemedText>
      </ThemedView>
    );
  }

  if (error) {
    return (
      <ThemedView style={styles.pantalla}>
        <EmptyState
          titulo="No se pudo cargar el pedido"
          mensaje={error}
          accionLabel="Reintentar"
          onAccion={recargar}
          tono="error"
        />
      </ThemedView>
    );
  }

  if (!pedido) {
    return (
      <ThemedView style={styles.pantalla}>
        <EmptyState
          titulo="Pedido no encontrado"
          mensaje={`No existe un pedido con el id ${id}.`}
          accionLabel="Volver a pedidos"
          onAccion={volverALista}
        />
      </ThemedView>
    );
  }

  const titulo = `${pedido.nombre} ${pedido.apellidos}`;

  return (
    <ThemedView style={styles.pantalla}>
      <KeyboardAvoidingView
        style={styles.pantalla}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.contenido}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <View style={styles.encabezado}>
            <ThemedText style={styles.cliente}>{titulo}</ThemedText>
            <EstadoBadge estado={pedido.estado} />
            <ThemedText type="small" themeColor="textSecondary">
              Vendedor: {pedido.vendedorNombre}
            </ThemedText>
          </View>

          {esAdmin ? (
            <View style={[styles.banner, { borderColor: theme.border }]}>
              <ThemedText type="small" themeColor="textSecondary">
                Vista de administrador: puedes editar este pedido de{" "}
                {pedido.vendedorNombre}.
              </ThemedText>
            </View>
          ) : esDeOtroVendedor ? (
            <View style={[styles.banner, { borderColor: theme.warning }]}>
              <ThemedText type="small" style={{ color: theme.warning }}>
                Este pedido es de {pedido.vendedorNombre}. Solo su vendedor
                puede guardar cambios.
              </ThemedText>
            </View>
          ) : null}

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
            incluirEstado
            soloLectura={soloLectura}
          >
            <Seccion titulo="Foto de domicilio">
              <FotoPlaceholder foto={pedido.fotoDomicilio} />
            </Seccion>

            <Seccion titulo="Comentarios">
              {pedido.comentarios.length === 0 ? (
                <ThemedText type="small" themeColor="textSecondary">
                  Sin comentarios por ahora. Aquí aparecerán las notas de
                  seguimiento.
                </ThemedText>
              ) : (
                <View style={styles.comentarios}>
                  {pedido.comentarios.map((comentario) => (
                    <ComentarioItem
                      key={comentario.id}
                      comentario={comentario}
                    />
                  ))}
                </View>
              )}
            </Seccion>
          </PedidoForm>

          {soloLectura ? null : (
            <Pressable
              onPress={guardar}
              disabled={guardando}
              accessibilityRole="button"
              accessibilityLabel="Guardar cambios"
              accessibilityState={{
                disabled: guardando,
                busy: guardando,
              }}
              style={({ pressed }) => [
                styles.botonGuardar,
                {
                  backgroundColor: theme.primary,
                  opacity: guardando ? 0.5 : pressed ? 0.8 : 1,
                },
              ]}
            >
              {guardando ? (
                <ActivityIndicator color={theme.primaryContrast} />
              ) : (
                <ThemedText
                  type="smallBold"
                  style={{ color: theme.primaryContrast }}
                >
                  Guardar cambios
                </ThemedText>
              )}
            </Pressable>
          )}

          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={styles.nota}
          >
            Pendiente y Atrasado aparecen en Pedidos; Completo y Cancelado pasan
            a Historial.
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

/** Espacio reservado para la foto del domicilio hasta que exista la cámara. */
function FotoPlaceholder({ foto }: { foto: string | null }) {
  const theme = useTheme();

  if (foto) {
    return (
      <Image
        source={{ uri: foto }}
        accessibilityLabel="Foto del domicilio"
        style={[styles.foto, { borderColor: theme.border }]}
      />
    );
  }

  return (
    <View
      style={[
        styles.fotoVacia,
        { borderColor: theme.border, backgroundColor: theme.backgroundElement },
      ]}
    >
      <SymbolView
        name={{ ios: "camera", android: "camera_alt", web: "camera_alt" }}
        tintColor={theme.textSecondary}
        size={28}
      />
      <ThemedText
        type="small"
        themeColor="textSecondary"
        style={styles.fotoTexto}
      >
        La foto del domicilio se agregará al capturarla desde la app.
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: {
    flex: 1,
  },
  centro: {
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.two,
  },
  contenido: {
    gap: Spacing.three,
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  encabezado: {
    gap: Spacing.one,
  },
  cliente: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: 700,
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
  comentarios: {
    gap: Spacing.two,
  },
  foto: {
    width: "100%",
    height: 180,
    borderWidth: 1,
    borderRadius: 10,
  },
  fotoVacia: {
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.two,
    padding: Spacing.four,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 10,
  },
  fotoTexto: {
    maxWidth: 320,
    textAlign: "center",
  },
  botonGuardar: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    marginTop: Spacing.two,
  },
  nota: {
    textAlign: "center",
  },
});
