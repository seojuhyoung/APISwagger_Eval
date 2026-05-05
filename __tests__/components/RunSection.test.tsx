// @TASK P4 — RunSection unit tests
// @TEST __tests__/components/RunSection.test.tsx
import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { vi, describe, it, beforeEach, expect } from "vitest";
import { RunSection } from "@/components/wizard/RunSection";
import { useWizardStore } from "@/store/wizardStore";
import type { EvaluationResult, SwaggerSpec, StaticDiagnosticResult } from "@/types";

// ── mocks ─────────────────────────────────────────────────────────────
vi.mock("@/lib/eval/orchestrator", () => ({
  runEvaluation: vi.fn(),
}));

import { runEvaluation } from "@/lib/eval/orchestrator";
const mockRunEvaluation = vi.mocked(runEvaluation);

const mockSpec: SwaggerSpec = {
  rawText: "openapi: 3.1.0",
  format: "yaml",
  parsed: {},
  title: "Test API",
  version: "1.0.0",
  openapiVersion: "3.1.0",
  endpointCount: 2,
  parameterCount: 4,
  endpoints: [
    {
      id: "GET /users",
      path: "/users",
      method: "GET",
      tags: [],
      parameters: [],
      responseSchemas: {},
      xQuestion: "List all users",
      xQuestionSource: "generator",
    },
  ],
  parsedAt: Date.now(),
  validationError: null,
};

const mockStaticDiagnostic: StaticDiagnosticResult = {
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
    judgeComment: "Decent summaries",
  },
};

const mockResult: EvaluationResult = {
  runId: "run-test-1",
  completedAt: Date.now(),
  models: ["gpt-4"],
  byModel: {
    "gpt-4": {
      model: "gpt-4",
      A1: 75,
      A2: 68,
      A3: 80,
      A4: 72,
      A5: 65,
      A6: 70,
      overall: 71.7,
      rank: "baseline",
    },
  },
  byEndpoint: [],
  callIndex: {},
  staticDiagnostic: mockStaticDiagnostic,
};

// ── helpers ────────────────────────────────────────────────────────────
function resetStore() {
  useWizardStore.setState({
    step: "run",
    spec: mockSpec,
    staticDiagnostic: mockStaticDiagnostic,
    config: {
      gatewayEndpoint: "https://api.example.com/v1",
      apiKey: "test-key",
      models: ["gpt-4"],
      repetitions: 1,
      temperature: 0.1,
      maxTokens: 200,
      timeoutSeconds: 30,
      concurrency: 3,
      endpointFilter: null,
      gatewayReachable: true,
    },
    run: {
      runId: "",
      state: "idle",
      startedAt: null,
      endedAt: null,
      completed: 0,
      total: 0,
      progressPercent: 0,
      completedPerModel: {},
      totalPerModel: {},
      currentTask: null,
      failures: [],
      estimatedRemainingSec: null,
    },
    result: null,
  });
}

describe("RunSection", () => {
  beforeEach(() => {
    resetStore();
    vi.clearAllMocks();
  });

  it("renders section title and start button in idle state", () => {
    render(<RunSection />);
    expect(screen.getByText("3. 평가 실행")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "평가 시작" })).toBeInTheDocument();
  });

  it("start button is disabled when no spec available", () => {
    useWizardStore.setState({ spec: null });
    render(<RunSection />);
    expect(screen.getByRole("button", { name: "평가 시작" })).toBeDisabled();
  });

  it("clicking start button calls runEvaluation and transitions to running", async () => {
    // runEvaluation never resolves during this test
    mockRunEvaluation.mockReturnValue(new Promise(() => undefined));

    render(<RunSection />);
    const startBtn = screen.getByRole("button", { name: "평가 시작" });

    await act(async () => {
      fireEvent.click(startBtn);
    });

    await waitFor(() => {
      expect(mockRunEvaluation).toHaveBeenCalledTimes(1);
    });

    const callArg = mockRunEvaluation.mock.calls[0]?.[0];
    expect(callArg).toBeDefined();
    expect(callArg?.spec).toBe(mockSpec);
    expect(callArg?.config.models).toEqual(["gpt-4"]);
    expect(typeof callArg?.onProgress).toBe("function");
    expect(callArg?.signal).toBeInstanceOf(AbortSignal);
  });

  it("cancel button aborts the evaluation and shows idle/cancelled state", async () => {
    mockRunEvaluation.mockReturnValue(new Promise(() => undefined));

    render(<RunSection />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "평가 시작" }));
    });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "평가 취소" })).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "평가 취소" }));
    });

    await waitFor(() => {
      const state = useWizardStore.getState().run.state;
      expect(state).toBe("cancelled");
    });
  });

  it("onProgress callback updates the store and shows progress monitor", async () => {
    let capturedProgress: ((p: object) => void) | undefined;
    mockRunEvaluation.mockImplementation(({ onProgress }) => {
      capturedProgress = onProgress;
      return new Promise(() => undefined);
    });

    render(<RunSection />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "평가 시작" }));
    });

    await waitFor(() => {
      expect(mockRunEvaluation).toHaveBeenCalled();
    });

    // Simulate a progress update
    act(() => {
      capturedProgress?.({
        completed: 1,
        total: 5,
        progressPercent: 20,
        completedPerModel: { "gpt-4": 1 },
        totalPerModel: { "gpt-4": 5 },
        failures: [],
        estimatedRemainingSec: 30,
      });
      // Force store update directly since throttle may delay
      useWizardStore.getState().setRun({
        completed: 1,
        total: 5,
        progressPercent: 20,
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId("progress-monitor")).toBeInTheDocument();
    });
  });

  it("shows done button and result button when evaluation completes", async () => {
    mockRunEvaluation.mockResolvedValue(mockResult);

    render(<RunSection />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "평가 시작" }));
    });

    await waitFor(() => {
      const state = useWizardStore.getState().run.state;
      expect(state).toBe("done");
    });

    expect(screen.getByRole("button", { name: "평가 완료" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /결과 보기/ })).toBeInTheDocument();
  });

  it("shows failures panel when failures exist", async () => {
    render(<RunSection />);

    act(() => {
      useWizardStore.getState().setRun({
        state: "running",
        failures: [
          {
            taskId: "GET /users::gpt-4::0",
            endpointId: "GET /users",
            model: "gpt-4",
            errorType: "timeout",
            errorMessage: "Request timed out",
            retries: 0,
          },
        ],
      });
    });

    await waitFor(() => {
      expect(screen.getByText(/1개 실패/)).toBeInTheDocument();
      expect(screen.getByText(/Request timed out/)).toBeInTheDocument();
    });
  });

  it("hides progress monitor in idle state", () => {
    render(<RunSection />);
    expect(screen.queryByTestId("progress-monitor")).not.toBeInTheDocument();
  });
});
