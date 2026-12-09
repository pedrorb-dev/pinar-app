import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Faltan EXPO_PUBLIC_SUPABASE_URL o EXPO_PUBLIC_SUPABASE_ANON_KEY en el entorno.',
  );
}

/**
 * El cliente de Supabase inicializa la sesión apenas se crea y llama a
 * `storage.getItem`. En el export del servidor (SSR de Expo Router) no existe
 * `window`, y el shim web de AsyncStorage lo usa, así que ahí se sustituye por
 * un almacén vacío. En Android/iOS y en el navegador se sigue usando
 * AsyncStorage normal.
 */
const almacenamiento =
  typeof window === 'undefined'
    ? {
        getItem: async () => null,
        setItem: async () => {},
        removeItem: async () => {},
      }
    : AsyncStorage;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: almacenamiento,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
