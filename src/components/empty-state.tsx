import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type EmptyStateProps = {
  titulo: string;
  mensaje: string;
  accionLabel?: string;
  onAccion?: () => void;
  tono?: 'neutral' | 'error';
};

/** Estado vacío o de error con una acción opcional (reintentar / limpiar filtros). */
export function EmptyState({
  titulo,
  mensaje,
  accionLabel,
  onAccion,
  tono = 'neutral',
}: EmptyStateProps) {
  const theme = useTheme();
  const esError = tono === 'error';
  const color = esError ? theme.danger : theme.textSecondary;

  return (
    <View style={styles.container}>
      <SymbolView
        name={{
          ios: esError ? 'exclamationmark.triangle' : 'tray',
          android: esError ? 'error' : 'inbox',
          web: esError ? 'error' : 'inbox',
        }}
        tintColor={color}
        size={40}
      />
      <ThemedText style={styles.titulo}>{titulo}</ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.mensaje}>
        {mensaje}
      </ThemedText>
      {accionLabel && onAccion ? (
        <Pressable
          onPress={onAccion}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.boton,
            { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 },
          ]}>
          <ThemedText type="smallBold" style={{ color: theme.primaryContrast }}>
            {accionLabel}
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    padding: Spacing.four,
  },
  titulo: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: 700,
    textAlign: 'center',
  },
  mensaje: {
    maxWidth: 320,
    textAlign: 'center',
  },
  boton: {
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: 999,
  },
});
