import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type DiscardChangesModalProps = {
  visible: boolean;
  onSeguirEditando: () => void;
  onDescartar: () => void;
};

/** Confirmación para salir de un formulario con cambios sin guardar. */
export function DiscardChangesModal({
  visible,
  onSeguirEditando,
  onDescartar,
}: DiscardChangesModalProps) {
  const theme = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onSeguirEditando}>
      <View style={styles.fondo}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onSeguirEditando}
          accessibilityLabel="Seguir editando"
        />
        <View style={[styles.tarjeta, { backgroundColor: theme.background }]}>
          <ThemedText style={styles.titulo}>¿Descartar cambios?</ThemedText>
          <ThemedText themeColor="textSecondary">
            Si sales ahora, se perderán los datos que capturaste.
          </ThemedText>

          <View style={styles.acciones}>
            <Pressable
              onPress={onSeguirEditando}
              accessibilityRole="button"
              accessibilityLabel="Seguir editando"
              style={({ pressed }) => [
                styles.boton,
                {
                  backgroundColor: theme.backgroundElement,
                  borderColor: theme.border,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}>
              <ThemedText type="smallBold">Seguir editando</ThemedText>
            </Pressable>
            <Pressable
              onPress={onDescartar}
              accessibilityRole="button"
              accessibilityLabel="Descartar cambios"
              style={({ pressed }) => [
                styles.boton,
                { backgroundColor: theme.danger, opacity: pressed ? 0.8 : 1 },
              ]}>
              <ThemedText type="smallBold" style={{ color: theme.primaryContrast }}>
                Descartar
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  tarjeta: {
    width: '100%',
    maxWidth: 400,
    gap: Spacing.two,
    padding: Spacing.four,
    borderRadius: 16,
  },
  titulo: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: 700,
  },
  acciones: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  boton: {
    minHeight: 40,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderWidth: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
