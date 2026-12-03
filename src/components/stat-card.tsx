import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type StatCardProps = {
  etiqueta: string;
  valor: number;
  color: string;
};

/** Tarjeta compacta con el conteo de un estado del Dashboard. */
export function StatCard({ etiqueta, valor, color }: StatCardProps) {
  const theme = useTheme();

  return (
    <View
      accessible
      accessibilityLabel={`${etiqueta}: ${valor}`}
      style={[
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
      ]}>
      <View style={[styles.indicador, { backgroundColor: color }]} />
      <View style={styles.contenido}>
        <ThemedText style={[styles.valor, { color }]}>{valor}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {etiqueta}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexBasis: 140,
    flexGrow: 1,
    flexDirection: 'row',
    gap: Spacing.two,
    padding: Spacing.three,
    borderWidth: 1,
    borderRadius: 12,
  },
  indicador: {
    width: 4,
    borderRadius: 2,
  },
  contenido: {
    flex: 1,
    gap: Spacing.half,
  },
  valor: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: 700,
  },
});
