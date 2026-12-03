import { Tabs } from "expo-router";
import { SymbolView } from "expo-symbols";

import { RolSwitch } from "@/components/rol-switch";
import { Colors, Spacing } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { useRol } from "@/hooks/use-rol";

export default function TabsLayout() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === "dark" ? "dark" : "light"];
  const { rol } = useRol();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          paddingTop: Spacing.one,
        },
        headerStyle: {
          backgroundColor: colors.background,
        },
        headerTintColor: colors.text,
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "Dashboard",
          href: rol === "admin" ? "/dashboard" : null,
          tabBarIcon: ({ color, size }) => (
            <SymbolView
              name={{
                ios: "chart.bar",
                android: "dashboard",
                web: "dashboard",
              }}
              tintColor={color}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          title: "Pedidos",
          headerRight: () => <RolSwitch />,
          tabBarIcon: ({ color, size }) => (
            <SymbolView
              name={{
                ios: "shippingbox",
                android: "receipt_long",
                web: "receipt_long",
              }}
              tintColor={color}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="historial"
        options={{
          title: "Historial",
          tabBarIcon: ({ color, size }) => (
            <SymbolView
              name={{
                ios: "clock.arrow.circlepath",
                android: "history",
                web: "history",
              }}
              tintColor={color}
              size={size}
            />
          ),
        }}
      />
    </Tabs>
  );
}
