import { PROVIDER_PRESETS, type EvaluationConfig } from "@/types";

/**
 * 사내 LLM Gateway 호출 — 항상 /api/llm-proxy 경유.
 * 응답은 OpenAI Chat Completions 호환 (choices[0].message.tool_calls 등) 가정.
 */

export interface ChatToolDefinition {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters: object;
  };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
}

export interface ChatCompletionsRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  tools?: ChatToolDefinition[];
  tool_choice?: "auto" | "none" | "required";
}

export interface ChatToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface ChatCompletionsResponse {
  id?: string;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string | null;
      tool_calls?: ChatToolCall[];
      function_call?: { name: string; arguments: string };
    };
    finish_reason?: string;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export class LLMError extends Error {
  constructor(
    message: string,
    readonly kind: "timeout" | "network" | "http" | "parse",
    readonly status?: number
  ) {
    super(message);
  }
}

export interface CallLLMOptions {
  /** 429/503/timeout 시 자동 재시도 횟수 (기본 3) */
  maxRetries?: number;
  /** 백오프 base ms (기본 1000 → 1s, 2s, 4s + jitter) */
  backoffBaseMs?: number;
}

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

function isRetryable(err: unknown): boolean {
  if (err instanceof LLMError) {
    if (err.kind === "timeout") return true;
    if (err.kind === "network") return true;
    if (err.kind === "http" && err.status && RETRYABLE_STATUS.has(err.status))
      return true;
  }
  return false;
}

export async function callLLM(
  cfg: Pick<
    EvaluationConfig,
    "gatewayEndpoint" | "apiKey" | "timeoutSeconds" | "provider"
  >,
  body: ChatCompletionsRequest,
  signal?: AbortSignal,
  options: CallLLMOptions = {}
): Promise<ChatCompletionsResponse> {
  const maxRetries = options.maxRetries ?? 5;
  const baseMs = options.backoffBaseMs ?? 2000;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (signal?.aborted) {
      throw lastErr instanceof LLMError ? lastErr : new LLMError("Aborted", "network");
    }
    try {
      return await callLLMOnce(cfg, body, signal);
    } catch (err) {
      lastErr = err;
      if (!isRetryable(err) || attempt === maxRetries) {
        throw err;
      }
      // exponential backoff with jitter — 1s, 2s, 4s ...
      const waitMs = baseMs * Math.pow(2, attempt) + Math.random() * 500;
      await sleepInterruptible(waitMs, signal);
    }
  }
  // unreachable
  throw lastErr ?? new LLMError("retry exhausted", "network");
}

async function callLLMOnce(
  cfg: Pick<
    EvaluationConfig,
    "gatewayEndpoint" | "apiKey" | "timeoutSeconds" | "provider"
  >,
  body: ChatCompletionsRequest,
  signal?: AbortSignal
): Promise<ChatCompletionsResponse> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), cfg.timeoutSeconds * 1000);
  const composedSignal = signal
    ? mergeSignals(signal, ac.signal)
    : ac.signal;

  // provider별 Authorization 헤더 prefix.
  //  - OpenAI / Gemini: "Bearer "
  //  - 사내 LLM (internal): "" — 사용자가 입력한 키 전체를 헤더 값 그대로
  //    (예: "credetial:TICKET-xxx", 또는 사내 게이트웨이가 요구하는 임의 형식)
  const providerKey = cfg.provider ?? "internal";
  const preset = PROVIDER_PRESETS[
    providerKey as keyof typeof PROVIDER_PRESETS
  ];
  const authHeader = `${preset?.authPrefix ?? ""}${cfg.apiKey}`;

  try {
    const res = await fetch("/api/llm-proxy", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: authHeader,
        "X-Target-Endpoint": cfg.gatewayEndpoint,
      },
      body: JSON.stringify(body),
      signal: composedSignal,
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new LLMError(
        `HTTP ${res.status} ${detail.slice(0, 200)}`,
        "http",
        res.status
      );
    }
    const json = (await res.json().catch(() => null)) as
      | ChatCompletionsResponse
      | null;
    if (!json) throw new LLMError("Invalid JSON response", "parse");
    return json;
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      throw new LLMError("Timeout", "timeout");
    }
    if (err instanceof LLMError) throw err;
    throw new LLMError((err as Error).message, "network");
  } finally {
    clearTimeout(timer);
  }
}

async function sleepInterruptible(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    if (signal) {
      const onAbort = () => {
        clearTimeout(timer);
        resolve();
      };
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

function mergeSignals(a: AbortSignal, b: AbortSignal): AbortSignal {
  if (a.aborted) return a;
  if (b.aborted) return b;
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  a.addEventListener("abort", onAbort, { once: true });
  b.addEventListener("abort", onAbort, { once: true });
  return ctrl.signal;
}
