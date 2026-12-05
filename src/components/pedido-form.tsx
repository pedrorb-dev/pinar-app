import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { FormField } from '@/components/form-field';
import { SegmentedControl } from '@/components/segmented-control';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { CambiarCampo } from '@/hooks/use-pedido-form';
import { useTheme } from '@/hooks/use-theme';
import type { EstadoPedido, NuevoPedidoInput, TipoPago } from '@/types/pedido';
import type { ErroresPedido } from '@/utils/validar-pedido';

const TIPOS_PAGO: { valor: TipoPago; etiqueta: string }[] = [
  { valor: 'credito', etiqueta: 'Crédito' },
  { valor: 'contado', etiqueta: 'Contado' },
];

const ESTADOS: { valor: EstadoPedido; etiqueta: string }[] = [
  { valor: 'pendiente', etiqueta: 'Pendiente' },
  { valor: 'atrasado', etiqueta: 'Atrasado' },
  { valor: 'completo', etiqueta: 'Completo' },
  { valor: 'cancelado', etiqueta: 'Cancelado' },
];

type PedidoFormProps = {
  valor: NuevoPedidoInput;
  errores: ErroresPedido;
  onCambiar: CambiarCampo;
  /** La pantalla de edición agrega el selector de estado. */
  incluirEstado?: boolean;
  /** Bloquea la captura (p. ej. pedido de otro vendedor). */
  soloLectura?: boolean;
  /** Secciones extra que añaden las pantallas de crear y editar (foto, comentarios). */
  children?: ReactNode;
  /** Captura la ubicación actual y la guarda en `lat`/`lng`. */
  onCapturarUbicacion?: () => void;
  /** Limpia las coordenadas capturadas. */
  onQuitarUbicacion?: () => void;
  /** `true` mientras se obtiene la posición del dispositivo. */
  capturandoUbicacion?: boolean;
  /** Mensaje si la captura de ubicación falló o no hay permiso. */
  errorUbicacion?: string | null;
};

/** Campos compartidos por los formularios de crear y editar pedido. */
export function PedidoForm({
  valor,
  errores,
  onCambiar,
  incluirEstado = false,
  soloLectura = false,
  children,
  onCapturarUbicacion,
  onQuitarUbicacion,
  capturandoUbicacion = false,
  errorUbicacion = null,
}: PedidoFormProps) {
  const theme = useTheme();
  const tieneUbicacion = valor.lat !== null && valor.lng !== null;

  return (
    <View style={styles.formulario}>
      <Seccion titulo="Cliente">
        <FormField
          label="Nombre"
          value={valor.nombre}
          onChangeText={(texto) => onCambiar('nombre', texto)}
          error={errores.nombre}
          readOnly={soloLectura}
          placeholder="Nombre del cliente"
          autoCapitalize="words"
          textContentType="givenName"
        />
        <FormField
          label="Apellidos"
          value={valor.apellidos}
          onChangeText={(texto) => onCambiar('apellidos', texto)}
          error={errores.apellidos}
          readOnly={soloLectura}
          placeholder="Apellidos del cliente"
          autoCapitalize="words"
          textContentType="familyName"
        />
        <FormField
          label="Teléfono"
          value={valor.telefono}
          onChangeText={(texto) => onCambiar('telefono', texto)}
          error={errores.telefono}
          readOnly={soloLectura}
          placeholder="10 dígitos"
          keyboardType="number-pad"
          maxLength={10}
          textContentType="telephoneNumber"
        />
      </Seccion>

      <Seccion titulo="Domicilio">
        <FormField
          label="Calle"
          value={valor.calle}
          onChangeText={(texto) => onCambiar('calle', texto)}
          error={errores.calle}
          readOnly={soloLectura}
          placeholder="Nombre de la calle"
          autoCapitalize="words"
          textContentType="streetAddressLine1"
        />
        <FormField
          label="Colonia"
          value={valor.colonia}
          onChangeText={(texto) => onCambiar('colonia', texto)}
          error={errores.colonia}
          readOnly={soloLectura}
          placeholder="Colonia"
          autoCapitalize="words"
        />
        <FormField
          label="Número de casa"
          value={valor.numeroCasa}
          onChangeText={(texto) => onCambiar('numeroCasa', texto)}
          error={errores.numeroCasa}
          readOnly={soloLectura}
          placeholder="Número o lote"
        />
        <FormField
          label="Horario en que se encuentra"
          value={valor.observaciones}
          onChangeText={(texto) => onCambiar('observaciones', texto)}
          error={errores.observaciones}
          readOnly={soloLectura}
          placeholder="Ej. de 9 a 14 h"
          multiline
          style={styles.multilinea}
        />
      </Seccion>

      <Seccion titulo="Ubicación (para el mapa)">
        {tieneUbicacion ? (
          <ThemedText type="small">
            Latitud {valor.lat?.toFixed(6)} · Longitud {valor.lng?.toFixed(6)}
          </ThemedText>
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            Sin coordenadas. Captura la ubicación del domicilio para verlo en el
            mapa.
          </ThemedText>
        )}

        {errorUbicacion ? (
          <ThemedText type="small" style={{ color: theme.danger }}>
            {errorUbicacion}
          </ThemedText>
        ) : null}

        {soloLectura ? null : (
          <View style={styles.accionesUbicacion}>
            <Pressable
              onPress={onCapturarUbicacion}
              disabled={capturandoUbicacion}
              accessibilityRole="button"
              accessibilityLabel="Usar mi ubicación actual"
              accessibilityState={{
                disabled: capturandoUbicacion,
                busy: capturandoUbicacion,
              }}
              style={({ pressed }) => [
                styles.boton,
                {
                  borderColor: theme.primary,
                  backgroundColor: theme.primary,
                  opacity: capturandoUbicacion ? 0.6 : pressed ? 0.8 : 1,
                },
              ]}>
              {capturandoUbicacion ? (
                <ActivityIndicator
                  size="small"
                  color={theme.primaryContrast}
                />
              ) : (
                <ThemedText
                  type="smallBold"
                  style={{ color: theme.primaryContrast }}>
                  Usar mi ubicación actual
                </ThemedText>
              )}
            </Pressable>

            {tieneUbicacion ? (
              <Pressable
                onPress={onQuitarUbicacion}
                disabled={capturandoUbicacion}
                accessibilityRole="button"
                accessibilityLabel="Quitar ubicación"
                style={({ pressed }) => [
                  styles.boton,
                  {
                    borderColor: theme.border,
                    backgroundColor: theme.background,
                    opacity: capturandoUbicacion ? 0.5 : pressed ? 0.7 : 1,
                  },
                ]}>
                <ThemedText type="smallBold">Quitar</ThemedText>
              </Pressable>
            ) : null}
          </View>
        )}
      </Seccion>

      <Seccion titulo="Pedido">
        <FormField
          label="Artículo"
          value={valor.articulo}
          onChangeText={(texto) => onCambiar('articulo', texto)}
          error={errores.articulo}
          readOnly={soloLectura}
          placeholder="Artículo solicitado"
        />
        <SegmentedControl
          label="Tipo de pago"
          valor={valor.tipoPago}
          opciones={TIPOS_PAGO}
          onChange={(tipo) => onCambiar('tipoPago', tipo)}
          error={errores.tipoPago}
          disabled={soloLectura}
        />
        <FormField
          label="Fecha de entrega"
          value={valor.fechaEntrega}
          onChangeText={(texto) => onCambiar('fechaEntrega', texto)}
          error={errores.fechaEntrega}
          readOnly={soloLectura}
          placeholder="AAAA-MM-DD"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={10}
        />
        {incluirEstado ? (
          <SegmentedControl
            label="Estado"
            valor={valor.estado}
            opciones={ESTADOS}
            onChange={(estado) => onCambiar('estado', estado)}
            error={errores.estado}
            disabled={soloLectura}
          />
        ) : null}
      </Seccion>

      {children}
    </View>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <View style={styles.seccion}>
      <ThemedText style={styles.tituloSeccion}>{titulo}</ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  formulario: {
    gap: Spacing.four,
  },
  seccion: {
    gap: Spacing.two,
  },
  tituloSeccion: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: 700,
  },
  multilinea: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  accionesUbicacion: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  boton: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    borderWidth: 1,
    borderRadius: 999,
  },
});
