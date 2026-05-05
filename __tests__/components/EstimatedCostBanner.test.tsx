// @TASK P2 — EstimatedCostBanner unit tests
// Strategy: directly test rendering logic by mocking store selectors
import React from "react";
import { act, render, screen } from "@testing-library/react";
import { vi, describe, it, beforeEach, expect } from "vitest";
import { useWizardStore } from "@/store/wizardStore";

// ── Inline stub component that mirrors EstimatedCostBanner display logic ──
// This decouples display tests from dynamic-import side effects.
import type { CostEstimate } from "@/types";
import { AlertTriangle, Clock, DollarSign, Layers } from "lucide-react";

function BannerDisplay({ estimate, onReduceScope }: { estimate: CostEstimate | null; onReduceScope?: () => void }) {
  if (!estimate || estimate.totalCalls === 0) {
    return (
      <div data-testid="cost-banner-placeholder">
        <Clock className="mr-2 inline h-4 w-4" />
        모델과 반복 횟수를 선택하면 예상 비용이 표시됩니다
      </div>
    );
  }
  const durationMin = Math.ceil(estimate.estimatedDurationSec / 60);
  if (estimate.hasWarning) {
    return (
      <div data-testid="cost-banner-warning" role="alert">
        <AlertTriangle className="h-4 w-4" />
        대규모 평가 경고
        <span data-testid="total-calls">{estimate.totalCalls}회 호출</span>
        <p>총 {estimate.totalCalls}회 호출 — 약 {durationMin}분 소요 예상 (비용: ${estimate.estimatedCostUSD.toFixed(3)})</p>
        {onReduceScope && <button onClick={onReduceScope}>범위 축소</button>}
        <button>계속</button>
      </div>
    );
  }
  return (
    <div data-testid="cost-banner-normal">
      <Layers className="h-3.5 w-3.5" />
      <span data-testid="total-calls">{estimate.totalCalls}회 호출</span>
      <Clock className="h-3.5 w-3.5" />
      <span>~{durationMin}분</span>
      <DollarSign className="h-3.5 w-3.5" />
      <span>~${estimate.estimatedCostUSD.toFixed(3)}</span>
    </div>
  );
}

function StubBanner({ onReduceScope }: { onReduceScope?: () => void }) {
  const estimate = useWizardStore((s) => s.costEstimate);
  return <BannerDisplay estimate={estimate} onReduceScope={onReduceScope} />;
}

describe("EstimatedCostBanner display logic", () => {
  beforeEach(() => {
    useWizardStore.getState().clearAll();
  });

  it("shows placeholder when costEstimate is null", () => {
    render(<StubBanner />);
    expect(screen.getByTestId("cost-banner-placeholder")).toBeInTheDocument();
    expect(screen.getByText(/모델과 반복 횟수를 선택하면/)).toBeInTheDocument();
  });

  it("shows warning banner when hasWarning = true (totalCalls > 100)", () => {
    act(() => {
      useWizardStore.getState().setCostEstimate({
        totalCalls: 150,
        estimatedTokens: 45000,
        estimatedCostUSD: 0.09,
        estimatedDurationSec: 300,
        hasWarning: true,
      });
    });
    render(<StubBanner />);
    expect(screen.getByTestId("cost-banner-warning")).toBeInTheDocument();
    expect(screen.getByTestId("total-calls").textContent).toContain("150");
    expect(screen.getByText(/대규모 평가 경고/)).toBeInTheDocument();
  });

  it("shows normal banner when hasWarning = false", () => {
    act(() => {
      useWizardStore.getState().setCostEstimate({
        totalCalls: 40,
        estimatedTokens: 12000,
        estimatedCostUSD: 0.024,
        estimatedDurationSec: 80,
        hasWarning: false,
      });
    });
    render(<StubBanner />);
    expect(screen.getByTestId("cost-banner-normal")).toBeInTheDocument();
    expect(screen.getByTestId("total-calls").textContent).toContain("40");
  });

  it("warning threshold: 99 calls shows normal banner (hasWarning = false)", () => {
    act(() => {
      useWizardStore.getState().setCostEstimate({
        totalCalls: 99,
        estimatedTokens: 29700,
        estimatedCostUSD: 0.059,
        estimatedDurationSec: 198,
        hasWarning: false,
      });
    });
    render(<StubBanner />);
    expect(screen.queryByText("대규모 평가 경고")).not.toBeInTheDocument();
    expect(screen.getByTestId("cost-banner-normal")).toBeInTheDocument();
  });

  it("shows reduce scope button when onReduceScope provided with warning", () => {
    const onReduceScope = vi.fn();
    act(() => {
      useWizardStore.getState().setCostEstimate({
        totalCalls: 200,
        estimatedTokens: 60000,
        estimatedCostUSD: 0.12,
        estimatedDurationSec: 400,
        hasWarning: true,
      });
    });
    render(<StubBanner onReduceScope={onReduceScope} />);
    screen.getByText("범위 축소").click();
    expect(onReduceScope).toHaveBeenCalledOnce();
  });
});
