// @TASK P2 — IntakeSection unit tests
import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { vi, describe, it, beforeEach, expect } from "vitest";
import { IntakeSection } from "@/components/wizard/IntakeSection";
import { useWizardStore } from "@/store/wizardStore";
import type { SwaggerSpec, XQuestionSet } from "@/types";

vi.mock("@/lib/parser/parseSwagger", () => ({
  parseSwagger: vi.fn(),
}));

const mockSpec: SwaggerSpec = {
  rawText: "openapi: 3.1.0",
  format: "yaml",
  parsed: {},
  title: "Pet Store API",
  version: "1.0.0",
  openapiVersion: "3.1.0",
  endpointCount: 5,
  parameterCount: 12,
  endpoints: [],
  parsedAt: Date.now(),
  validationError: null,
};

const mockXqsFull: XQuestionSet = {
  total: 5,
  filled: 5,
  missing: 0,
  coveragePercent: 100,
  missingEndpoints: [],
  autofillCandidates: [],
  approvalState: "approved",
};

const mockXqsPartial: XQuestionSet = {
  total: 5,
  filled: 3,
  missing: 2,
  coveragePercent: 60,
  missingEndpoints: ["GET /pets", "POST /pets"],
  autofillCandidates: [
    { endpointId: "GET /pets", suggested: "List all pets", confidence: 0.9, status: "pending" },
    { endpointId: "POST /pets", suggested: "Create a pet", confidence: 0.85, status: "pending" },
  ],
  approvalState: "idle",
};

// Helper component that pre-injects store state before rendering
function IntakeSectionWithState({ spec, xqs }: { spec?: typeof mockSpec | null; xqs?: typeof mockXqsFull | null }) {
  React.useLayoutEffect(() => {
    if (spec !== undefined) useWizardStore.setState({ spec });
    if (xqs !== undefined) useWizardStore.setState({ xQuestionSet: xqs });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <IntakeSection />;
}

describe("IntakeSection", () => {
  beforeEach(() => {
    useWizardStore.setState({
      step: "intake",
      spec: null,
      xQuestionSet: null,
      staticDiagnostic: null,
    });
    vi.clearAllMocks();
  });

  it("renders section title and tab triggers", () => {
    render(<IntakeSection />);
    expect(screen.getByText("1. 스펙 인테이크")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /파일 드롭/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /텍스트 붙여넣기/ })).toBeInTheDocument();
  });

  it("shows SpecSummaryCard after store receives parsed spec", async () => {
    render(<IntakeSectionWithState spec={mockSpec} xqs={mockXqsFull} />);
    await waitFor(() => {
      expect(screen.getByTestId("spec-summary-card")).toBeInTheDocument();
    });
    expect(screen.getByText(/Pet Store API/)).toBeInTheDocument();
  });

  it("shows next button only after approvalState = approved", async () => {
    render(<IntakeSection />);
    expect(screen.queryByText(/다음: 설정/)).not.toBeInTheDocument();

    act(() => {
      useWizardStore.getState().setSpec(mockSpec);
      useWizardStore.getState().setXQuestionSet(mockXqsFull);
    });

    await waitFor(() => {
      expect(screen.getByText("다음: 설정 →")).toBeInTheDocument();
    });
  });

  it("shows coverage warning when coverage < 100 and not approved", async () => {
    render(<IntakeSectionWithState spec={mockSpec} xqs={mockXqsPartial} />);
    await waitFor(() => {
      expect(screen.getAllByText(/x-질문 누락/).length).toBeGreaterThan(0);
    });
  });

  it("opens XQuestionAutoFillModal when Auto-fill button is clicked", async () => {
    render(<IntakeSectionWithState spec={mockSpec} xqs={mockXqsPartial} />);
    await waitFor(() => {
      expect(screen.getAllByText(/자동 보충/).length).toBeGreaterThan(0);
    });
    // Click the first auto-fill button (in card footer or alert)
    fireEvent.click(screen.getAllByText(/자동 보충/)[0]!);
    await waitFor(() => {
      expect(screen.getByText("자동 생성된 x-질문 검수")).toBeInTheDocument();
    });
  });

  it("renders drop zone area", () => {
    render(<IntakeSection />);
    expect(screen.getByRole("button", { name: "파일 드롭존" })).toBeInTheDocument();
  });
});
