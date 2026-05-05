// @TASK P2-A1 - Description Quality (LLM-as-Judge)
// @SPEC docs/planning/05-features.md#a1-description-quality-llm-as-judge-async
// @TEST (no direct unit test — LLM 호출은 e2e/통합에서 검증)

import { callLLM } from "@/lib/llmClient";
import type { ChatCompletionsRequest } from "@/lib/llmClient";
import type { EndpointDescriptor, EvaluationConfig } from "@/types";

export interface A1Breakdown {
  summaryProvidedRatio: number;
  paramsDescribedRatio: number;
  judgeComment?: string;
}

export interface StaticA1Result {
  score: number | null;
  breakdown: A1Breakdown;
}

type LLMCallCfg = Pick<EvaluationConfig, "gatewayEndpoint" | "apiKey" | "timeoutSeconds">;

const SYSTEM_PROMPT =
  "You are an API documentation reviewer. Always reply with strict JSON: { \"score\": <0-100>, \"comment\": \"<one sentence>\" }.";

const USER_TEMPLATE = (descriptionsBlock: string): string =>
  `다음 OpenAPI endpoint 설명들이 LLM Function Calling 시 LLM이 의도를 정확히 추론하는 데 충분한지 평가하세요.
명확성, 완결성, 예시 유무, 모호성을 고려해 0-100 점수와 한 줄 코멘트를 JSON으로 반환하세요.

대상 endpoint 설명:
${descriptionsBlock}

응답 형식 (JSON 객체 한 개만):
{ "score": <number 0-100>, "comment": "<한 문장 코멘트>" }`;

function buildDescriptionBlock(endpoints: EndpointDescriptor[]): string {
  return endpoints
    .map((e) => {
      const summary = e.summary ?? "(no summary)";
      const description = e.description ?? "(no description)";
      const paramDescs = e.parameters
        .map((p) => `    - ${p.name} (${p.in}): ${p.description ?? "(no description)"}`)
        .join("\n");
      return `[${e.id}]
  summary: ${summary}
  description: ${description}
  parameters:
${paramDescs || "    (none)"}`;
    })
    .join("\n\n");
}

function computeBreakdown(endpoints: EndpointDescriptor[]): A1Breakdown {
  if (endpoints.length === 0) {
    return { summaryProvidedRatio: 0, paramsDescribedRatio: 0 };
  }
  const summaryCount = endpoints.filter(
    (e) => typeof e.summary === "string" && e.summary.length > 0
  ).length;

  const allParams = endpoints.flatMap((e) => e.parameters);
  const describedParams = allParams.filter(
    (p) => typeof p.description === "string" && p.description.length > 0
  ).length;

  return {
    summaryProvidedRatio: summaryCount / endpoints.length,
    paramsDescribedRatio:
      allParams.length === 0 ? 1 : describedParams / allParams.length,
  };
}

interface JudgeJSON {
  score: number;
  comment: string;
}

function parseJudgeJSON(content: string | null | undefined): JudgeJSON | null {
  if (!content) return null;
  // JSON 모드를 지원하지 않는 모델 대비 — 첫 JSON 객체를 추출
  const match = content.match(/\{[\s\S]*\}/);
  const jsonText = match ? match[0] : content;
  try {
    const parsed = JSON.parse(jsonText) as Partial<JudgeJSON>;
    if (typeof parsed.score !== "number") return null;
    const score = Math.min(100, Math.max(0, Math.round(parsed.score)));
    const comment = typeof parsed.comment === "string" ? parsed.comment : "";
    return { score, comment };
  } catch {
    return null;
  }
}

export async function computeStaticA1(
  endpoints: EndpointDescriptor[],
  cfg: LLMCallCfg,
  model: string
): Promise<StaticA1Result> {
  const breakdown = computeBreakdown(endpoints);

  if (endpoints.length === 0) {
    return { score: null, breakdown };
  }

  const block = buildDescriptionBlock(endpoints);
  const body: ChatCompletionsRequest & {
    response_format?: { type: "json_object" };
  } = {
    model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: USER_TEMPLATE(block) },
    ],
    temperature: 0.1,
    max_tokens: 200,
    response_format: { type: "json_object" },
  };

  try {
    const resp = await callLLM(cfg, body as ChatCompletionsRequest);
    const content = resp.choices?.[0]?.message?.content ?? null;
    const parsed = parseJudgeJSON(content);
    if (!parsed) {
      return { score: null, breakdown };
    }
    return {
      score: parsed.score,
      breakdown: { ...breakdown, judgeComment: parsed.comment },
    };
  } catch {
    return { score: null, breakdown };
  }
}
