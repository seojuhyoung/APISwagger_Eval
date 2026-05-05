import { callLLM } from "@/lib/llmClient";
import type { EndpointDescriptor, EvaluationConfig } from "@/types";

/**
 * A5 — Argument Plausibility (LLM-as-Judge)
 *
 * x-question 의도와 LLM이 채운 인자가 의미적으로 잘 맞는지를 별도 LLM이 평가.
 * 0-100 점수 + 한 줄 이유.
 */

export interface PlausibilityVerdict {
  score: number; // 0-100
  reason: string;
  confidence?: number;
}

export interface PlausibilityArgs {
  endpoint: EndpointDescriptor;
  xQuestion: string;
  llmArgs: Record<string, unknown>;
  judgeModel: string;
  cfg: Pick<EvaluationConfig, "gatewayEndpoint" | "apiKey" | "timeoutSeconds">;
  signal?: AbortSignal;
}

const SYSTEM_PROMPT = `당신은 OpenAPI Function Calling 결과를 평가하는 엄격한 심사자입니다.
사용자의 자연어 의도와 LLM이 채운 함수 인자가 의미적으로 부합하는지를 0-100 점수와 한 줄 이유로 평가하세요.
- 100: 의도에 완벽히 맞고 합리적인 값
- 70-90: 대체로 맞으나 사소한 부정확성
- 40-60: 부분적으로 맞음
- 0-30: 의도와 무관하거나 임의의 값
응답은 반드시 JSON 형식 {"score": number, "reason": string} 으로만 반환하세요.`;

export async function judgeArgumentPlausibility({
  endpoint,
  xQuestion,
  llmArgs,
  judgeModel,
  cfg,
  signal,
}: PlausibilityArgs): Promise<PlausibilityVerdict> {
  const userPrompt = `Endpoint: ${endpoint.method} ${endpoint.path}
Endpoint description: ${endpoint.summary ?? endpoint.description ?? "(none)"}
Parameters spec: ${JSON.stringify(
    endpoint.parameters.map((p) => ({
      name: p.name,
      in: p.in,
      required: p.required,
      type: p.type,
      enum: p.enum,
      description: p.description,
    })),
    null,
    2
  )}

User intent (x-question): "${xQuestion}"
LLM filled arguments: ${JSON.stringify(llmArgs, null, 2)}

위 인자가 사용자 의도에 합리적인지 0-100 점수와 한 줄 이유로 평가.`;

  try {
    const res = await callLLM(
      cfg,
      {
        model: judgeModel,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.0,
        max_tokens: 200,
      },
      signal
    );
    const content = res.choices?.[0]?.message?.content ?? "";
    const parsed = parseVerdict(content);
    if (parsed) return parsed;
    return { score: 50, reason: "Judge 응답 파싱 실패", confidence: 0.3 };
  } catch (err) {
    return {
      score: 0,
      reason: `Judge 호출 실패: ${(err as Error).message}`,
      confidence: 0,
    };
  }
}

function parseVerdict(text: string): PlausibilityVerdict | null {
  // ```json ... ``` 블록 또는 평문 JSON 모두 허용
  const trimmed = text.trim();
  const candidates = [
    trimmed,
    trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, ""),
  ];
  for (const c of candidates) {
    try {
      const obj = JSON.parse(c) as Partial<PlausibilityVerdict>;
      if (typeof obj.score === "number" && typeof obj.reason === "string") {
        return {
          score: clamp(obj.score, 0, 100),
          reason: obj.reason,
          confidence: typeof obj.confidence === "number" ? obj.confidence : 0.7,
        };
      }
    } catch {
      /* try next */
    }
  }
  // 정규식 fallback
  const m = /\b(\d{1,3})\b/.exec(text);
  if (m) {
    return { score: clamp(Number(m[1]), 0, 100), reason: text.slice(0, 200), confidence: 0.4 };
  }
  return null;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}
