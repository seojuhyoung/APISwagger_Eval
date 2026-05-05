// @TASK P2-XQ-AUTOFILL - LLM 기반 x-question 자동 보충
// @SPEC docs/planning/05-features.md#step-5-x-question-coverage-check
// @TEST __tests__/lib/xQuestionAutofill.test.ts

import { callLLM } from "@/lib/llmClient";
import type { ChatCompletionsRequest } from "@/lib/llmClient";
import type {
  AutofillCandidate,
  EndpointDescriptor,
  EvaluationConfig,
} from "@/types";

type LLMCallCfg = Pick<EvaluationConfig, "gatewayEndpoint" | "apiKey" | "timeoutSeconds">;

const SYSTEM_PROMPT =
  "당신은 API 사용자 시점에서 자연스러운 한 문장을 생성하는 보조원입니다. 응답에는 따옴표나 추가 설명 없이 한 문장만 출력하세요.";

function buildPrompt(endpoint: EndpointDescriptor): string {
  const params = endpoint.parameters
    .map(
      (p) =>
        `- ${p.name} (${p.in}${p.required ? ", required" : ""}): ${p.description ?? "(설명 없음)"}`
    )
    .join("\n");

  return `다음 OpenAPI endpoint를 사용자가 자연어로 호출할 만한 한 문장(x-question)을 한국어로 생성해 주세요.

Endpoint: ${endpoint.id}
Summary: ${endpoint.summary ?? "(없음)"}
Description: ${endpoint.description ?? "(없음)"}
Parameters:
${params || "(없음)"}

조건:
- 한 문장 (15~40자 권장)
- 인사말, 따옴표, 머리말 없이 질문/명령문만
- 너무 형식적이지 않고 실제 사용자가 쓸 법한 어투`;
}

function sanitizeSuggestion(raw: string | null | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  // 따옴표 제거
  return trimmed.replace(/^["'`]+|["'`]+$/g, "").trim();
}

export async function generateXQuestionAutofill(
  missing: EndpointDescriptor[],
  cfg: LLMCallCfg,
  model: string
): Promise<AutofillCandidate[]> {
  if (missing.length === 0) return [];

  const candidates: AutofillCandidate[] = [];

  for (const endpoint of missing) {
    const body: ChatCompletionsRequest = {
      model,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: buildPrompt(endpoint) },
      ],
      temperature: 0.5,
      max_tokens: 100,
    };

    try {
      const resp = await callLLM(cfg, body);
      const suggested = sanitizeSuggestion(resp.choices?.[0]?.message?.content);
      candidates.push({
        endpointId: endpoint.id,
        suggested,
        edited: null,
        confidence: 0.7,
        status: "pending",
      });
    } catch {
      candidates.push({
        endpointId: endpoint.id,
        suggested: "",
        edited: null,
        confidence: 0.7,
        status: "pending",
      });
    }
  }

  return candidates;
}
