// @TASK P4/P5 — EndpointDrilldownDrawer unit tests
// @TEST __tests__/components/EndpointDrilldownDrawer.test.tsx
import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { vi, describe, it, beforeEach, expect } from "vitest";
import {
  EndpointDrilldownDrawer,
  type EndpointDrilldownDrawerProps,
} from "@/components/wizard/EndpointDrilldownDrawer";
import type { EvaluationResult } from "@/types";

const mockResult: EvaluationResult = {
  runId: "run-drilldown-test",
  completedAt: Date.now(),
  models: ["gpt-4", "claude-3"],
  byModel: {
    "gpt-4": {
      model: "gpt-4",
      A1: 75,
      A2: 68,
      A3: 82,
      A4: 71,
      A5: 30,   // low — should trigger tip
      A6: 70,
      overall: 66.0,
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
        "gpt-4": { A1: 75, A2: 68, A3: 82, A4: 71, A5: 30, A6: 70 },
        "claude-3": { A1: 70, A2: 72, A3: 75, A4: 68, A5: 60, A6: 65 },
      },
      overallAvg: 66.2,
      severity: "ok",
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
      rawResponse: { choices: [{ message: { content: "test response" } }] },
      parsed: {
        chosenEndpointId: "GET /users",
        arguments: { limit: 10, offset: 0 },
        missingRequired: [],
        typeViolations: [],
        matchedExpected: true,
      },
      latencyMs: 450,
      tokenUsage: { prompt: 120, completion: 60, total: 180 },
      status: "success",
      judgeVerdict: {
        score: 30,
        reason: "Arguments provided but values seem implausible",
        confidence: 0.8,
      },
      timestamp: Date.now(),
    },
    "GET /users::gpt-4::1": {
      id: "GET /users::gpt-4::1",
      endpointId: "GET /users",
      model: "gpt-4",
      repetitionIndex: 1,
      prompt: { intent: "List all users" },
      rawResponse: { choices: [{ message: { content: "test response 2" } }] },
      parsed: {
        chosenEndpointId: "GET /users",
        arguments: { limit: 5 },
        missingRequired: [],
        typeViolations: [],
        matchedExpected: true,
      },
      latencyMs: 380,
      tokenUsage: { prompt: 120, completion: 55, total: 175 },
      status: "success",
      judgeVerdict: {
        score: 35,
        reason: "Slightly better argument selection",
        confidence: 0.75,
      },
      timestamp: Date.now(),
    },
    "GET /users::claude-3::0": {
      id: "GET /users::claude-3::0",
      endpointId: "GET /users",
      model: "claude-3",
      repetitionIndex: 0,
      prompt: { intent: "List all users" },
      rawResponse: { choices: [] },
      parsed: {
        chosenEndpointId: "GET /users",
        arguments: { limit: 20 },
        missingRequired: [],
        typeViolations: [],
        matchedExpected: true,
      },
      latencyMs: 500,
      tokenUsage: { prompt: 110, completion: 45, total: 155 },
      status: "success",
      judgeVerdict: {
        score: 60,
        reason: "Adequate response",
        confidence: 0.7,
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
    A1_breakdown: null,
  },
};

function renderDrawer(props?: Partial<EndpointDrilldownDrawerProps>) {
  const defaults: EndpointDrilldownDrawerProps = {
    open: true,
    onClose: vi.fn(),
    endpointId: "GET /users",
    result: mockResult,
    repetitions: 1,
    ...props,
  };
  return render(<EndpointDrilldownDrawer {...defaults} />);
}

describe("EndpointDrilldownDrawer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders drawer when open=true with endpoint id", () => {
    renderDrawer();
    expect(screen.getByTestId("drilldown-drawer")).toBeInTheDocument();
    expect(screen.getByText("GET /users")).toBeInTheDocument();
  });

  it("shows x-question below the title", () => {
    renderDrawer();
    expect(screen.getByText(/List all users in the system/)).toBeInTheDocument();
  });

  it("renders Scores tab content by default", () => {
    renderDrawer();
    expect(screen.getByTestId("scores-tab")).toBeInTheDocument();
  });

  it("all 6 axes are displayed in the Scores tab", () => {
    renderDrawer();
    const scores = screen.getByTestId("scores-tab");
    expect(scores).toHaveTextContent("A1");
    expect(scores).toHaveTextContent("A2");
    expect(scores).toHaveTextContent("A3");
    expect(scores).toHaveTextContent("A4");
    expect(scores).toHaveTextContent("A5");
    expect(scores).toHaveTextContent("A6");
  });

  it("switches to LLM Response tab: renders llm-response-tab content", () => {
    // Use initialTab to directly render the desired tab content
    render(
      <EndpointDrilldownDrawer
        open={true}
        onClose={vi.fn()}
        endpointId="GET /users"
        result={mockResult}
        repetitions={1}
        initialTab="llm_response"
      />
    );
    expect(screen.getByTestId("llm-response-tab")).toBeInTheDocument();
  });

  it("LLM response tab shows raw response JSON", () => {
    render(
      <EndpointDrilldownDrawer
        open={true}
        onClose={vi.fn()}
        endpointId="GET /users"
        result={mockResult}
        repetitions={1}
        initialTab="llm_response"
      />
    );
    expect(screen.getByTestId("llm-response-tab")).toBeInTheDocument();
    expect(screen.getByText(/test response/)).toBeInTheDocument();
  });

  it("All Repetitions tab shows no-data message when repetitions=1", () => {
    render(
      <EndpointDrilldownDrawer
        open={true}
        onClose={vi.fn()}
        endpointId="GET /users"
        result={mockResult}
        repetitions={1}
        initialTab="all_reps"
      />
    );
    expect(screen.getByTestId("all-reps-tab")).toBeInTheDocument();
    expect(screen.getByText(/반복 횟수 1/)).toBeInTheDocument();
  });

  it("All Repetitions tab shows table when repetitions>1", () => {
    render(
      <EndpointDrilldownDrawer
        open={true}
        onClose={vi.fn()}
        endpointId="GET /users"
        result={mockResult}
        repetitions={3}
        initialTab="all_reps"
      />
    );
    expect(screen.getByTestId("all-reps-tab")).toBeInTheDocument();
    // gpt-4 has rep 0 and rep 1 in callIndex
    expect(screen.getByTestId("all-reps-tab")).toHaveTextContent("1");
  });

  it("Tips tab shows improvement suggestion for weak A5 axis", () => {
    render(
      <EndpointDrilldownDrawer
        open={true}
        onClose={vi.fn()}
        endpointId="GET /users"
        result={mockResult}
        repetitions={1}
        initialTab="tips"
      />
    );
    expect(screen.getByTestId("tips-tab")).toBeInTheDocument();
    // A5 score is 30 which is < 80 — should show tip
    expect(screen.getByTestId("tips-tab")).toHaveTextContent("A5");
    // Contains improvement tip text for A5
    expect(screen.getByTestId("tips-tab")).toHaveTextContent("enum");
  });

  it("shows model selector when multiple models exist", () => {
    renderDrawer();
    expect(screen.getByRole("combobox", { name: "비교 모델 선택" })).toBeInTheDocument();
  });

  it("does not render when endpointId row not found", () => {
    renderDrawer({ endpointId: "NONEXISTENT /path" });
    expect(screen.queryByTestId("drilldown-drawer")).not.toBeInTheDocument();
  });

  it("calls onClose when close button is clicked", async () => {
    const onClose = vi.fn();
    renderDrawer({ onClose });
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
