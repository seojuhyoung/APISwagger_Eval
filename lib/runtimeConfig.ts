/**
 * 런타임 설정 — 사내 LLM 게이트웨이 디폴트 값을 외부에서 주입하기 위한 레이어.
 *
 * 우선순위 (위가 우선):
 *   1. sessionStorage — 사용자 UI 입력 (페이지 닫으면 소멸)
 *   2. /runtime-config.json — 운영자가 빌드 없이 갈아끼우는 정적 JSON
 *   3. .env.local — 빌드 시점 NEXT_PUBLIC_* 환경변수
 *
 * 보안 주의:
 * - NEXT_PUBLIC_DEFAULT_API_KEY나 runtime-config.json의 apiKey는 브라우저 번들·정적 파일에
 *   그대로 노출됩니다. 사내 폐쇄망에서만 사용하세요.
 * - 외부 공개 환경에서는 이 둘을 비워두고 사용자에게 매번 UI 입력을 받아야 합니다.
 */

import type { Provider } from "@/types";
import { migrateProvider } from "@/types";

export interface RuntimeDefaults {
  provider: Provider;
  gateway: string;
  apiKey: string;
  models: string[];
  judgeModel: string;
  repetitions: 1 | 3 | 5;
  temperature: number;
  maxTokens: number;
  timeoutSeconds: number;
  concurrency: 1 | 3 | 5;
}

const EMPTY: RuntimeDefaults = {
  provider: "internal",
  gateway: "",
  apiKey: "",
  models: [],
  judgeModel: "",
  repetitions: 1,
  temperature: 0.1,
  maxTokens: 200,
  timeoutSeconds: 30,
  concurrency: 3,
};

function clampProvider(s: string | undefined): Provider {
  return migrateProvider(s);
}

/* ------------------------------------------------------------------ */
/* 1) Build-time env (read once, sync)                                 */
/* ------------------------------------------------------------------ */

function clampRepetitions(n: number): 1 | 3 | 5 {
  if (n === 3) return 3;
  if (n === 5) return 5;
  return 1;
}
function clampConcurrency(n: number): 1 | 3 | 5 {
  if (n === 1) return 1;
  if (n === 5) return 5;
  return 3;
}

export function readEnvDefaults(): RuntimeDefaults {
  const csv = (s: string | undefined): string[] =>
    (s ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);

  return {
    provider: clampProvider(process.env.NEXT_PUBLIC_DEFAULT_PROVIDER),
    gateway: process.env.NEXT_PUBLIC_DEFAULT_GATEWAY ?? "",
    apiKey: process.env.NEXT_PUBLIC_DEFAULT_API_KEY ?? "",
    models: csv(process.env.NEXT_PUBLIC_DEFAULT_MODELS),
    judgeModel: process.env.NEXT_PUBLIC_DEFAULT_JUDGE_MODEL ?? "",
    repetitions: clampRepetitions(
      Number(process.env.NEXT_PUBLIC_DEFAULT_REPETITIONS ?? 1)
    ),
    temperature: Number(process.env.NEXT_PUBLIC_DEFAULT_TEMPERATURE ?? 0.1),
    maxTokens: Number(process.env.NEXT_PUBLIC_DEFAULT_MAX_TOKENS ?? 200),
    timeoutSeconds: Number(process.env.NEXT_PUBLIC_DEFAULT_TIMEOUT_SEC ?? 30),
    concurrency: clampConcurrency(
      Number(process.env.NEXT_PUBLIC_DEFAULT_CONCURRENCY ?? 3)
    ),
  };
}

/* ------------------------------------------------------------------ */
/* 2) Runtime JSON — /public/runtime-config.json                       */
/* ------------------------------------------------------------------ */

let cachedJson: Partial<RuntimeDefaults> | null = null;

export async function fetchRuntimeJson(): Promise<Partial<RuntimeDefaults>> {
  if (cachedJson) return cachedJson;
  if (typeof window === "undefined") return {};
  try {
    const res = await fetch("/runtime-config.json", { cache: "no-store" });
    if (!res.ok) return {};
    const json = (await res.json()) as Partial<RuntimeDefaults>;
    cachedJson = json;
    return json;
  } catch {
    return {};
  }
}

/* ------------------------------------------------------------------ */
/* 3) Merged defaults (env + runtime json)                             */
/* ------------------------------------------------------------------ */

export function mergeDefaults(
  env: RuntimeDefaults,
  json: Partial<RuntimeDefaults>
): RuntimeDefaults {
  return {
    provider: json.provider ?? env.provider ?? EMPTY.provider,
    gateway: json.gateway ?? env.gateway ?? EMPTY.gateway,
    apiKey: json.apiKey ?? env.apiKey ?? EMPTY.apiKey,
    models:
      json.models && json.models.length > 0
        ? json.models
        : env.models.length > 0
          ? env.models
          : EMPTY.models,
    judgeModel: json.judgeModel ?? env.judgeModel ?? EMPTY.judgeModel,
    repetitions: clampRepetitions(json.repetitions ?? env.repetitions),
    temperature:
      typeof json.temperature === "number"
        ? json.temperature
        : env.temperature,
    maxTokens:
      typeof json.maxTokens === "number" ? json.maxTokens : env.maxTokens,
    timeoutSeconds:
      typeof json.timeoutSeconds === "number"
        ? json.timeoutSeconds
        : env.timeoutSeconds,
    concurrency: clampConcurrency(json.concurrency ?? env.concurrency),
  };
}

export const ENV_DEFAULTS: RuntimeDefaults = readEnvDefaults();
