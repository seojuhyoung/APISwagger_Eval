import { describe, it, expect } from "vitest";
import { aggregateResult, type CallScore } from "@/lib/eval/scoreAggregator";
import type { ModelCall, StaticDiagnosticResult } from "@/types";

const staticDiag: StaticDiagnosticResult = {
  A1: 80,
  A2: 70,
  A2_breakdown: {
    typeRatio: 0.9,
    requiredRatio: 0.85,
    constraintRatio: 0.5,
    exampleRatio: 0.3,
    refRatio: 0.7,
  },
  A1_breakdown: null,
};

function fakeCall(id: string, model: string, rep: number): ModelCall {
  return {
    id,
    endpointId: id.split("::")[0]!,
    model,
    repetitionIndex: rep,
    prompt: {},
    rawResponse: {},
    parsed: null,
    latencyMs: 100,
    tokenUsage: { prompt: 0, completion: 0, total: 0 },
    status: "success",
    judgeVerdict: null,
    timestamp: 0,
  };
}

describe("scoreAggregator.aggregateResult", () => {
  it("단일 모델/단일 endpoint/단일 rep을 집계한다", () => {
    const cs: CallScore[] = [
      {
        endpointId: "GET /users",
        model: "gpt-4",
        repetitionIndex: 0,
        call: fakeCall("GET /users::gpt-4::0", "gpt-4", 0),
        A3: 100,
        A4: 100,
        A5: 90,
        A6: 0,
      },
    ];
    const result = aggregateResult({
      models: ["gpt-4"],
      endpoints: [{ id: "GET /users", xQuestion: "사용자 목록" }],
      callScores: cs,
      staticDiagnostic: staticDiag,
      runId: "test-run",
      a6ByModel: { "gpt-4": 80 },
    });
    expect(result.byModel["gpt-4"]?.A3).toBe(100);
    expect(result.byModel["gpt-4"]?.A4).toBe(100);
    expect(result.byModel["gpt-4"]?.A5).toBe(90);
    expect(result.byModel["gpt-4"]?.A6).toBe(80);
    expect(result.byModel["gpt-4"]?.rank).toBe("best");
  });

  it("여러 모델 — 점수 순으로 best/weakest 부여", () => {
    const cs: CallScore[] = ["gpt-4", "claude"].flatMap((m) => [
      {
        endpointId: "GET /a",
        model: m,
        repetitionIndex: 0,
        call: fakeCall(`GET /a::${m}::0`, m, 0),
        A3: m === "gpt-4" ? 100 : 50,
        A4: m === "gpt-4" ? 100 : 60,
        A5: m === "gpt-4" ? 95 : 50,
        A6: 0,
      },
    ]);
    const result = aggregateResult({
      models: ["gpt-4", "claude"],
      endpoints: [{ id: "GET /a", xQuestion: "x" }],
      callScores: cs,
      staticDiagnostic: staticDiag,
      runId: "r",
      a6ByModel: { "gpt-4": 80, claude: 40 },
    });
    expect(result.byModel["gpt-4"]?.rank).toBe("best");
    expect(result.byModel.claude?.rank).toBe("weakest");
  });

  it("severity는 overallAvg에 따라 매핑", () => {
    const result = aggregateResult({
      models: ["gpt-4"],
      endpoints: [{ id: "GET /a", xQuestion: "x" }],
      callScores: [
        {
          endpointId: "GET /a",
          model: "gpt-4",
          repetitionIndex: 0,
          call: fakeCall("GET /a::gpt-4::0", "gpt-4", 0),
          A3: 0,
          A4: 0,
          A5: 0,
          A6: 0,
        },
      ],
      staticDiagnostic: { ...staticDiag, A1: 0, A2: 0 },
      runId: "r",
      a6ByModel: { "gpt-4": 0 },
    });
    expect(result.byEndpoint[0]?.severity).toBe("critical");
  });
});
