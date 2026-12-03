import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useRol } from '@/hooks/use-rol';
import { useTheme } from '@/hooks/use-theme';
import type { RolUsuario } from '@/types/pedido';

const ROLES: { valor: RolUsuario; etiqueta: string }[] = [
  { valor: 'vendedor', etiqueta: 'Vendedor' },
  { valor: 'admin', etiqueta: 'Admin' },
];

/** Selector compacto del rol simulado, pensado para el header de Pedidos. */
export function RolSwitch() {
  const theme = useTheme();
  const { rol, cambiarRol } = useRol();

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
      ]}>
      {ROLES.map((opcion) => {
        const activa = opcion.valor === rol;

        return (
          <Pressable
            key={opcion.valor}
            onPress={() => cambiarRol(opcion.valor)}
            accessibilityRole="button"
            accessibilityLabel={`Cambiar a rol ${opcion.etiqueta}`}
            accessibilityState={{ selected: activa }}
            style={[styles.opcion, activa && { backgroundColor: theme.primary }]}>
            <ThemedText
              type="smallBold"
              style={{ color: activa ? theme.primaryContrast : theme.textSecondary }}>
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
    flexDirection: 'row',
    marginRight: Spacing.three,
    padding: 2,
    borderWidth: 1,
    borderRadius: 999,
  },
  opcion: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: 999,
  },
});
