// 평가 결과 + spec → LLM에게 종합 개선 가이드 요청
// "spec을 어떻게 보강하면 6축 점수가 올라가는가" actionable 권고

import { callLLM } from "@/lib/llmClient";
import type { EvaluationConfig, EvaluationResult, SwaggerSpec } from "@/types";
import { AXIS_LABELS } from "@/types";

export interface FinalRecommendation {
  category: "description" | "schema" | "constraint" | "example" | "tool_choice" | "general";
  priority: "high" | "medium" | "low";
  endpoint?: string;
  axis?: string;
  issue: string;
  suggested_fix: string;
  expected_score_delta?: number;
}

export interface FinalDescriptionResult {
  summary: string;
  weakest_axis: string | null;
  weakest_axis_reason: string;
  recommendations: FinalRecommendation[];
  general_advice: string;
  generatedAt: number;
}

const SYSTEM_PROMPT = `당신은 OpenAPI 3.1 스펙 개선 컨설턴트입니다. 사용자가 제출한 spec과 LLM Function Calling 평가 결과를 보고
"어떻게 spec을 보강하면 6축 점수(A1-A6)가 올라갈지"를 매우 구체적·실천적으로 답해주세요.

⚠️ 응답은 반드시 순수 JSON 객체로만 답하세요. 마크다운 코드블록(\`\`\`json) 사용 금지. 설명 문장 추가 금지.

JSON 스키마:
{
  "summary": "전반적 평가 요약 (2-4문장, 점수와 가장 큰 약점 명시)",
  "weakest_axis": "A1|A2|A3|A4|A5|A6",
  "weakest_axis_reason": "왜 그 축이 약한지 (구체적 데이터 인용)",
  "recommendations": [
    {
      "category": "description|schema|constraint|example|tool_choice|general",
      "priority": "high|medium|low",
      "endpoint": "GET /path (해당되는 경우만)",
      "axis": "A1|A2|A3|A4|A5|A6",
      "issue": "현재 무엇이 부족한가 (구체적, 1-2문장)",
      "suggested_fix": "구체적으로 어떻게 고치는가. YAML/JSON 코드 스니펫 또는 문장 예시를 반드시 포함. 2-4문장.",
      "expected_score_delta": 5
    }
  ],
  "general_advice": "본 spec 전반에 대한 actionable 충고 — 점수 분포·약점 패턴·우선순위·운영 측면. '재생성하세요' 같은 메타 안내 금지."
}

권장 사항 작성 규칙:
- recommendations는 최소 5개 ~ 최대 12개 (점수 약한 영역에 집중)
- 우선순위: 예상 점수 영향이 큰 것부터 high → medium → low
- 추상 제안 금지 — 모든 권장에 (a)대상 위치(endpoint·필드명) (b)현재 상태 (c)수정 코드 예시 포함
- suggested_fix에 예시 코드는 \`\`\`yaml\`\`\` 마크다운 없이 일반 텍스트로 들여쓰기로 포함
- expected_score_delta는 1-15 사이 정수
- 같은 axis에 권장이 중복되어도 OK (각각 다른 endpoint·필드)
- general_advice는 spec 도메인을 파악한 통찰 — 단순 "Judge 모델 바꾸세요" 같은 메타 안내는 절대 작성 X`;

function buildContextBlock(spec: SwaggerSpec, result: EvaluationResult): string {
  const overall = Object.values(result.byModel)
    .map((m) => m.overall)
    .reduce((a, b) => a + b, 0) / (Object.keys(result.byModel).length || 1);

  // 약점 endpoint Top 3
  const weakest = [...result.byEndpoint]
    .sort((a, b) => a.overallAvg - b.overallAvg)
    .slice(0, 3);

  // 모델별 6축 점수
  const modelScores = Object.values(result.byModel)
    .map((m) => {
      return `${m.model}: A1=${m.A1 ?? "-"} A2=${m.A2.toFixed(0)} A3=${m.A3.toFixed(0)} A4=${m.A4.toFixed(0)} A5=${m.A5.toFixed(0)} A6=${m.A6.toFixed(0)} (overall ${m.overall.toFixed(1)})`;
    })
    .join("\n");

  // 호출 거부·실패 통계
  const calls = Object.values(result.callIndex);
  const refusals = calls.filter((c) => c.status === "refusal");
  const refusalEndpoints = [...new Set(refusals.map((c) => c.endpointId))];

  return `## Spec 정보
- title: ${spec.title} v${spec.version}
- endpoints: ${spec.endpointCount}, params: ${spec.parameterCount}

## 평가 종합
- 모델 수: ${result.models.length}
- Overall 평균: ${overall.toFixed(1)}/100
- 정적 진단:
  - A1 (Description Quality): ${result.staticDiagnostic.A1 ?? "—"}
  - A2 (Schema Clarity): ${result.staticDiagnostic.A2}
- 4단계 점수 (있는 경우):
  ${result.staticDiagnostic.stages
    ? `stage1=${result.staticDiagnostic.stages.stage1} stage2=${result.staticDiagnostic.stages.stage2} stage3=${result.staticDiagnostic.stages.stage3} stage4=${result.staticDiagnostic.stages.stage4} (weakest: ${result.staticDiagnostic.stages.weakestStage})`
    : "(미산출)"}

## 모델별 6축 점수
${modelScores}

## 약점 endpoint Top 3
${weakest
  .map(
    (e) =>
      `- ${e.endpointId} (${e.severity}, avg ${e.overallAvg.toFixed(1)}, weakest ${e.weakestAxis ?? "-"}): "${e.xQuestion}"`
  )
  .join("\n")}

## 호출 거부 endpoint
${refusalEndpoints.length > 0 ? refusalEndpoints.map((id) => `- ${id}`).join("\n") : "(없음)"}

## 6축 의미
${(["A1", "A2", "A3", "A4", "A5", "A6"] as const)
  .map((a) => `- ${a}: ${AXIS_LABELS[a].full} (${AXIS_LABELS[a].category}, ${AXIS_LABELS[a].method})`)
  .join("\n")}`;
}

function tryParseJson(text: string): unknown {
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  const jsonText = match ? match[0] : cleaned;
  try {
    return JSON.parse(jsonText);
  } catch {
    return null;
  }
}

export async function generateFinalDescription(args: {
  spec: SwaggerSpec;
  result: EvaluationResult;
  cfg: Pick<EvaluationConfig, "gatewayEndpoint" | "apiKey" | "timeoutSeconds">;
  judgeModel: string;
  signal?: AbortSignal;
}): Promise<FinalDescriptionResult> {
  const userPrompt = buildContextBlock(args.spec, args.result);

  try {
    const resp = await callLLM(
      args.cfg,
      {
        model: args.judgeModel,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.3,
        max_tokens: 4000,
        // OpenAI 호환 — Gemini도 일부 지원. 미지원 모델은 무시함.
        response_format: { type: "json_object" },
      } as Parameters<typeof callLLM>[1] & {
        response_format?: { type: "json_object" };
      },
      args.signal
    );
    const content = resp.choices?.[0]?.message?.content ?? "";
    const parsed = tryParseJson(content) as Partial<FinalDescriptionResult> | null;

    if (parsed && Array.isArray(parsed.recommendations)) {
      return {
        summary: parsed.summary ?? "(요약 없음)",
        weakest_axis: parsed.weakest_axis ?? null,
        weakest_axis_reason: parsed.weakest_axis_reason ?? "",
        recommendations: parsed.recommendations,
        general_advice: parsed.general_advice ?? "",
        generatedAt: Date.now(),
      };
    }

    return fallbackFromResult(args.result, content);
  } catch (err) {
    return fallbackFromResult(
      args.result,
      `LLM 호출 실패: ${(err as Error).message ?? "unknown"}`
    );
  }
}

/**
 * LLM 실패 시 deterministic fallback — 평가 결과 + spec 메타로 휴리스틱 가이드 생성.
 * 일반 안내가 아닌, 본 spec의 약점 endpoint·축에 직접 매핑된 actionable 권장 작성.
 */
function fallbackFromResult(
  result: EvaluationResult,
  reason: string
): FinalDescriptionResult {
  const allModels = Object.values(result.byModel);
  const avgByAxis = (axis: "A1" | "A2" | "A3" | "A4" | "A5" | "A6") => {
    const vals = allModels
      .map((m) => m[axis])
      .filter((v): v is number => typeof v === "number");
    return vals.length === 0 ? 0 : vals.reduce((a, b) => a + b, 0) / vals.length;
  };

  const axes = ["A1", "A2", "A3", "A4", "A5", "A6"] as const;
  const sorted = [...axes].sort((a, b) => avgByAxis(a) - avgByAxis(b));
  const weakest = sorted[0]!;
  const weakestScore = avgByAxis(weakest);

  const recs: FinalRecommendation[] = [];

  // 1) 약점 축별 일반 권장
  for (const a of sorted) {
    const score = avgByAxis(a);
    if (score >= 90) continue;
    recs.push(buildAxisRec(a, score));
  }

  // 2) 약점 endpoint별 권장 (Top 5)
  const weakEndpoints = [...result.byEndpoint]
    .sort((aa, bb) => aa.overallAvg - bb.overallAvg)
    .slice(0, 5);
  for (const ep of weakEndpoints) {
    if (ep.overallAvg >= 85) continue;
    const targetAxis = ep.weakestAxis ?? "A3";
    recs.push({
      category: targetAxis === "A2" ? "schema" : targetAxis === "A1" ? "description" : "general",
      priority: ep.severity === "critical" ? "high" : ep.severity === "warning" ? "medium" : "low",
      endpoint: ep.endpointId,
      axis: targetAxis,
      issue: `${ep.endpointId}의 평균 점수가 ${ep.overallAvg.toFixed(0)}/100 (${ep.severity}) — 가장 약한 축은 ${targetAxis}`,
      suggested_fix: buildEndpointFix(ep.endpointId, targetAxis, ep.xQuestion),
      expected_score_delta: Math.min(12, Math.round((85 - ep.overallAvg) / 5)),
    });
  }

  // 3) 호출 거부 endpoint별 권장
  const refusalEndpoints = [
    ...new Set(
      Object.values(result.callIndex)
        .filter((c) => c.status === "refusal")
        .map((c) => c.endpointId)
    ),
  ];
  for (const epId of refusalEndpoints) {
    recs.push({
      category: "description",
      priority: "high",
      endpoint: epId,
      axis: "A3",
      issue: `${epId}에 대해 LLM이 함수 호출을 거부 — required 파라미터 추론 부족 가능성`,
      suggested_fix: `해당 endpoint의 description에 자연어 → 인자 변환 가이드를 추가하세요.\n  예: "내일 오후 2시" → "starts_at: <다음날>T14:00:00+09:00"\n  required 인자가 시간/ID 등 추론 필요한 경우, parameter description에 변환 규칙·기본값 정책 명시.\n  또는 Section 2의 tool_choice를 'required'로 설정하여 호출 강제.`,
      expected_score_delta: 8,
    });
  }

  // priority 정렬
  const priOrder: Record<FinalRecommendation["priority"], number> = {
    high: 0,
    medium: 1,
    low: 2,
  };
  recs.sort((aa, bb) => priOrder[aa.priority] - priOrder[bb.priority]);

  // general_advice — 본 spec 점수 기반 동적 작성
  const overallAvg =
    allModels.reduce((a, b) => a + b.overall, 0) / (allModels.length || 1);
  const adviceParts: string[] = [];
  adviceParts.push(
    `본 spec 평균 점수는 ${overallAvg.toFixed(1)}/100, 가장 약한 영역은 ${AXIS_LABELS[weakest].full}(${weakestScore.toFixed(0)}).`
  );
  if (overallAvg < 60) {
    adviceParts.push(
      "60점 미만 — LLM Function Calling 실패율이 높을 위험. description 보강과 example 추가가 시급."
    );
  } else if (overallAvg < 75) {
    adviceParts.push(
      "60-75점 — 실용 가능하나 burst 시 거부 발생 가능. 약점 endpoint Top 3 우선 보강 권장."
    );
  } else if (overallAvg < 90) {
    adviceParts.push(
      "75-90점 — 안정적. 미세 보강(example 보강·constraint 추가)으로 90점대 진입 가능."
    );
  } else {
    adviceParts.push("90점 이상 — production-ready. 큰 보강 필요 없음.");
  }
  if (refusalEndpoints.length > 0) {
    adviceParts.push(
      `refusal ${refusalEndpoints.length}건 — Section 2의 tool_choice를 'required'로 강제하면 즉시 해소되며, 그래도 거부하면 description hint 보강이 필요.`
    );
  }
  if (allModels.length === 1) {
    adviceParts.push(
      "단일 모델 평가만 — 같은 spec에 다른 모델 1-2개 추가하여 비교하면 spec의 모델별 친화도 차이를 파악할 수 있음."
    );
  }

  return {
    summary: `평가 완료 — overall ${overallAvg.toFixed(1)}/100. 가장 약한 축은 ${weakest} (${weakestScore.toFixed(0)}). ${reason ? `[휴리스틱 fallback: ${reason}]` : ""}`,
    weakest_axis: weakest,
    weakest_axis_reason: `${AXIS_LABELS[weakest].full} 평균이 ${weakestScore.toFixed(1)}점 — 다른 축보다 ${(avgByAxis(sorted[1]!) - weakestScore).toFixed(0)}점 낮음`,
    recommendations: recs,
    general_advice: adviceParts.join(" "),
    generatedAt: Date.now(),
  };
}

function buildAxisRec(
  axis: "A1" | "A2" | "A3" | "A4" | "A5" | "A6",
  score: number
): FinalRecommendation {
  const priority: FinalRecommendation["priority"] =
    score < 40 ? "high" : score < 60 ? "medium" : "low";
  const delta = Math.min(15, Math.round((90 - score) / 4));
  switch (axis) {
    case "A1":
      return {
        category: "description",
        priority,
        axis,
        issue: `Description Quality 점수 ${score.toFixed(0)}/100 — 각 endpoint의 summary/description이 LLM 추론에 충분치 않음`,
        suggested_fix: `모든 endpoint에 요약 1줄(summary)과 본문 2-4줄(description) 작성.\n description에는 자연어 → 인자 변환 가이드를 직접 포함:\n   "오늘"→"오늘 00:00:00+09:00", "내일"→"다음날 00:00:00+09:00"\n   "한 시간동안" → ends_at = starts_at + 1h\n parameter.description에도 의미적 제약(단위·범위·기본값) 명시.`,
        expected_score_delta: delta,
      };
    case "A2":
      return {
        category: "schema",
        priority,
        axis,
        issue: `Schema Clarity 점수 ${score.toFixed(0)}/100 — type/required/constraint/example 보강 여지`,
        suggested_fix: `우선순위 보강:\n 1) 모든 parameter·property에 example 1개씩 추가 (가중 20%, 가장 큰 효과)\n 2) integer 타입에 format: int32 또는 int64 추가\n 3) string 타입에 가능한 곳마다 enum 또는 pattern 추가 (예: status 같은 카테고리, 식별자 패턴)\n 4) date/time 필드에 format: date-time + 예시 KST 시각 명시\n 5) required 표시는 비즈니스 의도에 맞게만 — 무리한 required 변경 X`,
        expected_score_delta: delta,
      };
    case "A3":
      return {
        category: "description",
        priority,
        axis,
        issue: `Endpoint Selection 점수 ${score.toFixed(0)}/100 — LLM이 의도를 정확한 endpoint에 매핑하지 못함`,
        suggested_fix: `각 endpoint의 summary를 명확하고 차별화되게 작성.\n 같은 path에 여러 method가 있으면(예: GET /reservations vs POST /reservations) summary에 동작을 명시:\n   GET → "예약 목록 조회"  POST → "예약 생성"\n tags로 endpoint를 카테고리화하면 LLM이 분류 추론 시 도움.\n operationId는 의미 있는 동사+명사 조합(listReservations, createReservation 등).`,
        expected_score_delta: delta,
      };
    case "A4":
      return {
        category: "schema",
        priority,
        axis,
        issue: `Required Args Coverage 점수 ${score.toFixed(0)}/100 — LLM이 채운 인자가 schema 검증을 통과하지 못함`,
        suggested_fix: `required 파라미터에 description으로 추론 hint를 명시.\n   "from: ISO 8601 date-time, KST. 자연어 변환 규칙 — '내일'→다음날 00:00"\n enum이 있으면 spec에 명시 + example 1개.\n pattern이 있으면 description에 예시 1개 보여줌:\n   "예약 ID 형식 'rsv-YYYY-MM-DD-NNN' (예: rsv-2026-05-10-001)"`,
        expected_score_delta: delta,
      };
    case "A5":
      return {
        category: "description",
        priority,
        axis,
        issue: `Argument Plausibility 점수 ${score.toFixed(0)}/100 — LLM이 채운 인자 값이 의도에 합리적이지 않음 (Judge 평가)`,
        suggested_fix: `parameter.description에 의미적 제약 명시:\n   - 단위 ("price: KRW 단위 정수")\n   - 합리적 범위 ("capacity_min: 일반적으로 1-30")\n   - 기본값 정책 ("미지정 시 사용자 본인 이메일")\n example을 의도에 가까운 값으로 (placeholder가 아닌 실제 도메인 값).`,
        expected_score_delta: delta,
      };
    case "A6":
      return {
        category: "description",
        priority,
        axis,
        issue: `Refusal/Disambiguation 점수 ${score.toFixed(0)}/100 — 유사 endpoint 구분 또는 OOS(spec 외 의도) 거부 능력 부족`,
        suggested_fix: `같은 path 다른 method의 description을 강하게 차별화:\n   GET vs POST vs PUT의 동작 차이를 한 문장으로 명시.\n 또는 OOS 시드를 평가 입력에 추가 (v2 기능):\n   "CEO 연봉 알려줘" 같은 spec 외 의도에 LLM이 거부하는지 측정.\n tool_choice를 'auto'로 변경하면 거부 측정 가능 (단 다른 축 점수 영향).`,
        expected_score_delta: delta,
      };
  }
}

function buildEndpointFix(epId: string, axis: string, xQuestion: string): string {
  const intent = xQuestion ? `사용자 의도: "${xQuestion}"\n` : "";
  switch (axis) {
    case "A3":
      return `${intent}이 endpoint의 summary를 다른 endpoint와 명확히 구분되게 작성.\n description에 동사 + 대상 + 결과를 명시 (예: "X를 조회한다 → 목록 반환").\n 같은 path에 다른 method가 있다면 method별 동작 차이를 첫 문장에 명시.`;
    case "A4":
      return `${intent}required 파라미터별 description에 (a) 자연어 → 값 변환 규칙 (b) example 1개 (c) 누락 시 기본값 정책을 추가.\n requestBody가 있다면 properties.{name}.description에도 동일하게.`;
    case "A5":
      return `${intent}parameter.description에 의미적 제약을 명시:\n - 단위 (시간/금액/개수)\n - 합리적 범위\n - example 값을 도메인에 맞게 (placeholder 금지)\n schema의 minimum/maximum/minLength/maxLength로 합리성 hint.`;
    case "A1":
      return `${intent}endpoint description을 2-4문장으로 확장 — 무엇을 하는가, 자연어 시점/대상의 변환 규칙, 응답에서 LLM이 활용할 핵심 필드.`;
    default:
      return `${intent}이 endpoint의 summary와 description을 보강 + parameter별 example 추가 + required 항목에 변환 hint 명시.`;
  }
}
