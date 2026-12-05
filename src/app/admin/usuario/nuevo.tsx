import { router } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { FormField } from '@/components/form-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { crearVendedor } from '@/data/vendedores-repository';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import type { RolUsuario } from '@/types/pedido';

const ROLES: { valor: RolUsuario; etiqueta: string }[] = [
  { valor: 'vendedor', etiqueta: 'Vendedor' },
  { valor: 'admin', etiqueta: 'Admin' },
];

export default function NuevoUsuarioScreen() {
  const theme = useTheme();
  const headerHeight = useHeaderHeight();
  const { rol } = useAuth();

  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rolNuevo, setRolNuevo] = useState<RolUsuario>('vendedor');
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);

  if (rol !== 'admin') {
    return (
      <ThemedView style={styles.pantalla}>
        <EmptyState
          titulo="Solo administradores"
          mensaje="Esta sección está disponible únicamente para administradores."
        />
      </ThemedView>
    );
  }

  const onSubmit = async () => {
    if (enviando) return;
    setErrorForm(null);

    const nombreLimpio = nombre.trim();
    const emailLimpio = email.trim();
    if (!nombreLimpio || !emailLimpio || !password) {
      setErrorForm('Completa nombre, correo y contraseña.');
      return;
    }
    if (password.length < 6) {
      setErrorForm('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setEnviando(true);
    try {
      await crearVendedor(emailLimpio, password, nombreLimpio, rolNuevo);
      router.back();
    } catch (causa: unknown) {
      setErrorForm(
        causa instanceof Error ? causa.message : 'No se pudo crear el usuario.',
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <ThemedView style={styles.pantalla}>
      <KeyboardAvoidingView
        style={styles.pantalla}
        behavior="padding"
        keyboardVerticalOffset={headerHeight}
      >
        <ScrollView
          contentContainerStyle={styles.contenido}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.seccion}>
            <ThemedText style={styles.titulo}>Alta de usuario</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Crea un vendedor o administrador. Recibirá un correo para confirmar su cuenta.
            </ThemedText>

            {errorForm ? (
              <View
                style={[
                  styles.banner,
                  { borderColor: theme.danger, backgroundColor: theme.backgroundElement },
                ]}
              >
                <ThemedText type="small" style={{ color: theme.danger }}>
                  {errorForm}
                </ThemedText>
              </View>
            ) : null}

            <View style={styles.formulario}>
              <FormField
                label="Nombre"
                value={nombre}
                onChangeText={setNombre}
                placeholder="Nombre del usuario"
                autoCapitalize="words"
              />
              <FormField
                label="Correo"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
                placeholder="correo@ejemplo.com"
              />
              <FormField
                label="Contraseña"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                textContentType="newPassword"
                autoComplete="new-password"
                placeholder="Mínimo 6 caracteres"
              />

              <View style={styles.campoRol}>
                <ThemedText type="smallBold">Rol</ThemedText>
                <View
                  style={[
                    styles.segmented,
                    { backgroundColor: theme.backgroundElement, borderColor: theme.border },
                  ]}
                >
                  {ROLES.map((opcion) => {
                    const activa = opcion.valor === rolNuevo;
                    return (
                      <Pressable
                        key={opcion.valor}
                        onPress={() => setRolNuevo(opcion.valor)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: activa }}
                        style={[
                          styles.segmentedBtn,
                          activa && { backgroundColor: theme.primary },
                        ]}
                      >
                        <ThemedText
                          type="smallBold"
                          style={{ color: activa ? theme.primaryContrast : theme.textSecondary }}
                        >
                          {opcion.etiqueta}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            <Pressable
              onPress={onSubmit}
              disabled={enviando}
              accessibilityRole="button"
              accessibilityLabel="Crear usuario"
              accessibilityState={{ disabled: enviando, busy: enviando }}
              style={({ pressed }) => [
                styles.boton,
                {
                  backgroundColor: theme.primary,
                  opacity: enviando ? 0.6 : pressed ? 0.8 : 1,
                },
              ]}
            >
              {enviando ? (
                <ActivityIndicator color={theme.primaryContrast} />
              ) : (
                <ThemedText type="smallBold" style={{ color: theme.primaryContrast }}>
                  Crear usuario
                </ThemedText>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  pantalla: {
    flex: 1,
  },
  contenido: {
    gap: Spacing.five,
    padding: Spacing.four,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  seccion: {
    gap: Spacing.three,
  },
  titulo: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: 700,
  },
  formulario: {
    gap: Spacing.three,
  },
  campoRol: {
    gap: Spacing.one,
  },
  segmented: {
    flexDirection: 'row',
    padding: Spacing.half,
    borderRadius: 10,
    borderWidth: 1,
    gap: Spacing.half,
  },
  segmentedBtn: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  banner: {
    padding: Spacing.two,
    borderWidth: 1,
    borderRadius: 10,
    gap: Spacing.one,
  },
  boton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
});
