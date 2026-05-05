import { describe, it, expect } from "vitest";
import { computeCostEstimate } from "@/lib/eval/costEstimate";

describe("computeCostEstimate", () => {
  it("flags a warning for 35 endpoints × 3 models × 3 repetitions (315 calls)", () => {
    const est = computeCostEstimate({
      endpointCount: 35,
      models: ["gpt-4", "gpt-4-turbo", "claude-3-sonnet"],
      repetitions: 3,
      concurrency: 3,
    });
    expect(est.totalCalls).toBe(315);
    expect(est.estimatedTokens).toBe(315 * 300);
    expect(est.hasWarning).toBe(true);
    expect(est.estimatedCostUSD).toBeGreaterThan(0);
    expect(est.estimatedDurationSec).toBeGreaterThan(0);
  });

  it("does NOT warn for 5 endpoints × 1 model × 1 repetition (5 calls)", () => {
    const est = computeCostEstimate({
      endpointCount: 5,
      models: ["gpt-4-turbo"],
      repetitions: 1,
      concurrency: 3,
    });
    expect(est.totalCalls).toBe(5);
    expect(est.estimatedTokens).toBe(1500);
    expect(est.hasWarning).toBe(false);
  });

  it("returns zeros for empty input", () => {
    const est = computeCostEstimate({
      endpointCount: 0,
      models: [],
      repetitions: 1,
      concurrency: 1,
    });
    expect(est.totalCalls).toBe(0);
    expect(est.estimatedTokens).toBe(0);
    expect(est.estimatedCostUSD).toBe(0);
    expect(est.estimatedDurationSec).toBe(0);
    expect(est.hasWarning).toBe(false);
  });
});
