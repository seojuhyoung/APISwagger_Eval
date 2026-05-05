"use client";

// @TASK P2 - EstimatedCostBanner
// @SPEC specs/screens/wizard-config.yaml#cost_banner

import React, { useEffect, useState } from "react";
import { AlertTriangle, Clock, DollarSign, Layers } from "lucide-react";
import { useWizardStore } from "@/store/wizardStore";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CostEstimate } from "@/types";

// Adapter for backend signature: computeCostEstimate({ endpointCount, models, repetitions, concurrency })
async function computeCostEstimate(
  endpointCount: number,
  models: string[],
  repetitions: number,
  concurrency: number = 3
): Promise<CostEstimate> {
  const mod = await import("@/lib/eval/costEstimate");
  return mod.computeCostEstimate({
    endpointCount,
    models,
    repetitions,
    concurrency,
  });
}

interface EstimatedCostBannerProps {
  onReduceScope?: () => void;
}

export function EstimatedCostBanner({ onReduceScope }: EstimatedCostBannerProps) {
  const spec = useWizardStore((s) => s.spec);
  const config = useWizardStore((s) => s.config);
  const setCostEstimate = useWizardStore((s) => s.setCostEstimate);
  const costEstimate = useWizardStore((s) => s.costEstimate);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const endpointCount = spec?.endpointCount ?? 0;
    const models = config.models;
    const { repetitions, concurrency } = config;

    if (endpointCount === 0 || models.length === 0) {
      setCostEstimate(null);
      return;
    }

    setLoading(true);
    computeCostEstimate(endpointCount, models, repetitions, concurrency)
      .then((est) => {
        setCostEstimate(est);
      })
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec?.endpointCount, config.models, config.repetitions, config.concurrency, setCostEstimate]);

  if (loading) {
    return (
      <div className="rounded-md border bg-muted/40 p-4 text-sm text-muted-foreground animate-pulse">
        비용 추정 계산 중...
      </div>
    );
  }

  if (!costEstimate || costEstimate.totalCalls === 0) {
    return (
      <div className="rounded-md border bg-muted/30 p-4 text-sm text-muted-foreground">
        <Clock className="mr-2 inline h-4 w-4" />
        모델과 반복 횟수를 선택하면 예상 비용이 표시됩니다
      </div>
    );
  }

  const durationMin = Math.ceil(costEstimate.estimatedDurationSec / 60);

  if (costEstimate.hasWarning) {
    return (
      <Alert variant="warning" data-testid="cost-banner-warning">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle className="flex items-center gap-2">
          대규모 평가 경고
          <CostStats estimate={costEstimate} durationMin={durationMin} inline />
        </AlertTitle>
        <AlertDescription className="space-y-3">
          <p>총 {costEstimate.totalCalls}회 호출 — 약 {durationMin}분 소요 예상 (비용: ${costEstimate.estimatedCostUSD.toFixed(3)})</p>
          <div className="flex gap-2">
            {onReduceScope && (
              <Button size="sm" variant="outline" onClick={onReduceScope}>
                범위 축소
              </Button>
            )}
            <Button size="sm" variant="ghost">
              계속
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div
      className="flex flex-wrap items-center gap-4 rounded-md border bg-muted/30 px-4 py-3 text-sm"
      data-testid="cost-banner-normal"
    >
      <CostStats estimate={costEstimate} durationMin={durationMin} />
    </div>
  );
}

function CostStats({
  estimate,
  durationMin,
  inline = false,
}: {
  estimate: CostEstimate;
  durationMin: number;
  inline?: boolean;
}) {
  return (
    <div className={cn("flex flex-wrap gap-4", inline && "inline-flex")}>
      <span className="flex items-center gap-1 text-muted-foreground">
        <Layers className="h-3.5 w-3.5" />
        <span>{estimate.totalCalls}회 호출</span>
      </span>
      <span className="flex items-center gap-1 text-muted-foreground">
        <Clock className="h-3.5 w-3.5" />
        <span>~{durationMin}분</span>
      </span>
      <span className="flex items-center gap-1 text-muted-foreground">
        <DollarSign className="h-3.5 w-3.5" />
        <span>~${estimate.estimatedCostUSD.toFixed(3)}</span>
      </span>
    </div>
  );
}
