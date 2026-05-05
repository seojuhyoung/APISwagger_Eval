// @TASK P5 — exportMarkdown unit tests
// @TEST __tests__/lib/export/exportMarkdown.test.ts
import { describe, it, expect } from "vitest";
import { buildMarkdown } from "@/lib/export/exportMarkdown";
import type { EvaluationResult } from "@/types";

const mockResult: EvaluationResult = {
  runId: "run-md-test",
  completedAt: new Date("2026-05-05T09:00:00Z").getTime(),
  models: ["gpt-4", "claude-3"],
  byModel: {
    "gpt-4": {
      model: "gpt-4",
      A1: 75.0,
      A2: 68.5,
      A3: 82.3,
      A4: 71.0,
      A5: 63.1,
      A6: 70.2,
      overall: 71.7,
      rank: "best",
    },
    "claude-3": {
      model: "claude-3",
      A1: 70.0,
      A2: 72.1,
      A3: 75.4,
      A4: 68.0,
      A5: 60.2,
      A6: 65.8,
      overall: 68.6,
      rank: "baseline",
    },
  },
  byEndpoint: [
    {
      endpointId: "GET /users",
      xQuestion: "List all users",
      scoresByModel: {
        "gpt-4": { A1: 75, A2: 68, A3: 90, A4: 70, A5: 65, A6: 70 },
        "claude-3": { A1: 70, A2: 72, A3: 85, A4: 65, A5: 60, A6: 68 },
      },
      overallAvg: 74.2,
      severity: "ok",
      weakestAxis: "A5",
    },
    {
      endpointId: "POST /orders",
      xQuestion: "Create a new order",
      scoresByModel: {
        "gpt-4": { A1: 30, A2: 35, A3: 40, A4: 25, A5: 20, A6: 30 },
        "claude-3": { A1: 28, A2: 33, A3: 38, A4: 22, A5: 18, A6: 28 },
      },
      overallAvg: 29.1,
      severity: "critical",
      weakestAxis: "A5",
    },
    {
      endpointId: "DELETE /items/{id}",
      xQuestion: "Delete an item by ID",
      scoresByModel: {
        "gpt-4": { A1: 80, A2: 75, A3: 85, A4: 72, A5: 68, A6: 75 },
      },
      overallAvg: 75.8,
      severity: "ok",
      weakestAxis: "A5",
    },
  ],
  callIndex: {},
  staticDiagnostic: {
    A1: 75,
    A2: 68,
    A2_breakdown: {
      typeRatio: 0.8,
      requiredRatio: 0.9,
      constraintRatio: 0.5,
      exampleRatio: 0.3,
      refRatio: 0.2,
    },
    A1_breakdown: {
      summaryProvidedRatio: 0.8,
      paramsDescribedRatio: 0.7,
    },
  },
};

describe("buildMarkdown", () => {
  it("includes the report title", () => {
    const md = buildMarkdown(mockResult);
    expect(md).toContain("# Swagger LLM 친화성 평가 리포트");
  });

  it("includes the run ID", () => {
    const md = buildMarkdown(mockResult);
    expect(md).toContain("run-md-test");
  });

  it("includes all model names in the summary table", () => {
    const md = buildMarkdown(mockResult);
    expect(md).toContain("gpt-4");
    expect(md).toContain("claude-3");
  });

  it("includes model overall scores", () => {
    const md = buildMarkdown(mockResult);
    expect(md).toContain("71.7"); // gpt-4 overall
    expect(md).toContain("68.6"); // claude-3 overall
  });

  it("includes model rank information", () => {
    const md = buildMarkdown(mockResult);
    expect(md).toContain("best");
    expect(md).toContain("baseline");
  });

  it("includes all 6 axis descriptions", () => {
    const md = buildMarkdown(mockResult);
    expect(md).toContain("A1");
    expect(md).toContain("A2");
    expect(md).toContain("A3");
    expect(md).toContain("A4");
    expect(md).toContain("A5");
    expect(md).toContain("A6");
    // axis full names
    expect(md).toContain("Description Quality");
    expect(md).toContain("Schema Clarity");
    expect(md).toContain("Endpoint Selection");
    expect(md).toContain("Required Args Coverage");
    expect(md).toContain("Argument Plausibility");
    expect(md).toContain("Refusal/Disambiguation");
  });

  it("includes the weakest endpoint section", () => {
    const md = buildMarkdown(mockResult);
    expect(md).toContain("약점 endpoint");
    // POST /orders has the lowest overallAvg (29.1) — should appear
    expect(md).toContain("POST /orders");
    expect(md).toContain("critical");
  });

  it("weak endpoint list is sorted ascending by overallAvg", () => {
    const md = buildMarkdown(mockResult);
    const postOrdersIdx = md.indexOf("POST /orders");
    const getUsersIdx = md.indexOf("GET /users");
    // POST /orders (29.1) should appear before GET /users (74.2) in weak list
    // Both appear in the weak list section
    expect(postOrdersIdx).toBeGreaterThan(0);
    expect(getUsersIdx).toBeGreaterThan(0);
    // POST/orders appears earlier in weakest section since sorted asc
    const weakSection = md.substring(md.indexOf("약점 endpoint"));
    expect(weakSection.indexOf("POST /orders")).toBeLessThan(
      weakSection.indexOf("GET /users")
    );
  });

  it("axis table includes completedAt ISO timestamp", () => {
    const md = buildMarkdown(mockResult);
    expect(md).toContain("2026-05-05");
  });

  it("limits weak endpoint list to top 10", () => {
    // Build a result with 12 endpoints all with different scores
    const bigResult: EvaluationResult = {
      ...mockResult,
      byEndpoint: Array.from({ length: 12 }, (_, i) => ({
        endpointId: `GET /endpoint-${i}`,
        xQuestion: `Question ${i}`,
        scoresByModel: { "gpt-4": {} },
        overallAvg: i * 5,
        severity: "warning" as const,
        weakestAxis: "A5" as const,
      })),
    };
    const md = buildMarkdown(bigResult);
    // Should only contain up to 10 endpoint entries in the weak list
    const weakSection = md.substring(md.indexOf("약점 endpoint"));
    const matchCount = (weakSection.match(/GET \/endpoint-/g) ?? []).length;
    expect(matchCount).toBeLessThanOrEqual(10);
  });
});
