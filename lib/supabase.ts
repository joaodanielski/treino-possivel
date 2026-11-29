import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

// Em ambiente SSR (ex.: build web no Node), evita acessar window/AsyncStorage
const isServer = typeof window === "undefined";

const storageAdapter = {
  getItem: async (key: string) => {
    if (isServer && Platform.OS === "web") return null;
    return AsyncStorage.getItem(key);
  },
  setItem: async (key: string, value: string) => {
    if (isServer && Platform.OS === "web") return;
    await AsyncStorage.setItem(key, value);
  },
  removeItem: async (key: string) => {
    if (isServer && Platform.OS === "web") return;
    await AsyncStorage.removeItem(key);
  },
};

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: storageAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Mantém a sessão atualizada quando o app volta ao primeiro plano no mobile
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
