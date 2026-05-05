"use client";

// @TASK P2 - StaticDiagnosticPreview
// @SPEC specs/screens/wizard-intake.yaml#static_diagnostic_preview

import React, { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useWizardStore } from "@/store/wizardStore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { severityFromScore, SEVERITY_COLOR, AXIS_LABELS } from "@/types";

function SeverityBadge({ score }: { score: number | null }) {
  if (score === null) {
    return <Badge variant="outline" className="text-xs">계산 중...</Badge>;
  }
  const sev = severityFromScore(score);
  const color = sev ? SEVERITY_COLOR[sev] : "#94a3b8";
  const label = sev === "excellent" ? "우수" : sev === "ok" ? "양호" : sev === "warning" ? "주의" : "위험";
  return (
    <Badge
      className="text-xs"
      style={{ backgroundColor: `${color}20`, color, borderColor: `${color}40` }}
    >
      {score} / 100 — {label}
    </Badge>
  );
}

function BreakdownRow({ label, value }: { label: string; value: number }) {
  const pct = Math.round(value * 100);
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-36 shrink-0 text-muted-foreground">{label}</span>
      <div className="flex-1 overflow-hidden rounded-full bg-secondary" style={{ height: 6 }}>
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-8 text-right text-muted-foreground">{pct}%</span>
    </div>
  );
}

export function StaticDiagnosticPreview() {
  const diag = useWizardStore((s) => s.staticDiagnostic);
  const [expanded, setExpanded] = useState(false);

  if (!diag) return null;

  const a1Label = AXIS_LABELS.A1.full;
  const a2Label = AXIS_LABELS.A2.full;

  return (
    <Card data-testid="static-diagnostic-preview">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">정적 진단 (A1 · A2)</CardTitle>
          <button
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-4 w-4" />
                접기
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4" />
                상세 보기
              </>
            )}
          </button>
        </div>
      </CardHeader>

      <CardContent>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* A1 */}
          <div className="space-y-1.5 rounded-md border p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">A1 — {a1Label}</span>
            </div>
            <SeverityBadge score={diag.A1} />
            {expanded && diag.A1_breakdown && (
              <div className="mt-3 space-y-1.5 border-t pt-3">
                <BreakdownRow label="요약 제공 비율" value={diag.A1_breakdown.summaryProvidedRatio} />
                <BreakdownRow label="파라미터 설명 비율" value={diag.A1_breakdown.paramsDescribedRatio} />
                {diag.A1_breakdown.judgeComment && (
                  <p className="mt-2 rounded bg-muted/50 p-2 text-xs text-muted-foreground">
                    {diag.A1_breakdown.judgeComment}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* A2 */}
          <div className="space-y-1.5 rounded-md border p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">A2 — {a2Label}</span>
            </div>
            <SeverityBadge score={diag.A2} />
            {expanded && (
              <div className="mt-3 space-y-1.5 border-t pt-3">
                <BreakdownRow label="타입 명시 비율" value={diag.A2_breakdown.typeRatio} />
                <BreakdownRow label="필수 파라미터 비율" value={diag.A2_breakdown.requiredRatio} />
                <BreakdownRow label="제약조건 비율" value={diag.A2_breakdown.constraintRatio} />
                <BreakdownRow label="예제 비율" value={diag.A2_breakdown.exampleRatio} />
                <BreakdownRow label="$ref 사용 비율" value={diag.A2_breakdown.refRatio} />
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
