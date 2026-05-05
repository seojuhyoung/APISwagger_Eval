// @TASK P2-COST - 평가 실행 사전 비용/시간 추정
// @SPEC specs/domain/resources.yaml#cost_estimate
// @TEST __tests__/lib/costEstimate.test.ts

import type { CostEstimate } from "@/types";

export interface CostEstimateInput {
  endpointCount: number;
  models: string[];
  repetitions: number;
  concurrency: number;
}

const TOKENS_PER_CALL = 300;
const AVG_LATENCY_SEC = 2;
const WARN_TOTAL_CALLS = 100;
const WARN_DURATION_SEC = 600;

// USD per 1K tokens (단순 평균 — input/output 구분 없이)
const MODEL_COST_TABLE: Record<string, number> = {
  "gpt-4": 0.03,
  "gpt-4-turbo": 0.01,
  "claude-3-sonnet": 0.003,
};
const DEFAULT_COST_PER_1K = 0.01;

function costPer1K(model: string): number {
  // 키 일부 매칭 (gpt-4-1106 같은 변형 지원)
  const direct = MODEL_COST_TABLE[model];
  if (typeof direct === "number") return direct;
  for (const [key, value] of Object.entries(MODEL_COST_TABLE)) {
    if (model.startsWith(key)) return value;
  }
  return DEFAULT_COST_PER_1K;
}

export function computeCostEstimate(input: CostEstimateInput): CostEstimate {
  const { endpointCount, models, repetitions, concurrency } = input;

  const totalCalls = Math.max(0, endpointCount * models.length * repetitions);
  const estimatedTokens = totalCalls * TOKENS_PER_CALL;

  // 모델별 토큰 비용 = (호출당 토큰) × (해당 모델 호출 수) × (단가/1K)
  const callsPerModel = endpointCount * repetitions;
  let estimatedCostUSD = 0;
  for (const m of models) {
    const tokens = callsPerModel * TOKENS_PER_CALL;
    estimatedCostUSD += (tokens / 1000) * costPer1K(m);
  }
  // 소수점 4자리 반올림
  estimatedCostUSD = Math.max(0, Math.round(estimatedCostUSD * 10000) / 10000);

  const safeConcurrency = Math.max(1, concurrency);
  const estimatedDurationSec =
    totalCalls === 0 ? 0 : (totalCalls / safeConcurrency) * AVG_LATENCY_SEC;

  const hasWarning =
    totalCalls > WARN_TOTAL_CALLS || estimatedDurationSec > WARN_DURATION_SEC;

  return {
    totalCalls,
    estimatedTokens,
    estimatedCostUSD,
    estimatedDurationSec: Math.round(estimatedDurationSec),
    hasWarning,
  };
}
