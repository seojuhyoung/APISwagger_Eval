// @TASK P5 — ResultSection unit tests
// @TEST __tests__/components/ResultSection.test.tsx
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { vi, describe, it, beforeEach, expect } from "vitest";
import { ResultSection } from "@/components/wizard/ResultSection";
import { useWizardStore } from "@/store/wizardStore";
import type { EvaluationResult } from "@/types";

// ── mock Recharts to avoid SVG rendering issues in jsdom ──────────────
vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="responsive-container">{children}</div>
  ),
  RadarChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="recharts-radar">{children}</div>
  ),
  Radar: () => <div data-testid="radar-series" />,
  PolarGrid: () => <div />,
  PolarAngleAxis: () => <div />,
  PolarRadiusAxis: () => <div />,
  Legend: () => <div data-testid="recharts-legend" />,
}));

// ── mock export libs ──────────────────────────────────────────────────
vi.mock("@/lib/export/exportPNG", () => ({
  exportNodeAsPNG: vi.fn(),
}));
vi.mock("@/lib/export/exportJSON", () => ({
  exportEvaluationAsJSON: vi.fn(),
}));
vi.mock("@/lib/export/exportMarkdown", () => ({
  exportEvaluationAsMarkdown: vi.fn(),
}));

import { exportEvaluationAsJSON } from "@/lib/export/exportJSON";
import { exportEvaluationAsMarkdown } from "@/lib/export/exportMarkdown";
const mockExportJSON = vi.mocked(exportEvaluationAsJSON);
const mockExportMarkdown = vi.mocked(exportEvaluationAsMarkdown);

const mockResult: EvaluationResult = {
  runId: "run-test-123",
  completedAt: new Date("2026-05-05T10:00:00Z").getTime(),
  models: ["gpt-4", "claude-3"],
  byModel: {
    "gpt-4": {
      model: "gpt-4",
      A1: 75,
      A2: 68,
      A3: 82,
      A4: 71,
      A5: 63,
      A6: 70,
      overall: 71.5,
      rank: "best",
    },
    "claude-3": {
      model: "claude-3",
      A1: 70,
      A2: 72,
      A3: 75,
      A4: 68,
      A5: 60,
      A6: 65,
      overall: 68.3,
      rank: "baseline",
    },
  },
  byEndpoint: [
    {
      endpointId: "GET /users",
      xQuestion: "List all users in the system",
      scoresByModel: {
        "gpt-4": { A1: 75, A2: 80, A3: 90, A4: 70, A5: 65, A6: 70 },
        "claude-3": { A1: 70, A2: 75, A3: 85, A4: 65, A5: 60, A6: 68 },
      },
      overallAvg: 74.2,
      severity: "ok",
      weakestAxis: "A5",
    },
    {
      endpointId: "POST /orders",
      xQuestion: "Create a new order",
      scoresByModel: {
        "gpt-4": { A1: 50, A2: 55, A3: 60, A4: 45, A5: 35, A6: 40 },
        "claude-3": { A1: 45, A2: 50, A3: 55, A4: 40, A5: 30, A6: 38 },
      },
      overallAvg: 45.3,
      severity: "warning",
      weakestAxis: "A5",
    },
  ],
  callIndex: {
    "GET /users::gpt-4::0": {
      id: "GET /users::gpt-4::0",
      endpointId: "GET /users",
      model: "gpt-4",
      repetitionIndex: 0,
      prompt: { intent: "List all users" },
      rawResponse: { choices: [{ message: { content: "test" } }] },
      parsed: {
        chosenEndpointId: "GET /users",
        arguments: { limit: 10 },
        missingRequired: [],
        typeViolations: [],
        matchedExpected: true,
      },
      latencyMs: 320,
      tokenUsage: { prompt: 100, completion: 50, total: 150 },
      status: "success",
      judgeVerdict: {
        score: 85,
        reason: "Arguments are plausible and well-formed",
        confidence: 0.9,
      },
      timestamp: Date.now(),
    },
  },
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

function setResultInStore(result: EvaluationResult | null) {
  useWizardStore.setState({
    step: "result",
    result,
    config: {
      gatewayEndpoint: "https://api.example.com/v1",
      apiKey: "test-key",
      models: ["gpt-4", "claude-3"],
      repetitions: 1,
      temperature: 0.1,
      maxTokens: 200,
      timeoutSeconds: 30,
      concurrency: 3,
      endpointFilter: null,
      gatewayReachable: true,
    },
  });
}

describe("ResultSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows placeholder when result is null", () => {
    setResultInStore(null);
    render(<ResultSection />);
    expect(screen.getByText(/평가를 먼저 실행/)).toBeInTheDocument();
  });

  it("renders section title and model cards when result is provided", () => {
    setResultInStore(mockResult);
    render(<ResultSection />);
    expect(screen.getByText("4. 평가 결과")).toBeInTheDocument();
    expect(screen.getByTestId("score-summary-header")).toBeInTheDocument();
    expect(screen.getByTestId("model-card-gpt-4")).toBeInTheDocument();
    expect(screen.getByTestId("model-card-claude-3")).toBeInTheDocument();
  });

  it("renders overall scores for each model", () => {
    setResultInStore(mockResult);
    render(<ResultSection />);
    // gpt-4 overall: 71.5 displayed as "71.5"
    expect(screen.getByTestId("model-card-gpt-4")).toHaveTextContent("71.5");
    expect(screen.getByTestId("model-card-claude-3")).toHaveTextContent("68.3");
  });

  it("renders radar chart and legend", () => {
    setResultInStore(mockResult);
    render(<ResultSection />);
    expect(screen.getByTestId("radar-chart")).toBeInTheDocument();
    expect(screen.getAllByTestId("radar-series").length).toBe(2);
  });

  it("renders endpoint heatmap with rows", () => {
    setResultInStore(mockResult);
    render(<ResultSection />);
    const heatmap = screen.getByTestId("endpoint-heatmap");
    expect(heatmap).toBeInTheDocument();
    expect(screen.getByText("GET /users")).toBeInTheDocument();
    expect(screen.getByText("POST /orders")).toBeInTheDocument();
  });

  it("clicking a heatmap row opens the drilldown drawer", async () => {
    setResultInStore(mockResult);
    render(<ResultSection />);

    const row = screen.getByRole("button", { name: /GET \/users/ });
    fireEvent.click(row);

    await waitFor(() => {
      expect(screen.getByTestId("drilldown-drawer")).toBeInTheDocument();
    });
  });

  it("shows model compare table with axis columns", () => {
    setResultInStore(mockResult);
    render(<ResultSection />);
    const table = screen.getByTestId("model-compare-table");
    expect(table).toBeInTheDocument();
    // Check axis column headers
    expect(table).toHaveTextContent("A1");
    expect(table).toHaveTextContent("A2");
    expect(table).toHaveTextContent("A6");
  });

  it("calls exportEvaluationAsJSON when JSON button is clicked", () => {
    setResultInStore(mockResult);
    render(<ResultSection />);
    fireEvent.click(screen.getByRole("button", { name: "JSON으로 내보내기" }));
    expect(mockExportJSON).toHaveBeenCalledWith(mockResult);
  });

  it("calls exportEvaluationAsMarkdown when Markdown button is clicked", () => {
    setResultInStore(mockResult);
    render(<ResultSection />);
    fireEvent.click(screen.getByRole("button", { name: "Markdown으로 내보내기" }));
    expect(mockExportMarkdown).toHaveBeenCalledWith(mockResult);
  });

  it("clicking 새 평가 resets store and goes to intake", () => {
    setResultInStore(mockResult);
    render(<ResultSection />);
    fireEvent.click(screen.getByRole("button", { name: "새 평가 시작" }));
    const state = useWizardStore.getState();
    expect(state.step).toBe("intake");
    expect(state.result).toBeNull();
  });
});
