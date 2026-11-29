import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export type ResultadoLembrete =
  | { ok: true; mensagem: string }
  | {
      ok: false;
      motivo: "permissao_negada" | "indisponivel";
      mensagem: string;
    };

export async function agendarLembreteTreino(
  hora = 18,
  minuto = 0,
): Promise<ResultadoLembrete> {
  if (Platform.OS === "web") {
    return {
      ok: false,
      motivo: "indisponivel",
      mensagem:
        "Notificações agendadas estão disponíveis apenas no dispositivo móvel (Expo Go).",
    };
  }

  const permissaoAtual = await Notifications.getPermissionsAsync();
  let statusFinal = permissaoAtual.status;

  if (statusFinal !== "granted") {
    const solicitacao = await Notifications.requestPermissionsAsync();
    statusFinal = solicitacao.status;
  }

  // Trata explicitamente o caso em que o usuário nega a permissão
  if (statusFinal !== "granted") {
    return {
      ok: false,
      motivo: "permissao_negada",
      mensagem:
        "Permissão de notificações negada. Ative nas configurações do aparelho se quiser receber lembretes diários.",
    };
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("lembretes-treino", {
      name: "Lembretes de Treino",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  await Notifications.cancelAllScheduledNotificationsAsync();

  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Hora do seu Treino Possível!",
      body: "Que tal gerar e concluir seu treino de hoje?",
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: hora,
      minute: minuto,
    },
  });

  const hh = String(hora).padStart(2, "0");
  const mm = String(minuto).padStart(2, "0");
  return {
    ok: true,
    mensagem: `Lembrete diário ativado para as ${hh}:${mm}.`,
  };
}

export async function cancelarLembretesTreino(): Promise<void> {
  if (Platform.OS === "web") return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
