import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type OpcionSegmentada<T extends string> = {
  valor: T;
  etiqueta: string;
};

type SegmentedControlProps<T extends string> = {
  label: string;
  valor: T;
  opciones: readonly OpcionSegmentada<T>[];
  onChange: (valor: T) => void;
  error?: string;
  /** Bloquea la selección (p. ej. pedido de otro vendedor). */
  disabled?: boolean;
};

/** Selector de pocas opciones, todas visibles, con soporte de error de validación. */
export function SegmentedControl<T extends string>({
  label,
  valor,
  opciones,
  onChange,
  error,
  disabled = false,
}: SegmentedControlProps<T>) {
  const theme = useTheme();

  return (
    <View style={styles.container}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <View
        style={[
          styles.grupo,
          {
            backgroundColor: theme.backgroundElement,
            borderColor: error ? theme.danger : theme.border,
            opacity: disabled ? 0.7 : 1,
          },
        ]}>
        {opciones.map((opcion) => {
          const activa = opcion.valor === valor;

          return (
            <Pressable
              key={opcion.valor}
              onPress={() => onChange(opcion.valor)}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={`${label}: ${opcion.etiqueta}`}
              accessibilityState={{ selected: activa, disabled }}
              style={[
                styles.opcion,
                activa && { backgroundColor: theme.primary },
              ]}>
              <ThemedText
                type="smallBold"
                style={{ color: activa ? theme.primaryContrast : theme.textSecondary }}>
                {opcion.etiqueta}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.one,
  },
  grupo: {
    flexDirection: 'row',
    padding: Spacing.half,
    borderWidth: 1,
    borderRadius: 10,
  },
  opcion: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 36,
    borderRadius: 8,
  },
});
