import * as ImagePicker from 'expo-image-picker';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type FotoDomicilioProps = {
  uri: string | null;
  onCambiar: (uri: string | null) => void;
  deshabilitado?: boolean;
};

const OPCIONES_FOTO: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: 0.8,
  // En iOS, exporta una representación compatible (JPEG) en lugar del HEIC
  // original, que no se puede renderizar en Android ni en web (imagen negra).
  preferredAssetRepresentationMode:
    ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

/**
 * Captura o selecciona la foto del domicilio, la previsualiza y permite quitarla.
 * En web solo se ofrece la galería porque el navegador no expone la cámara del
 * sistema mediante `launchCameraAsync` de forma fiable.
 */
export function FotoDomicilio({
  uri,
  onCambiar,
  deshabilitado = false,
}: FotoDomicilioProps) {
  const theme = useTheme();
  const [error, setError] = useState<string | null>(null);
  const [abriendo, setAbriendo] = useState(false);
  const [viendo, setViendo] = useState(false);

  const puedeTomarFoto = Platform.OS !== 'web';
  const bloqueado = deshabilitado || abriendo;

  const tomarFoto = async () => {
    if (bloqueado) return;
    setError(null);

    if (!puedeTomarFoto) {
      await elegirDeGaleria();
      return;
    }

    setAbriendo(true);
    try {
      const permiso = await ImagePicker.requestCameraPermissionsAsync();

      if (!permiso.granted) {
        setError(
          'No se otorgó permiso para usar la cámara. Puedes elegir la foto desde la galería.',
        );
        return;
      }

      const resultado = await ImagePicker.launchCameraAsync(OPCIONES_FOTO);

      if (!resultado.canceled) {
        onCambiar(resultado.assets[0]?.uri ?? null);
      }
    } catch {
      setError('No se pudo abrir la cámara. Intenta de nuevo o elige de la galería.');
    } finally {
      setAbriendo(false);
    }
  };

  const elegirDeGaleria = async () => {
    if (bloqueado) return;
    setError(null);
    setAbriendo(true);
    try {
      const resultado =
        await ImagePicker.launchImageLibraryAsync(OPCIONES_FOTO);

      if (!resultado.canceled) {
        onCambiar(resultado.assets[0]?.uri ?? null);
      }
    } catch {
      setError('No se pudo abrir la galería. Intenta de nuevo.');
    } finally {
      setAbriendo(false);
    }
  };

  const quitar = () => {
    setError(null);
    onCambiar(null);
  };

  return (
    <View style={styles.contenedor}>
      {uri ? (
        <>
          <Pressable
            onPress={() => setViendo(true)}
            accessibilityRole="imagebutton"
            accessibilityLabel="Ver foto completa"
          >
            <Image
              source={{ uri }}
              accessibilityLabel="Foto del domicilio"
              style={[styles.foto, { borderColor: theme.border }]}
            />
          </Pressable>
          {deshabilitado ? null : (
            <Pressable
              onPress={quitar}
              accessibilityRole="button"
              accessibilityLabel="Quitar foto del domicilio"
              style={({ pressed }) => [
                styles.boton,
                styles.botonQuitar,
                {
                  borderColor: theme.danger,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <ThemedText type="smallBold" style={{ color: theme.danger }}>
                Quitar foto
              </ThemedText>
            </Pressable>
          )}

          <Modal
            visible={viendo}
            animationType="fade"
            onRequestClose={() => setViendo(false)}
          >
            <Pressable
              style={styles.visor}
              onPress={() => setViendo(false)}
              accessibilityLabel="Cerrar visor de foto"
            >
              <Image
                source={{ uri }}
                resizeMode="contain"
                accessibilityLabel="Foto del domicilio a pantalla completa"
                style={styles.visorFoto}
              />
              <Pressable
                onPress={() => setViendo(false)}
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
                style={({ pressed }) => [
                  styles.visorCerrar,
                  { opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <ThemedText type="smallBold" style={styles.visorCerrarTexto}>
                  Cerrar
                </ThemedText>
              </Pressable>
            </Pressable>
          </Modal>
        </>
      ) : (
        <View
          style={[
            styles.vacio,
            {
              borderColor: theme.border,
              backgroundColor: theme.backgroundElement,
            },
          ]}
        >
          <SymbolView
            name={{ ios: 'camera', android: 'camera_alt', web: 'camera_alt' }}
            tintColor={theme.textSecondary}
            size={28}
          />
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={styles.vacioTexto}
          >
            Aún no hay foto del domicilio.
          </ThemedText>
        </View>
      )}

      {deshabilitado ? null : (
        <View style={styles.botones}>
          {puedeTomarFoto ? (
            <Pressable
              onPress={tomarFoto}
              disabled={bloqueado}
              accessibilityRole="button"
              accessibilityLabel="Tomar foto del domicilio"
              accessibilityState={{ disabled: bloqueado, busy: abriendo }}
              style={({ pressed }) => [
                styles.boton,
                {
                  borderColor: theme.border,
                  backgroundColor: theme.backgroundElement,
                  opacity: bloqueado ? 0.5 : pressed ? 0.7 : 1,
                },
              ]}
            >
              <ThemedText type="smallBold">Tomar foto</ThemedText>
            </Pressable>
          ) : null}

          <Pressable
            onPress={elegirDeGaleria}
            disabled={bloqueado}
            accessibilityRole="button"
            accessibilityLabel="Elegir foto de la galería"
            accessibilityState={{ disabled: bloqueado, busy: abriendo }}
            style={({ pressed }) => [
              styles.boton,
              {
                borderColor: theme.border,
                backgroundColor: theme.backgroundElement,
                opacity: bloqueado ? 0.5 : pressed ? 0.7 : 1,
              },
            ]}
          >
            <ThemedText type="smallBold">Elegir de galería</ThemedText>
          </Pressable>
        </View>
      )}

      {error ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    gap: Spacing.two,
  },
  foto: {
    width: '100%',
    height: 180,
    borderWidth: 1,
    borderRadius: 10,
  },
  vacio: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    padding: Spacing.four,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 10,
  },
  vacioTexto: {
    maxWidth: 320,
    textAlign: 'center',
  },
  botones: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  boton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    borderWidth: 1,
    borderRadius: 999,
  },
  botonQuitar: {
    alignSelf: 'flex-start',
  },
  visor: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000000',
  },
  visorFoto: {
    width: '100%',
    height: '100%',
  },
  visorCerrar: {
    position: 'absolute',
    bottom: Spacing.six,
    alignSelf: 'center',
    minWidth: 120,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  visorCerrarTexto: {
    color: '#FFFFFF',
  },
});
