import "../global.css";
import { useEffect, useState } from "react";
import { View, ActivityIndicator } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [carregandoSessao, setCarregandoSessao] = useState(true);
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setCarregandoSessao(false);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, novaSessao) => {
        setSession(novaSessao);
        setCarregandoSessao(false);
      },
    );

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (carregandoSessao) return;

    const naTelaLogin = segments[0] === "login";

    if (!session && !naTelaLogin) {
      router.replace("/login");
    } else if (session && naTelaLogin) {
      router.replace("/(tabs)");
    }
  }, [session, carregandoSessao, segments]);

  return (
    <>
      <StatusBar style="light" />
      {/* Na web, limita a largura à de um celular e centraliza; no celular não muda nada. */}
      <View
        style={{ flex: 1, backgroundColor: "#030712", alignItems: "center" }}
      >
        <View style={{ flex: 1, width: "100%", maxWidth: 480 }}>
          {carregandoSessao ? (
            <View className="flex-1 justify-center items-center bg-[#111827]">
              <ActivityIndicator size="large" color="#3b82f6" />
            </View>
          ) : (
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: "#030712" },
                headerTintColor: "#f9fafb",
                contentStyle: { backgroundColor: "#111827" },
                headerBackTitle: "Voltar",
                // headerBackTitleVisible: false, // Descomente esta linha se quiser exibir APENAS a seta (<) sem texto
              }}
            >
              <Stack.Screen name="login" options={{ headerShown: false }} />
              <Stack.Screen
                name="(tabs)"
                options={{
                  headerShown: false,
                  title: "Início", // Define o nome da rota pai para não assumir "(tabs)"
                }}
              />
              <Stack.Screen
                name="treino/geracao-ia"
                options={{ presentation: "modal", headerShown: false }}
              />
              <Stack.Screen
                name="treino/plano"
                options={{ title: "Plano de treino" }}
              />
              <Stack.Screen
                name="treino/execucao"
                options={{
                  presentation: "modal",
                  headerShown: false,
                  gestureEnabled: false,
                }}
              />
              <Stack.Screen
                name="treino/[id]"
                options={{ title: "Detalhes do treino" }}
              />
              <Stack.Screen name="+not-found" />
            </Stack>
          )}
        </View>
      </View>
    </>
  );
}
