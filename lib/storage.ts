import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "./supabase";
import {
  OBJETIVOS,
  type Objetivo,
  type Perfil,
  type TreinoRegistro,
} from "./types";

const CHAVE_PERFIL_PREFIX = "@treino_possivel/perfil_v2";
const CHAVE_HISTORICO_PREFIX = "@treino_possivel/historico_v2";

export const PERFIL_PADRAO: Perfil = {
  nome: "",
  objetivo: "Hipertrofia",
  diasPorSemana: 3,
  minutosPorDia: 45,
  equipamentos: ["Peso corporal"],
};

async function obterUsuarioId(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session?.user?.id) return session.user.id;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

function chavePerfil(userId: string | null) {
  return `${CHAVE_PERFIL_PREFIX}:${userId ?? "anon"}`;
}

function chaveHistorico(userId: string | null) {
  return `${CHAVE_HISTORICO_PREFIX}:${userId ?? "anon"}`;
}

function normalizarObjetivo(valor: unknown): Objetivo {
  if (
    typeof valor === "string" &&
    (OBJETIVOS as readonly string[]).includes(valor)
  ) {
    return valor as Objetivo;
  }
  return PERFIL_PADRAO.objetivo;
}

function mapearLinhaParaTreino(row: any): TreinoRegistro {
  const exercises = Array.isArray(row.exercises) ? row.exercises : [];
  const seriesTotaisCalculadas =
    typeof row.series_totais === "number"
      ? row.series_totais
      : exercises.reduce(
          (acc: number, ex: any) =>
            acc + (Array.isArray(ex?.series) ? ex.series.length : 0),
          0,
        );

  const seriesConcluidasCalculadas =
    typeof row.series_concluidas === "number"
      ? row.series_concluidas
      : exercises.reduce(
          (acc: number, ex: any) =>
            acc +
            (Array.isArray(ex?.series)
              ? ex.series.filter((s: any) => Boolean(s?.concluida)).length
              : 0),
          0,
        );

  return {
    id: String(row.id),
    dataISO: row.data_iso || row.completed_at || new Date().toISOString(),
    titulo: row.title || "Treino",
    duracaoSegundos: Number(row.duracao_segundos ?? 0),
    seriesConcluidas: Number(seriesConcluidasCalculadas),
    seriesTotais: Number(seriesTotaisCalculadas),
    status: row.status === "Parcial" ? "Parcial" : "Concluído",
    exercicios: exercises,
  };
}

export async function carregarPerfil(): Promise<Perfil> {
  const userId = await obterUsuarioId();
  const localKey = chavePerfil(userId);
  const brutoLocal = await AsyncStorage.getItem(localKey);
  const perfilLocal: Perfil = brutoLocal
    ? { ...PERFIL_PADRAO, ...(JSON.parse(brutoLocal) as Partial<Perfil>) }
    : PERFIL_PADRAO;

  if (!userId) return perfilLocal;

  const { data, error } = await supabase
    .from("profiles")
    .select("name, goal, dias_por_semana, minutos_por_dia, equipamentos")
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) {
    return perfilLocal;
  }

  const perfilRemoto: Perfil = {
    nome: data.name ?? perfilLocal.nome,
    objetivo: normalizarObjetivo(data.goal),
    diasPorSemana: Number(data.dias_por_semana ?? perfilLocal.diasPorSemana),
    minutosPorDia: Number(data.minutos_por_dia ?? perfilLocal.minutosPorDia),
    equipamentos:
      Array.isArray(data.equipamentos) && data.equipamentos.length > 0
        ? data.equipamentos
        : perfilLocal.equipamentos,
  };

  await AsyncStorage.setItem(localKey, JSON.stringify(perfilRemoto));
  return perfilRemoto;
}

export async function salvarPerfil(perfil: Perfil): Promise<void> {
  const userId = await obterUsuarioId();
  const perfilLimpo: Perfil = {
    ...PERFIL_PADRAO,
    ...perfil,
    nome: perfil.nome.trim(),
    objetivo: normalizarObjetivo(perfil.objetivo),
    equipamentos:
      perfil.equipamentos.length > 0 ? perfil.equipamentos : ["Peso corporal"],
  };

  await AsyncStorage.setItem(chavePerfil(userId), JSON.stringify(perfilLimpo));

  if (!userId) return;

  const { error } = await supabase.from("profiles").upsert(
    {
      id: userId,
      name: perfilLimpo.nome,
      goal: perfilLimpo.objetivo,
      dias_por_semana: perfilLimpo.diasPorSemana,
      minutos_por_dia: perfilLimpo.minutosPorDia,
      equipamentos: perfilLimpo.equipamentos,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );

  if (error) {
    throw error;
  }
}

export async function carregarHistorico(): Promise<TreinoRegistro[]> {
  const userId = await obterUsuarioId();
  const localKey = chaveHistorico(userId);
  const brutoLocal = await AsyncStorage.getItem(localKey);

  let historicoLocal: TreinoRegistro[] = [];
  if (brutoLocal) {
    const dados = JSON.parse(brutoLocal);
    if (!Array.isArray(dados)) throw new Error("Histórico em formato inválido");
    historicoLocal = dados as TreinoRegistro[];
  }

  if (!userId) return historicoLocal;

  const { data, error } = await supabase
    .from("workouts")
    .select("*")
    .eq("user_id", userId)
    .order("completed_at", { ascending: false });

  if (error) {
    // Se estiver sem rede, retorna o cache local do usuário
    return historicoLocal;
  }

  const historicoRemoto = (data ?? []).map(mapearLinhaParaTreino);
  await AsyncStorage.setItem(localKey, JSON.stringify(historicoRemoto));
  return historicoRemoto;
}

export async function adicionarTreino(treino: TreinoRegistro): Promise<void> {
  const userId = await obterUsuarioId();
  const localKey = chaveHistorico(userId);
  const historicoAtual = await carregarHistorico().catch(() => []);
  const atualizado = [
    treino,
    ...historicoAtual.filter((t) => t.id !== treino.id),
  ];

  await AsyncStorage.setItem(localKey, JSON.stringify(atualizado));

  if (!userId) return;

  const payload: Record<string, any> = {
    user_id: userId,
    title: treino.titulo,
    data_iso: treino.dataISO,
    duracao_segundos: treino.duracaoSegundos,
    series_concluidas: treino.seriesConcluidas,
    series_totais: treino.seriesTotais,
    status: treino.status,
    exercises: treino.exercicios,
    completed_at: treino.dataISO || new Date().toISOString(),
  };

  // Se o id for um UUID válido, envia para manter consistência; se não for, deixa o banco gerar
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(treino.id)) {
    payload.id = treino.id;
  }

  const { data, error } = await supabase
    .from("workouts")
    .insert(payload)
    .select()
    .single();

  if (error) {
    throw error;
  }

  if (data?.id && data.id !== treino.id) {
    const comIdBanco = [mapearLinhaParaTreino(data), ...historicoAtual];
    await AsyncStorage.setItem(localKey, JSON.stringify(comIdBanco));
  }
}

export async function buscarTreino(
  id: string,
): Promise<TreinoRegistro | undefined> {
  const historico = await carregarHistorico();
  const encontradoLocal = historico.find((t) => t.id === id);
  if (encontradoLocal) return encontradoLocal;

  const userId = await obterUsuarioId();
  if (!userId) return undefined;

  const { data, error } = await supabase
    .from("workouts")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) return undefined;
  return mapearLinhaParaTreino(data);
}

export async function removerTreino(id: string): Promise<void> {
  const userId = await obterUsuarioId();
  const localKey = chaveHistorico(userId);
  const historico = await carregarHistorico().catch(() => []);
  const filtrado = historico.filter((t) => t.id !== id);

  await AsyncStorage.setItem(localKey, JSON.stringify(filtrado));

  if (!userId) return;

  const { error } = await supabase
    .from("workouts")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    throw error;
  }
}
