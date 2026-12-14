import { router } from "expo-router";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";

import { EmptyState } from "@/components/empty-state";
import { StatCard } from "@/components/stat-card";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { MaxContentWidth, Spacing } from "@/constants/theme";
import type { VendedorStats } from "@/data/pedidos-repository";
import { useEstadisticas } from "@/hooks/use-estadisticas";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/hooks/use-theme";
import { formatearFechaHora } from "@/utils/fecha";

export default function DashboardScreen() {
  const theme = useTheme();
  const { rol, usuarioActual } = useAuth();
  const esAdmin = rol === "admin";

  const { estadisticas, error, recargar } = useEstadisticas(
    esAdmin ? undefined : usuarioActual?.id,
  );

  if (!esAdmin) {
    return (
      <ThemedView style={styles.pantalla}>
        <EmptyState
          titulo="Solo administradores"
          mensaje="Esta vista no está disponible"
          accionLabel="Ir a pedidos"
          onAccion={() => router.replace("/")}
        />
      </ThemedView>
    );
  }

  if (error) {
    return (
      <ThemedView style={styles.pantalla}>
        <EmptyState
          titulo="No se pudo cargar el dashboard"
          mensaje={error}
          accionLabel="Reintentar"
          onAccion={recargar}
          tono="error"
        />
      </ThemedView>
    );
  }

  if (!estadisticas) {
    return (
      <ThemedView style={[styles.pantalla, styles.centro]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </ThemedView>
    );
  }

  const { total, porEstado, porVendedor, origen, actualizadoEn } = estadisticas;

  return (
    <ThemedView style={styles.pantalla}>
      <ScrollView contentContainerStyle={styles.contenido}>
        {origen === "cache" ? (
          <View
            style={[
              styles.avisoCache,
              {
                backgroundColor: theme.backgroundElement,
                borderColor: theme.border,
              },
            ]}
          >
            <ThemedText type="small" themeColor="textSecondary">
              {actualizadoEn
                ? `Sin conexión · datos del ${formatearFechaHora(actualizadoEn)}`
                : "Sin conexión · mostrando los últimos datos guardados"}
            </ThemedText>
          </View>
        ) : null}
        <View
          accessible
          accessibilityLabel={`Pedidos totales: ${total}`}
          style={[
            styles.total,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
            },
          ]}
        >
          <View style={styles.totalTexto}>
            <ThemedText type="small" themeColor="textSecondary">
              Pedidos totales
            </ThemedText>
            <ThemedText style={[styles.totalValor, { color: theme.primary }]}>
              {total}
            </ThemedText>
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {porVendedor.length} vendedores
          </ThemedText>
        </View>

        <View style={styles.grid}>
          <StatCard
            etiqueta="Pendientes"
            valor={porEstado.pendiente}
            color={theme.estadoPendiente}
          />
          <StatCard
            etiqueta="Atrasados"
            valor={porEstado.atrasado}
            color={theme.estadoAtrasado}
          />
          <StatCard
            etiqueta="Completos"
            valor={porEstado.completo}
            color={theme.estadoCompleto}
          />
          <StatCard
            etiqueta="Cancelados"
            valor={porEstado.cancelado}
            color={theme.estadoCancelado}
          />
        </View>

        <View style={styles.seccion}>
          <ThemedText style={styles.tituloSeccion}>Por vendedor</ThemedText>
          {porVendedor.map((vendedor) => (
            <FilaVendedor key={vendedor.vendedorId} stats={vendedor} />
          ))}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

function FilaVendedor({ stats }: { stats: VendedorStats }) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.vendedor,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
      ]}
    >
      <View style={styles.filaVendedor}>
        <ThemedText
          type="smallBold"
          numberOfLines={1}
          style={styles.nombreVendedor}
        >
          {stats.vendedorNombre}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {stats.total} {stats.total === 1 ? "pedido" : "pedidos"}
        </ThemedText>
      </View>
      <View style={styles.conteos}>
        <Conteo
          etiqueta="Pendientes"
          valor={stats.pendientes}
          color={theme.estadoPendiente}
        />
        <Conteo
          etiqueta="Atrasados"
          valor={stats.atrasados}
          color={theme.estadoAtrasado}
        />
        <Conteo
          etiqueta="Completos"
          valor={stats.completos}
          color={theme.estadoCompleto}
        />
        <Conteo
          etiqueta="Cancelados"
          valor={stats.cancelados}
          color={theme.estadoCancelado}
        />
      </View>
    </View>
  );
}

function Conteo({
  etiqueta,
  valor,
  color,
}: {
  etiqueta: string;
  valor: number;
  color: string;
}) {
  return (
    <View
      style={[
        styles.conteo,
        { backgroundColor: `${color}1A`, borderColor: color },
      ]}
    >
      <ThemedText type="small" style={{ color }}>
        {etiqueta} {valor}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: {
    flex: 1,
  },
  centro: {
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.two,
  },
  contenido: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    gap: Spacing.three,
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  avisoCache: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderWidth: 1,
    borderRadius: 10,
  },
  encabezado: {
    gap: Spacing.half,
  },
  titulo: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: 700,
  },
  total: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.three,
    padding: Spacing.three,
    borderWidth: 1,
    borderRadius: 12,
  },
  totalTexto: {
    gap: Spacing.half,
  },
  totalValor: {
    fontSize: 40,
    lineHeight: 46,
    fontWeight: 700,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
  seccion: {
    gap: Spacing.two,
  },
  tituloSeccion: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: 700,
  },
  vendedor: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderWidth: 1,
    borderRadius: 12,
  },
  filaVendedor: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  nombreVendedor: {
    flexShrink: 1,
  },
  conteos: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.one,
  },
  conteo: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderWidth: 1,
    borderRadius: 999,
  },
});
