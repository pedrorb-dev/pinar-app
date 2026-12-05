import { Pressable, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import type { FiltroFechas } from "@/data/pedidos-repository";
import { useTheme } from "@/hooks/use-theme";

const OPCIONES: { valor: FiltroFechas; etiqueta: string }[] = [
  { valor: "todas", etiqueta: "Todas" },
  { valor: "hoy", etiqueta: "Hoy" },
  { valor: "semana", etiqueta: "7 días" },
];

type DateFilterChipsProps = {
  valor: FiltroFechas;
  onChange: (valor: FiltroFechas) => void;
};

export function DateFilterChips({ valor, onChange }: DateFilterChipsProps) {
  const theme = useTheme();

  return (
    <View style={styles.container}>
      {OPCIONES.map((opcion) => {
        const activa = opcion.valor === valor;

        return (
          <Pressable
            key={opcion.valor}
            onPress={() => onChange(opcion.valor)}
            accessibilityRole="button"
            accessibilityState={{ selected: activa }}
            style={[
              styles.chip,
              {
                backgroundColor: activa
                  ? theme.primary
                  : theme.backgroundElement,
                borderColor: activa ? theme.primary : theme.border,
              },
            ]}
          >
            <ThemedText
              type="smallBold"
              style={{ color: activa ? theme.primaryContrast : theme.text }}
            >
              {opcion.etiqueta}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    gap: Spacing.two,
  },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderWidth: 1,
    borderRadius: 999,
  },
});
