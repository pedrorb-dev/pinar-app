import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ScrollViewInstance,
} from "react-native";

import { ComentarioItem } from "@/components/comentario-item";
import { DiscardChangesModal } from "@/components/discard-changes-modal";
import { EmptyState } from "@/components/empty-state";
import { EstadoBadge } from "@/components/estado-badge";
import { FotoDomicilio } from "@/components/foto-domicilio";
import { PedidoForm } from "@/components/pedido-form";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Spacing } from "@/constants/theme";
import {
  actualizarPedido,
  crearComentario,
} from "@/data/pedidos-repository";
import { subirFotosDomicilio } from "@/data/storage-repository";
import { useAuth } from "@/hooks/use-auth";
import { usePedido } from "@/hooks/use-pedido";
import { usePedidoForm } from "@/hooks/use-pedido-form";
import { useTheme } from "@/hooks/use-theme";
import { mismosDatos, pedidoAInput } from "@/utils/pedido-input";

export default function DetallePedidoScreen() {
  const theme = useTheme();
  const headerHeight = useHeaderHeight();
  const { rol, perfil, usuarioActual } = useAuth();

  const parametros = useLocalSearchParams<{ id: string }>();
  const id =
    typeof parametros.id === "string" ? parametros.id : parametros.id?.[0];

  const { pedido, cargando, error, recargar } = usePedido(id);
  const {
    valor,
    errores,
    tocado,
    cambiar,
    validar,
    cargar,
    capturarUbicacion,
    quitarUbicacion,
    capturandoUbicacion,
    errorUbicacion,
  } = usePedidoForm();

  const [guardando, setGuardando] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);
  const [errorValidacion, setErrorValidacion] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [descartando, setDescartando] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const [nuevoComentario, setNuevoComentario] = useState("");
  const [enviandoComentario, setEnviandoComentario] = useState(false);
  const [errorComentario, setErrorComentario] = useState<string | null>(null);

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
      const fotos = await subirFotosDomicilio(valor.fotos);
      const input = { ...valor, fotos };

      await actualizarPedido(pedido.id, input);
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

  const enviarComentario = async () => {
    const texto = nuevoComentario.trim();

    if (!pedido || !texto || enviandoComentario) {
      return;
    }

    setEnviandoComentario(true);
    setErrorComentario(null);

    try {
      await crearComentario(pedido.id, texto);
      setNuevoComentario("");
      recargar();
    } catch (causa) {
      setErrorComentario(
        causa instanceof Error
          ? causa.message
          : "No se pudo publicar el comentario.",
      );
    } finally {
      setEnviandoComentario(false);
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
        behavior="padding"
        keyboardVerticalOffset={headerHeight}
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
            onCapturarUbicacion={() => void capturarUbicacion()}
            onQuitarUbicacion={quitarUbicacion}
            capturandoUbicacion={capturandoUbicacion}
            errorUbicacion={errorUbicacion}
          >
            <Seccion titulo="Fotos del domicilio">
              <FotoDomicilio
                uris={valor.fotos}
                onCambiar={(fotos) => cambiar("fotos", fotos)}
                deshabilitado={soloLectura}
              />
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
                      esPropio={perfil?.id === comentario.autorId}
                      onCambio={recargar}
                    />
                  ))}
                </View>
              )}

              {soloLectura ? null : (
                <View style={styles.comentarioNuevo}>
                  <TextInput
                    value={nuevoComentario}
                    onChangeText={setNuevoComentario}
                    placeholder="Escribe un comentario…"
                    placeholderTextColor={theme.textSecondary}
                    selectionColor={theme.primary}
                    multiline
                    editable={!enviandoComentario}
                    accessibilityLabel="Nuevo comentario"
                    style={[
                      styles.comentarioInput,
                      {
                        color: theme.text,
                        backgroundColor: theme.backgroundElement,
                        borderColor: theme.border,
                      },
                    ]}
                  />
                  {errorComentario ? (
                    <ThemedText type="small" style={{ color: theme.danger }}>
                      {errorComentario}
                    </ThemedText>
                  ) : null}
                  <Pressable
                    onPress={() => void enviarComentario()}
                    disabled={enviandoComentario || !nuevoComentario.trim()}
                    accessibilityRole="button"
                    accessibilityLabel="Enviar comentario"
                    accessibilityState={{
                      disabled: enviandoComentario || !nuevoComentario.trim(),
                      busy: enviandoComentario,
                    }}
                    style={({ pressed }) => [
                      styles.botonEnviarComentario,
                      {
                        backgroundColor: theme.primary,
                        opacity:
                          enviandoComentario || !nuevoComentario.trim()
                            ? 0.5
                            : pressed
                              ? 0.8
                              : 1,
                      },
                    ]}
                  >
                    {enviandoComentario ? (
                      <ActivityIndicator
                        size="small"
                        color={theme.primaryContrast}
                      />
                    ) : (
                      <ThemedText
                        type="smallBold"
                        style={{ color: theme.primaryContrast }}
                      >
                        Enviar
                      </ThemedText>
                    )}
                  </Pressable>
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
  comentarioNuevo: {
    gap: Spacing.two,
  },
  comentarioInput: {
    minHeight: 72,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    borderWidth: 1,
    borderRadius: 10,
    fontSize: 14,
    textAlignVertical: "top",
  },
  botonEnviarComentario: {
    minHeight: 40,
    minWidth: 96,
    alignSelf: "flex-end",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.four,
    borderRadius: 999,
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
