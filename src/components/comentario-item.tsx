import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import {
  borrarComentario,
  editarComentario,
} from '@/data/pedidos-repository';
import { useTheme } from '@/hooks/use-theme';
import type { ComentarioPedido } from '@/types/pedido';
import { formatearFechaHora } from '@/utils/fecha';

type ComentarioItemProps = {
  comentario: ComentarioPedido;
  /** El usuario autenticado es el autor: habilita editar y borrar. */
  esPropio?: boolean;
  /** Se invoca después de editar o borrar para refrescar el pedido. */
  onCambio?: () => void;
};

/** Comentario de seguimiento; el autor puede editarlo o borrarlo en línea. */
export function ComentarioItem({
  comentario,
  esPropio = false,
  onCambio,
}: ComentarioItemProps) {
  const theme = useTheme();

  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(comentario.texto);
  const [guardando, setGuardando] = useState(false);
  const [confirmandoBorrado, setConfirmandoBorrado] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const empezarEdicion = () => {
    setTexto(comentario.texto);
    setError(null);
    setEditando(true);
  };

  const cancelarEdicion = () => {
    setTexto(comentario.texto);
    setError(null);
    setEditando(false);
  };

  const guardarEdicion = async () => {
    const limpio = texto.trim();

    if (!limpio) {
      setError('El comentario no puede quedar vacío.');
      return;
    }

    if (limpio === comentario.texto.trim()) {
      cancelarEdicion();
      return;
    }

    setGuardando(true);
    setError(null);

    try {
      await editarComentario(comentario.id, limpio);
      setEditando(false);
      onCambio?.();
    } catch (causa) {
      setError(
        causa instanceof Error
          ? causa.message
          : 'No se pudo editar el comentario.',
      );
    } finally {
      setGuardando(false);
    }
  };

  const confirmarBorrado = async () => {
    if (borrando) return;

    setBorrando(true);
    setError(null);

    try {
      await borrarComentario(comentario.id);
      onCambio?.();
    } catch (causa) {
      setError(
        causa instanceof Error
          ? causa.message
          : 'No se pudo borrar el comentario.',
      );
    } finally {
      setBorrando(false);
      setConfirmandoBorrado(false);
    }
  };

  const puedeEditar = esPropio && !borrando;

  return (
    <View
      style={[
        styles.item,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
      ]}>
      <View style={styles.encabezado}>
        <ThemedText type="smallBold">{comentario.autor}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {formatearFechaHora(comentario.creadoEn)}
        </ThemedText>
      </View>

      {editando ? (
        <View style={styles.edicion}>
          <TextInput
            value={texto}
            onChangeText={setTexto}
            multiline
            autoFocus
            accessibilityLabel="Editar comentario"
            placeholderTextColor={theme.textSecondary}
            selectionColor={theme.primary}
            editable={!guardando}
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.background,
                borderColor: theme.border,
              },
            ]}
          />
          <View style={styles.acciones}>
            <Pressable
              onPress={cancelarEdicion}
              disabled={guardando}
              accessibilityRole="button"
              accessibilityLabel="Cancelar edición"
              style={({ pressed }) => [
                styles.boton,
                {
                  borderColor: theme.border,
                  backgroundColor: theme.background,
                  opacity: guardando ? 0.5 : pressed ? 0.7 : 1,
                },
              ]}>
              <ThemedText type="smallBold">Cancelar</ThemedText>
            </Pressable>
            <Pressable
              onPress={() => void guardarEdicion()}
              disabled={guardando}
              accessibilityRole="button"
              accessibilityLabel="Guardar comentario"
              accessibilityState={{ disabled: guardando, busy: guardando }}
              style={({ pressed }) => [
                styles.boton,
                {
                  borderColor: theme.primary,
                  backgroundColor: theme.primary,
                  opacity: guardando ? 0.6 : pressed ? 0.8 : 1,
                },
              ]}>
              {guardando ? (
                <ActivityIndicator
                  size="small"
                  color={theme.primaryContrast}
                />
              ) : (
                <ThemedText
                  type="smallBold"
                  style={{ color: theme.primaryContrast }}>
                  Guardar
                </ThemedText>
              )}
            </Pressable>
          </View>
        </View>
      ) : (
        <ThemedText type="small">{comentario.texto}</ThemedText>
      )}

      {puedeEditar && !editando ? (
        <View style={styles.acciones}>
          <Pressable
            onPress={empezarEdicion}
            accessibilityRole="button"
            accessibilityLabel="Editar comentario"
            style={({ pressed }) => [
              styles.boton,
              {
                borderColor: theme.border,
                backgroundColor: theme.background,
                opacity: pressed ? 0.7 : 1,
              },
            ]}>
            <ThemedText type="smallBold">Editar</ThemedText>
          </Pressable>
          <Pressable
            onPress={() => setConfirmandoBorrado(true)}
            accessibilityRole="button"
            accessibilityLabel="Borrar comentario"
            style={({ pressed }) => [
              styles.boton,
              {
                borderColor: theme.danger,
                opacity: pressed ? 0.7 : 1,
              },
            ]}>
            <ThemedText type="smallBold" style={{ color: theme.danger }}>
              Borrar
            </ThemedText>
          </Pressable>
        </View>
      ) : null}

      {error ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error}
        </ThemedText>
      ) : null}

      <Modal
        visible={confirmandoBorrado}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!borrando) setConfirmandoBorrado(false);
        }}>
        <View style={styles.modalFondo}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!borrando) setConfirmandoBorrado(false);
            }}
            accessibilityLabel="Cerrar confirmación"
          />
          <View style={[styles.modalTarjeta, { backgroundColor: theme.background }]}>
            <ThemedText style={styles.modalTitulo}>¿Borrar comentario?</ThemedText>
            <ThemedText themeColor="textSecondary">
              Esta acción no se puede deshacer.
            </ThemedText>
            <View style={styles.modalAcciones}>
              <Pressable
                onPress={() => setConfirmandoBorrado(false)}
                disabled={borrando}
                accessibilityRole="button"
                accessibilityLabel="Cancelar"
                style={({ pressed }) => [
                  styles.modalBoton,
                  {
                    backgroundColor: theme.backgroundElement,
                    borderColor: theme.border,
                    opacity: borrando ? 0.5 : pressed ? 0.7 : 1,
                  },
                ]}>
                <ThemedText type="smallBold">Cancelar</ThemedText>
              </Pressable>
              <Pressable
                onPress={() => void confirmarBorrado()}
                disabled={borrando}
                accessibilityRole="button"
                accessibilityLabel="Confirmar borrado"
                accessibilityState={{ disabled: borrando, busy: borrando }}
                style={({ pressed }) => [
                  styles.modalBoton,
                  {
                    backgroundColor: theme.danger,
                    borderColor: theme.danger,
                    opacity: borrando ? 0.6 : pressed ? 0.8 : 1,
                  },
                ]}>
                {borrando ? (
                  <ActivityIndicator
                    size="small"
                    color={theme.primaryContrast}
                  />
                ) : (
                  <ThemedText
                    type="smallBold"
                    style={{ color: theme.primaryContrast }}>
                    Borrar
                  </ThemedText>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  item: {
    gap: Spacing.one,
    padding: Spacing.two,
    borderWidth: 1,
    borderRadius: 10,
  },
  encabezado: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.one,
  },
  edicion: {
    gap: Spacing.two,
  },
  input: {
    minHeight: 72,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    borderWidth: 1,
    borderRadius: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  acciones: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: Spacing.two,
  },
  boton: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    borderWidth: 1,
    borderRadius: 999,
  },
  modalFondo: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  modalTarjeta: {
    width: '100%',
    maxWidth: 400,
    gap: Spacing.two,
    padding: Spacing.four,
    borderRadius: 16,
  },
  modalTitulo: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: 700,
  },
  modalAcciones: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  modalBoton: {
    minHeight: 40,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderWidth: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
