import { Pressable, StyleSheet, View } from "react-native";

import { EstadoBadge } from "@/components/estado-badge";
import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import type { Pedido } from "@/types/pedido";
import { formatearFecha } from "@/utils/fecha";

type PedidoCardProps = {
  pedido: Pedido;
  onPress: () => void;
  /** Muestra el vendedor asignado (útil para la vista de admin). */
  mostrarVendedor?: boolean;
};

export function PedidoCard({
  pedido,
  onPress,
  mostrarVendedor = false,
}: PedidoCardProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Pedido de ${pedido.nombre} ${pedido.apellidos}`}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.backgroundElement,
          borderColor: theme.border,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <View style={styles.encabezado}>
        <ThemedText type="smallBold" numberOfLines={1} style={styles.nombre}>
          {pedido.nombre} {pedido.apellidos}
        </ThemedText>
        <EstadoBadge estado={pedido.estado} />
      </View>

      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
        {pedido.articulo}
      </ThemedText>

      <View style={styles.pie}>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          Entrega: {formatearFecha(pedido.fechaEntrega)}
        </ThemedText>
      </View>

      {pedido.pendienteSync ? (
        <View
          style={[
            styles.badgeSync,
            {
              borderColor: theme.warning,
              backgroundColor: `${theme.warning}1A`,
            },
          ]}
        >
          <ThemedText style={[styles.textoSync, { color: theme.warning }]}>
            Pendiente de sincronizar
          </ThemedText>
        </View>
      ) : null}

      {mostrarVendedor ? (
        <ThemedText type="small" themeColor="textSecondary">
          Vendedor: {pedido.vendedorNombre}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.one,
    padding: Spacing.three,
    borderWidth: 1,
    borderRadius: 12,
  },
  encabezado: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  nombre: {
    flex: 1,
  },
  pie: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  colonia: {
    flexShrink: 1,
    marginLeft: "auto",
    textAlign: "right",
  },
  badgeSync: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderRadius: 999,
  },
  textoSync: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 700,
  },
});
