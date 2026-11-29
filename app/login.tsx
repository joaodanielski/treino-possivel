import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../lib/supabase";

export default function LoginScreen() {
  const router = useRouter();
  const [modoCadastro, setModoCadastro] = useState(false);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [carregando, setCarregando] = useState(false);

  const autenticar = async () => {
    const emailLimpo = email.trim();
    if (!emailLimpo || !senha) {
      Alert.alert("Atenção", "Preencha e-mail e senha.");
      return;
    }

    setCarregando(true);
    try {
      if (modoCadastro) {
        const { data, error } = await supabase.auth.signUp({
          email: emailLimpo,
          password: senha,
          options: {
            data: { name: nome.trim() || "Atleta" },
          },
        });
        if (error) throw error;

        if (data.user && data.session) {
          await supabase.from("profiles").upsert({
            id: data.user.id,
            name: nome.trim() || "Atleta",
            goal: "Condicionamento e consistência",
          });
          router.replace("/(tabs)");
        } else {
          Alert.alert(
            "Cadastro enviado",
            "Verifique seu e-mail para confirmar a conta e depois faça login.",
          );
          setModoCadastro(false);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: emailLimpo,
          password: senha,
        });
        if (error) throw error;

        router.replace("/(tabs)");
      }
    } catch (err: any) {
      Alert.alert(
        "Falha na autenticação",
        err?.message || "Verifique seus dados.",
      );
    } finally {
      setCarregando(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="flex-1 bg-gray-900 justify-center px-6"
    >
      <View className="items-center mb-8">
        <View className="bg-blue-500/20 w-16 h-16 rounded-2xl items-center justify-center mb-3">
          <Ionicons name="barbell-outline" size={32} color="#60a5fa" />
        </View>
        <Text className="text-3xl font-bold text-gray-50">Treino Possível</Text>
        <Text className="text-gray-400 mt-1 text-center">
          {modoCadastro
            ? "Crie sua conta para salvar seus treinos na nuvem"
            : "Entre para acessar seus treinos"}
        </Text>
      </View>

      {modoCadastro && (
        <View className="mb-4">
          <Text className="text-gray-300 font-semibold mb-1 ml-1">Nome</Text>
          <TextInput
            className="bg-gray-950 border border-gray-800 rounded-xl p-4 text-base text-gray-100"
            placeholder="Seu nome"
            placeholderTextColor="#6b7280"
            value={nome}
            onChangeText={setNome}
          />
        </View>
      )}

      <View className="mb-4">
        <Text className="text-gray-300 font-semibold mb-1 ml-1">E-mail</Text>
        <TextInput
          className="bg-gray-950 border border-gray-800 rounded-xl p-4 text-base text-gray-100"
          placeholder="voce@exemplo.com"
          placeholderTextColor="#6b7280"
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
        />
      </View>

      <View className="mb-6">
        <Text className="text-gray-300 font-semibold mb-1 ml-1">Senha</Text>
        <TextInput
          className="bg-gray-950 border border-gray-800 rounded-xl p-4 text-base text-gray-100"
          placeholder="••••••••"
          placeholderTextColor="#6b7280"
          secureTextEntry
          value={senha}
          onChangeText={setSenha}
        />
      </View>

      <TouchableOpacity
        disabled={carregando}
        onPress={autenticar}
        className="bg-blue-600 py-4 rounded-xl items-center justify-center mb-4"
      >
        {carregando ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text className="text-white font-bold text-lg">
            {modoCadastro ? "Cadastrar" : "Entrar"}
          </Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => setModoCadastro(!modoCadastro)}
        className="items-center py-2"
      >
        <Text className="text-blue-400 font-semibold">
          {modoCadastro
            ? "Já tem conta? Fazer login"
            : "Ainda não tem conta? Cadastre-se"}
        </Text>
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
}
