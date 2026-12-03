import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ComentarioPedido } from '@/types/pedido';
import { formatearFechaHora } from '@/utils/fecha';

/** Comentario de solo lectura de un pedido. */
export function ComentarioItem({ comentario }: { comentario: ComentarioPedido }) {
  const theme = useTheme();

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
      <ThemedText type="small">{comentario.texto}</ThemedText>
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
});
