import { Redirect } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { FormField } from '@/components/form-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';

export default function LoginScreen() {
  const theme = useTheme();
  const { sesion, cargando, iniciarSesion } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (cargando) {
    return (
      <ThemedView style={[styles.pantalla, styles.centro]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </ThemedView>
    );
  }

  if (sesion) {
    return <Redirect href="/(tabs)" />;
  }

  const onSubmit = async () => {
    if (enviando) return;
    setError(null);

    const emailLimpio = email.trim();
    if (!emailLimpio || !password) {
      setError('Ingresa tu correo y contraseña.');
      return;
    }

    setEnviando(true);
    const mensajeError = await iniciarSesion(emailLimpio, password);
    setEnviando(false);

    if (mensajeError) {
      setError(mensajeError);
    }
  };

  return (
    <ThemedView style={styles.pantalla}>
      <KeyboardAvoidingView
        style={styles.pantalla}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.contenido}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.encabezado}>
            <ThemedText style={styles.titulo}>Iniciar sesión</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Accede con tu correo y contraseña.
            </ThemedText>
          </View>

          {error ? (
            <View
              style={[
                styles.banner,
                { borderColor: theme.danger, backgroundColor: theme.backgroundElement },
              ]}
            >
              <ThemedText type="small" style={{ color: theme.danger }}>
                {error}
              </ThemedText>
            </View>
          ) : null}

          <View style={styles.formulario}>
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
              textContentType="password"
              autoComplete="password"
              placeholder="Tu contraseña"
            />
          </View>

          <Pressable
            onPress={onSubmit}
            disabled={enviando}
            accessibilityRole="button"
            accessibilityLabel="Iniciar sesión"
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
                Entrar
              </ThemedText>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  pantalla: {
    flex: 1,
  },
  centro: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  contenido: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: Spacing.four,
    padding: Spacing.four,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  encabezado: {
    gap: Spacing.one,
  },
  titulo: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: 700,
  },
  formulario: {
    gap: Spacing.three,
  },
  banner: {
    padding: Spacing.two,
    borderWidth: 1,
    borderRadius: 10,
  },
  boton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
});
