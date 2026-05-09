// @TASK P2-A2 - Schema Clarity (deterministic)
// @SPEC docs/planning/05-features.md#step-4-static-diagnosis-a1-a2
// @TEST __tests__/lib/staticA2.test.ts

import type { EndpointDescriptor, ParameterDescriptor, SwaggerSpec } from "@/types";

export interface A2Breakdown {
  typeRatio: number;
  requiredRatio: number;
  constraintRatio: number;
  exampleRatio: number;
  refRatio: number;
}

export interface StaticA2Result {
  score: number;
  breakdown: A2Breakdown;
}

// 산식 v2 — ref 가중치 제거 (LLM 친화도와 무관한 spec 스타일).
// 재배분: example +10, constraint +5, required -5
// type/required/constraint/example 4개 메트릭만 측정 (합 100).
const WEIGHTS = {
  type: 0.3,
  required: 0.25,
  constraint: 0.25,
  example: 0.2,
} as const;

function hasType(p: ParameterDescriptor): boolean {
  return typeof p.type === "string" && p.type.length > 0;
}

function hasConstraint(p: ParameterDescriptor): boolean {
  return (
    (Array.isArray(p.enum) && p.enum.length > 0) ||
    (typeof p.pattern === "string" && p.pattern.length > 0) ||
    (typeof p.format === "string" && p.format.length > 0)
  );
}

function hasExample(p: ParameterDescriptor): boolean {
  return p.example !== null && p.example !== undefined;
}

/**
 * required 비율은 path/query parameter 중 required 명시 비율로 계산.
 * (header/cookie/body는 제외 — A2의 핵심은 endpoint 호출 인자 명세.)
 * 모든 path/query param은 required: true|false 가 boolean 으로 채워져 있어야 적절.
 * 우리 ParameterDescriptor 는 required 가 항상 boolean 이므로
 * "required 가 true 인 비율"을 그대로 사용한다.
 */
function isPathOrQuery(p: ParameterDescriptor): boolean {
  return p.in === "path" || p.in === "query";
}

export function computeStaticA2(
  endpoints: EndpointDescriptor[],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _spec?: SwaggerSpec
): StaticA2Result {
  const allParams: ParameterDescriptor[] = endpoints.flatMap((e) => e.parameters);
  const total = allParams.length;

  if (total === 0) {
    // Neutral score for empty / parameterless spec
    return {
      score: 50,
      breakdown: {
        typeRatio: 0,
        requiredRatio: 0,
        constraintRatio: 0,
        exampleRatio: 0,
        refRatio: 0,
      },
    };
  }
  void _spec;

  const typeCount = allParams.filter(hasType).length;

  const reqCandidates = allParams.filter(isPathOrQuery);
  const requiredRatio =
    reqCandidates.length === 0
      ? 0
      : reqCandidates.filter((p) => p.required === true).length /
        reqCandidates.length;

  const constraintCount = allParams.filter(hasConstraint).length;
  const exampleCount = allParams.filter(hasExample).length;

  const typeRatio = typeCount / total;
  const constraintRatio = constraintCount / total;
  const exampleRatio = exampleCount / total;
  // ref 가중치 제거 — 점수 산출에서 무시. breakdown 표시 호환을 위해 0으로 고정.
  const refRatio = 0;

  const rawScore =
    typeRatio * WEIGHTS.type * 100 +
    requiredRatio * WEIGHTS.required * 100 +
    constraintRatio * WEIGHTS.constraint * 100 +
    exampleRatio * WEIGHTS.example * 100;

  const score = Math.min(100, Math.max(0, Math.round(rawScore)));

  return {
    score,
    breakdown: {
      typeRatio,
      requiredRatio,
      constraintRatio,
      exampleRatio,
      refRatio,
    },
  };
}
