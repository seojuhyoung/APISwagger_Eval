"use client";

// @TASK P2 - SpecSummaryCard
// @SPEC specs/screens/wizard-intake.yaml#spec_summary_card

import React from "react";
import { CheckCircle2, XCircle, Edit3, Wand2 } from "lucide-react";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useWizardStore } from "@/store/wizardStore";
import type { SwaggerSpec, XQuestionSet } from "@/types";
import { severityFromScore, SEVERITY_COLOR } from "@/types";

interface SpecSummaryCardProps {
  spec: SwaggerSpec;
  xqs: XQuestionSet | null;
  onAutoFillClick: () => void;
}

function coverageColor(pct: number): string {
  if (pct < 50) return "#ef4444";
  if (pct < 80) return "#eab308";
  return "#22c55e";
}

function ScoreBar({
  label,
  score,
  nullLabel = "—",
  className,
}: {
  label: string;
  score: number | null;
  nullLabel?: string;
  className?: string;
}) {
  if (score === null) {
    return (
      <div className={cn("flex items-center gap-3", className)}>
        <span className="w-40 text-sm text-muted-foreground">{label}</span>
        <span className="text-sm text-muted-foreground">{nullLabel}</span>
      </div>
    );
  }
  const sev = severityFromScore(score);
  const color = sev ? SEVERITY_COLOR[sev] : "#94a3b8";
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span className="w-40 shrink-0 text-sm text-muted-foreground">{label}</span>
      <div className="relative flex-1">
        <Progress
          value={score}
          className="h-2"
          style={{ "--progress-color": color } as React.CSSProperties}
        />
      </div>
      <span className="w-12 text-right text-sm font-semibold" style={{ color }}>
        {score}/100
      </span>
    </div>
  );
}

export function SpecSummaryCard({ spec, xqs, onAutoFillClick }: SpecSummaryCardProps) {
  const isValid = !spec.validationError;
  const coverage = xqs?.coveragePercent ?? 0;
  const filled = xqs?.filled ?? 0;
  const total = xqs?.total ?? 0;
  const diag = useWizardStore((s) => s.staticDiagnostic);

  return (
    <Card data-testid="spec-summary-card">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">
            {spec.title} <span className="text-muted-foreground">v{spec.version}</span>
          </CardTitle>
          {isValid ? (
            <Badge className="gap-1 bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300">
              <CheckCircle2 className="h-3 w-3" />
              유효한 OpenAPI {spec.openapiVersion}
            </Badge>
          ) : (
            <Badge variant="destructive" className="gap-1">
              <XCircle className="h-3 w-3" />
              검증 오류
            </Badge>
          )}
        </div>
        {spec.validationError && (
          <p className="mt-1 text-xs text-destructive">{spec.validationError}</p>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Stats row */}
        <div className="flex flex-wrap gap-4 text-sm">
          <div>
            <span className="text-muted-foreground">엔드포인트: </span>
            <span className="font-semibold">{spec.endpointCount}</span>
          </div>
          <div>
            <span className="text-muted-foreground">파라미터: </span>
            <span className="font-semibold">{spec.parameterCount}</span>
          </div>
        </div>

        {/* x-question coverage */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">x-question 커버리지</span>
            <span
              className="font-semibold"
              style={{ color: coverageColor(coverage) }}
            >
              {filled}/{total} ({Math.round(coverage)}%)
            </span>
          </div>
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="absolute h-full rounded-full transition-all"
              style={{
                width: `${coverage}%`,
                backgroundColor: coverageColor(coverage),
              }}
            />
          </div>
        </div>

        {/* Quality snapshot */}
        <div className="space-y-2 rounded-md border bg-muted/30 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">품질 스냅샷</p>
          <ScoreBar
            label="Description Quality (A1)"
            score={diag?.A1 ?? null}
            nullLabel="평가 후 산출"
          />
          <ScoreBar
            label="Schema Clarity (A2)"
            score={diag?.A2 ?? null}
          />
        </div>
      </CardContent>

      {/* Footer CTA when coverage < 100% */}
      {xqs && xqs.coveragePercent < 100 && xqs.approvalState !== "approved" && (
        <CardFooter className="flex gap-2 border-t pt-4">
          <p className="flex-1 text-sm text-muted-foreground">
            {xqs.missing}개 엔드포인트에 x-질문 누락
          </p>
          <Button size="sm" variant="outline">
            <Edit3 className="mr-1.5 h-3.5 w-3.5" />
            직접 편집
          </Button>
          <Button size="sm" onClick={onAutoFillClick}>
            <Wand2 className="mr-1.5 h-3.5 w-3.5" />
            자동 보충
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
