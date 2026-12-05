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
  uris: string[];
  onCambiar: (uris: string[]) => void;
  deshabilitado?: boolean;
};

/** Máximo de fotos del domicilio por pedido. */
export const MAX_FOTOS_DOMICILIO = 5;

const OPCIONES_FOTO: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: 0.8,
  // En iOS, exporta una representación compatible (JPEG) en lugar del HEIC
  // original, que no se puede renderizar en Android ni en web (imagen negra).
  preferredAssetRepresentationMode:
    ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

/**
 * Captura o selecciona varias fotos del domicilio (hasta `MAX_FOTOS_DOMICILIO`),
 * las previsualiza en una grilla, permite quitarlas y verlas a pantalla completa.
 * En web solo se ofrece la galería porque el navegador no expone la cámara del
 * sistema mediante `launchCameraAsync` de forma fiable.
 */
export function FotoDomicilio({
  uris,
  onCambiar,
  deshabilitado = false,
}: FotoDomicilioProps) {
  const theme = useTheme();
  const [error, setError] = useState<string | null>(null);
  const [abriendo, setAbriendo] = useState(false);
  const [viendo, setViendo] = useState<number | null>(null);

  const puedeTomarFoto = Platform.OS !== 'web';
  const bloqueado = deshabilitado || abriendo;
  const alcanzoLimite = uris.length >= MAX_FOTOS_DOMICILIO;
  const puedeAgregar = !deshabilitado && !alcanzoLimite;

  const agregar = (uri: string | null | undefined) => {
    if (!uri || uris.length >= MAX_FOTOS_DOMICILIO) return;
    onCambiar([...uris, uri]);
  };

  const tomarFoto = async () => {
    if (bloqueado || !puedeAgregar) return;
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
        agregar(resultado.assets[0]?.uri);
      }
    } catch {
      setError(
        'No se pudo abrir la cámara. Intenta de nuevo o elige de la galería.',
      );
    } finally {
      setAbriendo(false);
    }
  };

  const elegirDeGaleria = async () => {
    if (bloqueado || !puedeAgregar) return;
    setError(null);
    setAbriendo(true);
    try {
      const resultado =
        await ImagePicker.launchImageLibraryAsync(OPCIONES_FOTO);

      if (!resultado.canceled) {
        agregar(resultado.assets[0]?.uri);
      }
    } catch {
      setError('No se pudo abrir la galería. Intenta de nuevo.');
    } finally {
      setAbriendo(false);
    }
  };

  const quitar = (indice: number) => {
    setError(null);
    onCambiar(uris.filter((_, posicion) => posicion !== indice));
  };

  const cerrarVisor = () => setViendo(null);

  const verAnterior = () => {
    setViendo((actual) =>
      actual === null ? null : (actual - 1 + uris.length) % uris.length,
    );
  };

  const verSiguiente = () => {
    setViendo((actual) =>
      actual === null ? null : (actual + 1) % uris.length,
    );
  };

  const fotoVisor = viendo !== null ? uris[viendo] : undefined;
  const puedeNavegar = uris.length > 1;

  return (
    <View style={styles.contenedor}>
      {uris.length === 0 ? (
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
            Aún no hay fotos del domicilio.
          </ThemedText>
        </View>
      ) : (
        <View style={styles.grilla}>
          {uris.map((uri, indice) => (
            <View
              key={`${uri}-${indice}`}
              style={styles.miniaturaContenedor}
            >
              <Pressable
                onPress={() => setViendo(indice)}
                accessibilityRole="imagebutton"
                accessibilityLabel={`Ver foto ${indice + 1} de ${uris.length}`}
              >
                <Image
                  source={{ uri }}
                  accessibilityLabel={`Foto ${indice + 1} del domicilio`}
                  style={[styles.miniatura, { borderColor: theme.border }]}
                />
              </Pressable>
              {deshabilitado ? null : (
                <Pressable
                  onPress={() => quitar(indice)}
                  accessibilityRole="button"
                  accessibilityLabel={`Quitar foto ${indice + 1}`}
                  style={({ pressed }) => [
                    styles.quitar,
                    { opacity: pressed ? 0.6 : 1 },
                  ]}
                >
                  <SymbolView
                    name={{ ios: 'xmark', android: 'close', web: 'close' }}
                    tintColor="#FFFFFF"
                    size={16}
                  />
                </Pressable>
              )}
            </View>
          ))}
        </View>
      )}

      {uris.length > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {uris.length} de {MAX_FOTOS_DOMICILIO} fotos
        </ThemedText>
      ) : null}

      {puedeAgregar ? (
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
      ) : !deshabilitado && alcanzoLimite ? (
        <ThemedText type="small" themeColor="textSecondary">
          Llegaste al límite de {MAX_FOTOS_DOMICILIO} fotos. Quita una para
          agregar otra.
        </ThemedText>
      ) : null}

      {error ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error}
        </ThemedText>
      ) : null}

      <Modal
        visible={fotoVisor != null}
        animationType="fade"
        onRequestClose={cerrarVisor}
      >
        <View style={styles.visor}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={cerrarVisor}
            accessibilityLabel="Cerrar visor de foto"
          />
          {fotoVisor ? (
            <Image
              source={{ uri: fotoVisor }}
              resizeMode="contain"
              pointerEvents="none"
              accessibilityLabel="Foto del domicilio a pantalla completa"
              style={styles.visorFoto}
            />
          ) : null}

          {puedeNavegar ? (
            <>
              <Pressable
                onPress={verAnterior}
                accessibilityRole="button"
                accessibilityLabel="Foto anterior"
                style={({ pressed }) => [
                  styles.flecha,
                  styles.flechaIzquierda,
                  { opacity: pressed ? 0.6 : 1 },
                ]}
              >
                <SymbolView
                  name={{
                    ios: 'chevron.left',
                    android: 'chevron_left',
                    web: 'chevron_left',
                  }}
                  tintColor="#FFFFFF"
                  size={28}
                />
              </Pressable>
              <Pressable
                onPress={verSiguiente}
                accessibilityRole="button"
                accessibilityLabel="Foto siguiente"
                style={({ pressed }) => [
                  styles.flecha,
                  styles.flechaDerecha,
                  { opacity: pressed ? 0.6 : 1 },
                ]}
              >
                <SymbolView
                  name={{
                    ios: 'chevron.right',
                    android: 'chevron_right',
                    web: 'chevron_right',
                  }}
                  tintColor="#FFFFFF"
                  size={28}
                />
              </Pressable>
            </>
          ) : null}

          <View style={styles.visorPie} pointerEvents="box-none">
            <ThemedText type="small" style={styles.visorContador}>
              {(viendo ?? 0) + 1} de {uris.length}
            </ThemedText>
            <Pressable
              onPress={cerrarVisor}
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
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    gap: Spacing.two,
  },
  grilla: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  miniaturaContenedor: {
    flexBasis: '47%',
    flexGrow: 1,
    maxWidth: '48%',
  },
  miniatura: {
    width: '100%',
    height: 130,
    borderWidth: 1,
    borderRadius: 10,
  },
  quitar: {
    position: 'absolute',
    top: Spacing.one,
    right: Spacing.one,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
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
  flecha: {
    position: 'absolute',
    top: '50%',
    marginTop: -24,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  flechaIzquierda: {
    left: Spacing.two,
  },
  flechaDerecha: {
    right: Spacing.two,
  },
  visorPie: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: Spacing.six,
    alignItems: 'center',
    gap: Spacing.two,
  },
  visorContador: {
    color: '#FFFFFF',
  },
  visorCerrar: {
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
