import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import {
  darDeBajaVendedor,
  obtenerVendedor,
  reactivarVendedor,
  type VendedorListado,
} from '@/data/vendedores-repository';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { formatearFechaHora } from '@/utils/fecha';

export default function DetalleUsuarioScreen() {
  const theme = useTheme();
  const { rol, perfil } = useAuth();
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : params.id?.[0];

  const [usuario, setUsuario] = useState<VendedorListado | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [confirmandoBaja, setConfirmandoBaja] = useState(false);

  const cargar = useCallback(async (mostrarCarga = true) => {
    if (!id) {
      setError('No se encontró el usuario.');
      setCargando(false);
      return;
    }

    if (mostrarCarga) setCargando(true);
    setError(null);
    try {
      const data = await obtenerVendedor(id);
      if (!data) {
        setError('No se encontró el usuario.');
        setUsuario(null);
      } else {
        setUsuario(data);
      }
    } catch (causa: unknown) {
      setError(
        causa instanceof Error ? causa.message : 'No se pudo cargar el usuario.',
      );
    } finally {
      setCargando(false);
    }
  }, [id]);

  useEffect(() => {
    if (rol !== 'admin') return;
    let cancelled = false;
    void (async () => {
      try {
        const data = id ? await obtenerVendedor(id) : null;
        if (cancelled) return;
        if (!data) {
          setError(id ? 'No se encontró el usuario.' : 'No se encontró el usuario.');
          setUsuario(null);
        } else {
          setError(null);
          setUsuario(data);
        }
      } catch (causa: unknown) {
        if (!cancelled) {
          setError(
            causa instanceof Error ? causa.message : 'No se pudo cargar el usuario.',
          );
        }
      } finally {
        if (!cancelled) setCargando(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rol, id]);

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

  if (cargando) {
    return (
      <ThemedView style={styles.centro}>
        <ActivityIndicator color={theme.primary} />
        <ThemedText type="small" themeColor="textSecondary">
          Cargando usuario…
        </ThemedText>
      </ThemedView>
    );
  }

  if (error || !usuario) {
    return (
      <ThemedView style={styles.centro}>
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error ?? 'No se encontró el usuario.'}
        </ThemedText>
        <Pressable
          onPress={() => void cargar()}
          accessibilityRole="button"
          style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
        >
          <ThemedText type="smallBold" style={{ color: theme.primary }}>
            Reintentar
          </ThemedText>
        </Pressable>
      </ThemedView>
    );
  }

  const esPropio = perfil?.id === usuario.id;
  const puedeDarDeBaja = usuario.activo && !esPropio;
  const puedeReactivar = !usuario.activo;

  const confirmarBaja = async () => {
    if (procesando) return;
    setProcesando(true);
    setErrorAccion(null);
    try {
      await darDeBajaVendedor(usuario.id);
      setConfirmandoBaja(false);
      await cargar();
    } catch (causa: unknown) {
      setErrorAccion(
        causa instanceof Error ? causa.message : 'No se pudo dar de baja al usuario.',
      );
    } finally {
      setProcesando(false);
    }
  };

  const onReactivar = async () => {
    if (procesando) return;
    setProcesando(true);
    setErrorAccion(null);
    try {
      await reactivarVendedor(usuario.id);
      await cargar();
    } catch (causa: unknown) {
      setErrorAccion(
        causa instanceof Error ? causa.message : 'No se pudo reactivar al usuario.',
      );
    } finally {
      setProcesando(false);
    }
  };

  const estadoColor = usuario.activo ? theme.success : theme.danger;
  const estadoTexto = usuario.activo ? 'Activo' : 'Baja';

  return (
    <ThemedView style={styles.pantalla}>
      <ScrollView contentContainerStyle={styles.contenido}>
        <View
          style={[
            styles.tarjeta,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}
        >
          <View style={styles.encabezado}>
            <ThemedText style={styles.nombre}>{usuario.nombre}</ThemedText>
            <View
              style={[
                styles.badge,
                { borderColor: estadoColor, backgroundColor: theme.backgroundSelected },
              ]}
            >
              <ThemedText type="smallBold" style={{ color: estadoColor }}>
                {estadoTexto}
              </ThemedText>
            </View>
          </View>

          <Campo etiqueta="Correo" valor={usuario.email ?? 'Sin correo'} />
          <Campo etiqueta="Rol" valor={usuario.rol === 'admin' ? 'Administrador' : 'Vendedor'} />
          <Campo etiqueta="Fecha de alta" valor={formatearFechaHora(usuario.creadoEn)} />
          <Campo etiqueta="Estado" valor={estadoTexto} />
          {!usuario.activo && usuario.bajaEn ? (
            <Campo etiqueta="Fecha de baja" valor={formatearFechaHora(usuario.bajaEn)} />
          ) : null}
        </View>

        {errorAccion ? (
          <View
            style={[
              styles.banner,
              { borderColor: theme.danger, backgroundColor: theme.backgroundElement },
            ]}
          >
            <ThemedText type="small" style={{ color: theme.danger }}>
              {errorAccion}
            </ThemedText>
          </View>
        ) : null}

        {puedeDarDeBaja ? (
          <Pressable
            onPress={() => setConfirmandoBaja(true)}
            disabled={procesando}
            accessibilityRole="button"
            accessibilityLabel="Dar de baja usuario"
            style={({ pressed }) => [
              styles.boton,
              {
                backgroundColor: theme.danger,
                opacity: procesando ? 0.6 : pressed ? 0.8 : 1,
              },
            ]}
          >
            <ThemedText type="smallBold" style={{ color: theme.primaryContrast }}>
              Dar de baja
            </ThemedText>
          </Pressable>
        ) : null}

        {puedeReactivar ? (
          <Pressable
            onPress={() => void onReactivar()}
            disabled={procesando}
            accessibilityRole="button"
            accessibilityLabel="Reactivar usuario"
            accessibilityState={{ disabled: procesando, busy: procesando }}
            style={({ pressed }) => [
              styles.boton,
              {
                backgroundColor: theme.primary,
                opacity: procesando ? 0.6 : pressed ? 0.8 : 1,
              },
            ]}
          >
            {procesando ? (
              <ActivityIndicator color={theme.primaryContrast} />
            ) : (
              <ThemedText type="smallBold" style={{ color: theme.primaryContrast }}>
                Reactivar
              </ThemedText>
            )}
          </Pressable>
        ) : null}

        {esPropio && usuario.activo ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.nota}>
            No puedes darte de baja a ti mismo.
          </ThemedText>
        ) : null}
      </ScrollView>

      <Modal
        visible={confirmandoBaja}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!procesando) setConfirmandoBaja(false);
        }}
      >
        <View style={styles.modalFondo}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!procesando) setConfirmandoBaja(false);
            }}
            accessibilityLabel="Cerrar confirmación"
          />
          <View style={[styles.modalTarjeta, { backgroundColor: theme.background }]}>
            <ThemedText style={styles.modalTitulo}>¿Dar de baja a este usuario?</ThemedText>
            <ThemedText themeColor="textSecondary">
              {usuario.nombre} no podrá iniciar sesión hasta que lo reactives.
            </ThemedText>
            <View style={styles.modalAcciones}>
              <Pressable
                onPress={() => setConfirmandoBaja(false)}
                disabled={procesando}
                accessibilityRole="button"
                accessibilityLabel="Cancelar"
                style={({ pressed }) => [
                  styles.modalBoton,
                  {
                    backgroundColor: theme.backgroundElement,
                    borderColor: theme.border,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <ThemedText type="smallBold">Cancelar</ThemedText>
              </Pressable>
              <Pressable
                onPress={() => void confirmarBaja()}
                disabled={procesando}
                accessibilityRole="button"
                accessibilityLabel="Confirmar baja"
                accessibilityState={{ disabled: procesando, busy: procesando }}
                style={({ pressed }) => [
                  styles.modalBoton,
                  {
                    backgroundColor: theme.danger,
                    borderColor: theme.danger,
                    opacity: procesando ? 0.6 : pressed ? 0.8 : 1,
                  },
                ]}
              >
                {procesando ? (
                  <ActivityIndicator color={theme.primaryContrast} />
                ) : (
                  <ThemedText type="smallBold" style={{ color: theme.primaryContrast }}>
                    Dar de baja
                  </ThemedText>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ThemedView>
  );
}

function Campo({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <View style={styles.campo}>
      <ThemedText type="small" themeColor="textSecondary">
        {etiqueta}
      </ThemedText>
      <ThemedText type="default">{valor}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: {
    flex: 1,
  },
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    padding: Spacing.four,
  },
  contenido: {
    gap: Spacing.three,
    padding: Spacing.four,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  tarjeta: {
    gap: Spacing.three,
    padding: Spacing.four,
    borderRadius: 16,
    borderWidth: 1,
  },
  encabezado: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  nombre: {
    flex: 1,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: 700,
  },
  badge: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: 999,
    borderWidth: 1,
  },
  campo: {
    gap: 2,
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
  nota: {
    textAlign: 'center',
  },
  modalFondo: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  modalTarjeta: {
    width: '100%',
    maxWidth: 400,
    gap: Spacing.two,
    padding: Spacing.four,
    borderRadius: 16,
  },
  modalTitulo: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: 700,
  },
  modalAcciones: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  modalBoton: {
    minHeight: 40,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderWidth: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
