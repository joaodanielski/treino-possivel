import { gerarPlanoMock, substituirExercicioMock } from "./mock-plano";
import type { Exercicio, Objetivo, Plano } from "./types";

export type ResultadoPlanoIA = {
  plano: Plano;
  fonte: "ia" | "fallback";
  motivoFallback?: string;
};

type ParametrosGeracao = {
  minutos: number;
  equipamentos: string[];
  objetivo: Objetivo;
};

const GEMINI_MODELS = ["gemini-3.1-flash-lite"];
const TIMEOUT_MS = 60000;

function obterApiKeyGeminiValida(): string {
  const chave = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim() || "";
  if (!chave || chave.startsWith("sua-chave")) {
    return "";
  }
  return chave;
}

function montarRequisicaoGemini(apiKey: string, model: string, prompt: string) {
  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    init: {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.6,
          responseMimeType: "application/json",
          thinkingConfig: {
            thinkingBudget: 0,
          },
        },
      }),
    },
  };
}

async function fetchComTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function chamarGeminiComFallbackModelo(
  apiKey: string,
  prompt: string,
): Promise<string> {
  let ultimoErro: unknown = new Error("Falha ao consultar modelos Gemini");

  for (const model of GEMINI_MODELS) {
    try {
      const req = montarRequisicaoGemini(apiKey, model, prompt);
      const resposta = await fetchComTimeout(req.url, req.init);

      if (!resposta.ok) {
        const detalhe = await resposta.text();
        console.warn(`[Gemini Erro ${model}]`, resposta.status, detalhe);
        throw new Error(`HTTP ${resposta.status}`);
      }

      const jsonResposta = await resposta.json();
      const textoGerado: string | undefined =
        jsonResposta?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!textoGerado) {
        throw new Error("Resposta vazia da IA");
      }

      return textoGerado;
    } catch (err) {
      ultimoErro = err;
    }
  }

  throw ultimoErro;
}

function extrairJsonTexto(textoBruto: string): string {
  const limpo = textoBruto.trim();
  const semMarkdown = limpo
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const inicioObjeto = semMarkdown.indexOf("{");
  const fimObjeto = semMarkdown.lastIndexOf("}");
  if (inicioObjeto !== -1 && fimObjeto !== -1 && fimObjeto > inicioObjeto) {
    return semMarkdown.slice(inicioObjeto, fimObjeto + 1);
  }
  return semMarkdown;
}

function normalizarExercicios(
  rawExercicios: unknown,
  fallbackBase: Exercicio[],
): Exercicio[] {
  if (!Array.isArray(rawExercicios) || rawExercicios.length === 0) {
    return fallbackBase;
  }

  const validados: Exercicio[] = [];
  rawExercicios.forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const obj = item as Record<string, unknown>;
    const nome = typeof obj.nome === "string" ? obj.nome.trim() : "";
    if (!nome) return;

    const seriesNum = Number(obj.series);
    const series =
      Number.isFinite(seriesNum) && seriesNum >= 1 && seriesNum <= 8
        ? Math.round(seriesNum)
        : 3;

    const reps =
      typeof obj.reps === "string" && obj.reps.trim()
        ? obj.reps.trim()
        : "10-12";

    const idBase =
      typeof obj.id === "string" && obj.id.trim()
        ? obj.id.trim()
        : `ia-ex-${index + 1}-${Date.now()}`;

    validados.push({
      id: idBase,
      nome,
      series,
      reps,
    });
  });

  return validados.length > 0 ? validados : fallbackBase;
}

export async function gerarPlanoComIA(
  params: ParametrosGeracao,
): Promise<ResultadoPlanoIA> {
  const planoFallback = gerarPlanoMock(params);
  const apiKey = obterApiKeyGeminiValida();

  if (!apiKey) {
    return {
      plano: planoFallback,
      fonte: "fallback",
      motivoFallback: "Chave de IA não configurada; usando plano local.",
    };
  }

  const prompt = [
    "Você é um personal trainer e preparador físico.",
    "Monte um treino seguro e objetivo em português do Brasil.",
    `Objetivo: ${params.objetivo}`,
    `Tempo disponível: ${params.minutos} minutos`,
    `Equipamentos permitidos (USE APENAS ESTES ou variações compatíveis com eles): ${params.equipamentos.join(", ")}`,
    "Responda SOMENTE com um JSON válido (sem markdown, sem comentários) no formato exato:",
    '{"titulo":"string","descricao":"string","exercicios":[{"id":"ex-1","nome":"string","series":3,"reps":"10-12"}]}',
  ].join("\n");

  try {
    const textoGerado = await chamarGeminiComFallbackModelo(apiKey, prompt);

    const parsed = JSON.parse(extrairJsonTexto(textoGerado)) as Record<
      string,
      unknown
    >;

    const titulo =
      typeof parsed.titulo === "string" && parsed.titulo.trim()
        ? parsed.titulo.trim()
        : planoFallback.titulo;

    const descricao =
      typeof parsed.descricao === "string" && parsed.descricao.trim()
        ? parsed.descricao.trim()
        : planoFallback.descricao;

    const exercicios = normalizarExercicios(
      parsed.exercicios,
      planoFallback.exercicios,
    );

    return {
      plano: {
        titulo,
        descricao,
        exercicios,
      },
      fonte: "ia",
    };
  } catch (err: any) {
    console.warn("[Gemini Catch]", err?.message);
    return {
      plano: planoFallback,
      fonte: "fallback",
      motivoFallback:
        err?.name === "AbortError"
          ? "Tempo limite da IA excedido; usando plano local."
          : `Indisponibilidade temporária da IA (${err?.message || "erro"}); usando plano local.`,
    };
  }
}

export async function substituirExercicioComIA(params: {
  exercicioAtual: Exercicio;
  equipamentos: string[];
  exerciciosExistentes: string[];
  objetivo: Objetivo;
}): Promise<{ exercicio: Exercicio | null; fonte: "ia" | "fallback" }> {
  const { exercicioAtual, equipamentos, exerciciosExistentes, objetivo } =
    params;
  const alternativaLocal = substituirExercicioMock(
    exercicioAtual,
    equipamentos,
    exerciciosExistentes,
  );

  const apiKey = obterApiKeyGeminiValida();
  if (!apiKey) {
    return { exercicio: alternativaLocal, fonte: "fallback" };
  }

  const prompt = [
    "Substitua um exercício de treino mantendo o mesmo grupo muscular e compatibilidade com os equipamentos.",
    `Objetivo: ${objetivo}`,
    `Exercício atual: ${exercicioAtual.nome} (${exercicioAtual.series} séries, ${exercicioAtual.reps} reps)`,
    `Equipamentos disponíveis: ${equipamentos.join(", ")}`,
    `Evite repetir estes exercícios já presentes no treino: ${exerciciosExistentes.join(", ")}`,
    "Responda SOMENTE com um JSON válido no formato:",
    '{"nome":"string","series":3,"reps":"10-12"}',
  ].join("\n");

  try {
    const textoGerado = await chamarGeminiComFallbackModelo(apiKey, prompt);

    const parsed = JSON.parse(extrairJsonTexto(textoGerado)) as Record<
      string,
      unknown
    >;
    const nome = typeof parsed.nome === "string" ? parsed.nome.trim() : "";
    if (!nome) {
      throw new Error("Nome inválido na resposta da IA");
    }

    const seriesNum = Number(parsed.series);
    const series =
      Number.isFinite(seriesNum) && seriesNum >= 1 && seriesNum <= 8
        ? Math.round(seriesNum)
        : exercicioAtual.series;

    const reps =
      typeof parsed.reps === "string" && parsed.reps.trim()
        ? parsed.reps.trim()
        : exercicioAtual.reps;

    return {
      exercicio: {
        id: exercicioAtual.id,
        nome,
        series,
        reps,
      },
      fonte: "ia",
    };
  } catch (err: any) {
    console.warn("[Gemini Substituir Catch]", err?.message);
    return { exercicio: alternativaLocal, fonte: "fallback" };
  }
}
