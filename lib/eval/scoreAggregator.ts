import {
  type AxisId,
  type EndpointScoreRow,
  type EvaluationResult,
  type ModelCall,
  type ModelScoreSummary,
  type ScoreSeverity,
  type StaticDiagnosticResult,
  severityFromScore,
} from "@/types";

/**
 * 모델 호출 결과 매트릭스를 집계하여 EvaluationResult를 만든다.
 *
 * 입력 — endpoint × model × repetition으로 이미 라벨링된 ModelCall 리스트
 * 출력 — byModel + byEndpoint + callIndex 구조의 EvaluationResult
 */

export interface AxisRecord {
  A1?: number | null; // 정적 (모델 무관) — staticDiagnostic에서 가져옴
  A2: number; // 정적
  A3: number;
  A4: number;
  A5: number;
  A6: number;
}

export interface CallScore {
  endpointId: string;
  model: string;
  repetitionIndex: number;
  call: ModelCall;
  /** 동적 axes per call */
  A3: number;
  A4: number;
  A5: number;
  /** A6는 보통 집계 단위라 per-call에는 단일 boolean만 보관 */
  A6: number;
}

export interface AggregateInput {
  models: string[];
  endpoints: { id: string; xQuestion: string }[];
  callScores: CallScore[];
  staticDiagnostic: StaticDiagnosticResult;
  runId: string;
  /** model별 A6 집계 점수 (refusalScorer.scoreRefusalAggregate 결과) */
  a6ByModel: Record<string, number>;
}

export function aggregateResult(input: AggregateInput): EvaluationResult {
  const { models, endpoints, callScores, staticDiagnostic, runId, a6ByModel } =
    input;

  const callIndex: Record<string, ModelCall> = {};
  for (const cs of callScores) {
    callIndex[cs.call.id] = cs.call;
  }

  // -------- byModel --------
  const byModel: Record<string, ModelScoreSummary> = {};
  for (const model of models) {
    const calls = callScores.filter((c) => c.model === model);
    const a3 = avgOrZero(calls.map((c) => c.A3));
    const a4 = avgOrZero(calls.map((c) => c.A4));
    const a5 = avgOrZero(calls.map((c) => c.A5));
    const a6 = a6ByModel[model] ?? 0;

    const repsByEndpoint = groupBy(calls, (c) => c.endpointId);
    const stdev = computeStdev(repsByEndpoint);

    const overall = weightedOverall({
      A1: staticDiagnostic.A1 ?? null,
      A2: staticDiagnostic.A2,
      A3: a3,
      A4: a4,
      A5: a5,
      A6: a6,
    });

    byModel[model] = {
      model,
      A1: staticDiagnostic.A1 ?? null,
      A2: staticDiagnostic.A2,
      A3: a3,
      A4: a4,
      A5: a5,
      A6: a6,
      overall,
      stdev,
      rank: "mid",
    };
  }
  assignRanks(byModel);

  // -------- byEndpoint --------
  const byEndpoint: EndpointScoreRow[] = endpoints.map((ep) => {
    const scoresByModel: Record<string, Record<string, number | null>> = {};
    for (const model of models) {
      const calls = callScores.filter(
        (c) => c.endpointId === ep.id && c.model === model
      );
      const a3 = avgOrZero(calls.map((c) => c.A3));
      const a4 = avgOrZero(calls.map((c) => c.A4));
      const a5 = avgOrZero(calls.map((c) => c.A5));
      const a6 = avgOrZero(calls.map((c) => c.A6));
      const overall = weightedOverall({
        A1: staticDiagnostic.A1 ?? null,
        A2: staticDiagnostic.A2,
        A3: a3,
        A4: a4,
        A5: a5,
        A6: a6,
      });
      scoresByModel[model] = {
        A1: staticDiagnostic.A1 ?? null,
        A2: staticDiagnostic.A2,
        A3: a3,
        A4: a4,
        A5: a5,
        A6: a6,
        overall,
      };
    }
    const overallAvg = avgOrZero(
      Object.values(scoresByModel).map((s) => Number(s.overall ?? 0))
    );
    const severity: ScoreSeverity = severityFromScore(overallAvg) ?? "critical";
    const weakestAxis = findWeakestAxis(scoresByModel);
    return {
      endpointId: ep.id,
      xQuestion: ep.xQuestion,
      scoresByModel,
      overallAvg,
      severity,
      weakestAxis,
    };
  });

  return {
    runId,
    completedAt: Date.now(),
    models,
    byModel,
    byEndpoint,
    callIndex,
    staticDiagnostic,
  };
}

const AXIS_WEIGHTS: Record<AxisId, number> = {
  A1: 0.15,
  A2: 0.15,
  A3: 0.2,
  A4: 0.2,
  A5: 0.2,
  A6: 0.1,
};

function weightedOverall(rec: AxisRecord): number {
  let totalWeight = 0;
  let sum = 0;
  if (rec.A1 !== null && rec.A1 !== undefined) {
    sum += rec.A1 * AXIS_WEIGHTS.A1;
    totalWeight += AXIS_WEIGHTS.A1;
  }
  sum += rec.A2 * AXIS_WEIGHTS.A2;
  totalWeight += AXIS_WEIGHTS.A2;
  sum += rec.A3 * AXIS_WEIGHTS.A3;
  totalWeight += AXIS_WEIGHTS.A3;
  sum += rec.A4 * AXIS_WEIGHTS.A4;
  totalWeight += AXIS_WEIGHTS.A4;
  sum += rec.A5 * AXIS_WEIGHTS.A5;
  totalWeight += AXIS_WEIGHTS.A5;
  sum += rec.A6 * AXIS_WEIGHTS.A6;
  totalWeight += AXIS_WEIGHTS.A6;
  return totalWeight === 0 ? 0 : sum / totalWeight;
}

function avgOrZero(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function groupBy<T, K>(arr: T[], key: (t: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const t of arr) {
    const k = key(t);
    const list = m.get(k) ?? [];
    list.push(t);
    m.set(k, list);
  }
  return m;
}

function computeStdev(
  groups: Map<string, CallScore[]>
): Record<AxisId, number> | null {
  let allRepsHaveMultiple = true;
  for (const [, list] of groups) {
    if (list.length < 2) {
      allRepsHaveMultiple = false;
      break;
    }
  }
  if (!allRepsHaveMultiple) return null;

  const axes: AxisId[] = ["A3", "A4", "A5"];
  const result = {} as Record<AxisId, number>;
  for (const axis of axes) {
    const vals: number[] = [];
    for (const [, list] of groups) {
      vals.push(avgOrZero(list.map((c) => (c[axis as "A3" | "A4" | "A5"] as number) ?? 0)));
    }
    result[axis] = stdev(vals);
  }
  result.A1 = 0;
  result.A2 = 0;
  result.A6 = 0;
  return result;
}

function stdev(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function assignRanks(byModel: Record<string, ModelScoreSummary>) {
  const entries = Object.entries(byModel);
  if (entries.length === 0) return;
  entries.sort((a, b) => b[1].overall - a[1].overall);
  for (let i = 0; i < entries.length; i++) {
    const [model] = entries[i]!;
    if (i === 0) byModel[model]!.rank = "best";
    else if (i === entries.length - 1 && entries.length > 1)
      byModel[model]!.rank = "weakest";
    else if (i === 1) byModel[model]!.rank = "baseline";
    else byModel[model]!.rank = "mid";
  }
}

function findWeakestAxis(
  scoresByModel: Record<string, Record<string, number | null>>
): AxisId | null {
  const axes: AxisId[] = ["A1", "A2", "A3", "A4", "A5", "A6"];
  let weakest: AxisId | null = null;
  let minScore = Infinity;
  for (const axis of axes) {
    const vals: number[] = [];
    for (const m of Object.values(scoresByModel)) {
      const v = m[axis];
      if (typeof v === "number") vals.push(v);
    }
    const avg = avgOrZero(vals);
    if (avg < minScore) {
      minScore = avg;
      weakest = axis;
    }
  }
  return weakest;
}
