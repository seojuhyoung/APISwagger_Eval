// @TASK P2 — XQuestionAutoFillModal unit tests
import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { vi, describe, it, beforeEach, expect } from "vitest";
import { XQuestionAutoFillModal } from "@/components/wizard/XQuestionAutoFillModal";
import { useWizardStore } from "@/store/wizardStore";
import type { AutofillCandidate, SwaggerSpec, XQuestionSet } from "@/types";

const makeCandidate = (id: string, i: number): AutofillCandidate => ({
  endpointId: id,
  suggested: `Suggested question for ${id}`,
  edited: undefined,
  confidence: 0.8 + i * 0.05,
  status: "pending",
});

const mockSpec: SwaggerSpec = {
  rawText: "",
  format: "yaml",
  parsed: {},
  title: "Test API",
  version: "1.0.0",
  openapiVersion: "3.1.0",
  endpointCount: 3,
  parameterCount: 5,
  endpoints: [
    { id: "GET /a", path: "/a", method: "GET", tags: [], parameters: [], responseSchemas: {}, xQuestionSource: "generator" },
    { id: "POST /b", path: "/b", method: "POST", tags: [], parameters: [], responseSchemas: {}, xQuestionSource: "generator" },
    { id: "DELETE /c", path: "/c", method: "DELETE", tags: [], parameters: [], responseSchemas: {}, xQuestionSource: "generator" },
  ],
  parsedAt: Date.now(),
  validationError: null,
};

const mockXqs: XQuestionSet = {
  total: 3,
  filled: 0,
  missing: 3,
  coveragePercent: 0,
  missingEndpoints: ["GET /a", "POST /b", "DELETE /c"],
  autofillCandidates: [
    makeCandidate("GET /a", 0),
    makeCandidate("POST /b", 1),
    makeCandidate("DELETE /c", 2),
  ],
  approvalState: "awaiting_review",
};

describe("XQuestionAutoFillModal", () => {
  beforeEach(() => {
    useWizardStore.setState({
      spec: mockSpec,
      xQuestionSet: mockXqs,
    });
  });

  it("renders 3 candidate rows for 3 candidates", () => {
    render(
      <XQuestionAutoFillModal open={true} onOpenChange={vi.fn()} onApprove={vi.fn()} />
    );
    expect(screen.getByTestId("candidate-row-GET /a")).toBeInTheDocument();
    expect(screen.getByTestId("candidate-row-POST /b")).toBeInTheDocument();
    expect(screen.getByTestId("candidate-row-DELETE /c")).toBeInTheDocument();
  });

  it("shows suggested text for each candidate", () => {
    render(
      <XQuestionAutoFillModal open={true} onOpenChange={vi.fn()} onApprove={vi.fn()} />
    );
    expect(screen.getByText("Suggested question for GET /a")).toBeInTheDocument();
    expect(screen.getByText("Suggested question for POST /b")).toBeInTheDocument();
    expect(screen.getByText("Suggested question for DELETE /c")).toBeInTheDocument();
  });

  it("calls onApprove when Approve All is clicked", () => {
    const onApprove = vi.fn();
    render(
      <XQuestionAutoFillModal open={true} onOpenChange={vi.fn()} onApprove={onApprove} />
    );
    fireEvent.click(screen.getByText(/모두 승인/));
    expect(onApprove).toHaveBeenCalledOnce();
  });

  it("approve button is disabled when all candidates are removed", () => {
    render(
      <XQuestionAutoFillModal open={true} onOpenChange={vi.fn()} onApprove={vi.fn()} />
    );
    // Remove all
    const removeButtons = screen.getAllByText("제거");
    removeButtons.forEach((btn) => fireEvent.click(btn));
    expect(screen.getByText(/모두 승인/).closest("button")).toBeDisabled();
  });

  it("cancel button calls onOpenChange(false)", () => {
    const onOpenChange = vi.fn();
    render(
      <XQuestionAutoFillModal open={true} onOpenChange={onOpenChange} onApprove={vi.fn()} />
    );
    fireEvent.click(screen.getByText("취소"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("editing a candidate saves the edited text", () => {
    render(
      <XQuestionAutoFillModal open={true} onOpenChange={vi.fn()} onApprove={vi.fn()} />
    );
    const row = screen.getByTestId("candidate-row-GET /a");
    fireEvent.click(within(row).getByText("편집"));
    const textarea = within(row).getByLabelText("GET /a x-질문 편집");
    fireEvent.change(textarea, { target: { value: "Custom question for GET /a" } });
    fireEvent.click(within(row).getByText("저장"));
    expect(within(row).getByText("Custom question for GET /a")).toBeInTheDocument();
  });
});
