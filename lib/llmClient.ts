import type { EvaluationConfig } from "@/types";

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

export async function callLLM(
  cfg: Pick<EvaluationConfig, "gatewayEndpoint" | "apiKey" | "timeoutSeconds">,
  body: ChatCompletionsRequest,
  signal?: AbortSignal
): Promise<ChatCompletionsResponse> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), cfg.timeoutSeconds * 1000);
  const composedSignal = signal
    ? mergeSignals(signal, ac.signal)
    : ac.signal;

  try {
    const res = await fetch("/api/llm-proxy", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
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

function mergeSignals(a: AbortSignal, b: AbortSignal): AbortSignal {
  if (a.aborted) return a;
  if (b.aborted) return b;
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  a.addEventListener("abort", onAbort, { once: true });
  b.addEventListener("abort", onAbort, { once: true });
  return ctrl.signal;
}
