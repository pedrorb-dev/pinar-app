import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import type { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { EstadoPedido } from '@/types/pedido';

const ETIQUETAS: Record<EstadoPedido, string> = {
  pendiente: 'Pendiente',
  atrasado: 'Atrasado',
  completo: 'Completo',
  cancelado: 'Cancelado',
};

const COLORES: Record<EstadoPedido, ThemeColor> = {
  pendiente: 'estadoPendiente',
  atrasado: 'estadoAtrasado',
  completo: 'estadoCompleto',
  cancelado: 'estadoCancelado',
};

/** Etiqueta de color que comunica el estado de un pedido. */
export function EstadoBadge({ estado }: { estado: EstadoPedido }) {
  const theme = useTheme();
  const color = theme[COLORES[estado]];

  return (
    <View
      style={[styles.badge, { borderColor: color, backgroundColor: `${color}1A` }]}>
      <ThemedText style={[styles.texto, { color }]}>{ETIQUETAS[estado]}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderRadius: 999,
  },
  texto: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 700,
  },
});
