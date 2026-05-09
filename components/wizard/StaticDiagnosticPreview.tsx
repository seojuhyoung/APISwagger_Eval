"use client";

// @TASK P2 - StaticDiagnosticPreview
// @SPEC specs/screens/wizard-intake.yaml#static_diagnostic_preview

import React, { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useWizardStore } from "@/store/wizardStore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  severityFromScore,
  SEVERITY_COLOR,
  AXIS_LABELS,
  STAGE_LABELS,
  type StageId,
} from "@/types";

function SeverityBadge({ score }: { score: number | null }) {
  if (score === null) {
    return (
      <Badge
        variant="outline"
        className="text-xs text-muted-foreground"
        title="A1은 LLM-as-Judge라 동적 평가 시작 시 산출됩니다"
      >
        — 평가 후 산출
      </Badge>
    );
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

        {/* 4단계 흐름 진단 — AI가 OpenAPI를 읽는 1차→4차 패턴 */}
        {diag.stages && (
          <div className="mt-6 space-y-3 border-t pt-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold">4단계 흐름 진단</h4>
              <span className="text-xs text-muted-foreground">
                약점:{" "}
                <span className="font-medium text-foreground">
                  {STAGE_LABELS[diag.stages.weakestStage].full}
                </span>
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(["stage1", "stage2", "stage3", "stage4"] as StageId[]).map((s) => {
                const score = diag.stages![s];
                const meta = STAGE_LABELS[s];
                const sev = severityFromScore(score);
                const color = sev ? SEVERITY_COLOR[sev] : "#94a3b8";
                const isWeakest = diag.stages!.weakestStage === s;
                return (
                  <div
                    key={s}
                    className="rounded-md border p-2.5"
                    style={
                      isWeakest
                        ? { borderColor: color, borderLeftWidth: 4 }
                        : undefined
                    }
                    title={meta.focus}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">{meta.full}</span>
                      <span
                        className="text-xs font-semibold"
                        style={{ color }}
                      >
                        {Math.round(score)}
                      </span>
                    </div>
                    <div
                      className="mt-1.5 overflow-hidden rounded-full bg-secondary"
                      style={{ height: 4 }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${score}%`, backgroundColor: color }}
                      />
                    </div>
                    <p className="mt-1 truncate text-[10px] text-muted-foreground">
                      {meta.focus}
                    </p>
                  </div>
                );
              })}
            </div>
            {expanded && (
              <div className="mt-3 space-y-3 rounded-md bg-muted/30 p-3">
                <StageBreakdownDetail diag={diag} />
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function StageBreakdownDetail({
  diag,
}: {
  diag: NonNullable<ReturnType<typeof useWizardStore.getState>["staticDiagnostic"]>;
}) {
  if (!diag.stages) return null;
  const b = diag.stages.breakdown;
  return (
    <div className="space-y-2.5 text-xs">
      <details className="space-y-1.5">
        <summary className="cursor-pointer font-medium">1차 관련성</summary>
        <div className="ml-4 space-y-1">
          <BreakdownRow label="tags" value={b.stage1.tagsRatio} />
          <BreakdownRow label="summary" value={b.stage1.summaryRatio} />
          <BreakdownRow label="description" value={b.stage1.descriptionRatio} />
          <BreakdownRow label="operationId" value={b.stage1.operationIdRatio} />
        </div>
      </details>
      <details className="space-y-1.5">
        <summary className="cursor-pointer font-medium">2차 호출 가능성</summary>
        <div className="ml-4 space-y-1">
          <p>servers 정의: {b.stage2.serversDefined ? "✓" : "✗"}</p>
          <p>securitySchemes 정의: {b.stage2.securitySchemesDefined ? "✓" : "✗"}</p>
          <BreakdownRow label="security 적용" value={b.stage2.securityAppliedRatio} />
          <BreakdownRow label="method 명시" value={b.stage2.methodExplicitRatio} />
        </div>
      </details>
      <details className="space-y-1.5">
        <summary className="cursor-pointer font-medium">3차 값 채우기</summary>
        <div className="ml-4 space-y-1">
          <BreakdownRow label="params 설명" value={b.stage3.paramsDescribedRatio} />
          <BreakdownRow label="requestBody schema" value={b.stage3.requestBodySchemaRatio} />
          <BreakdownRow label="required 표시" value={b.stage3.requiredMarkedRatio} />
          <BreakdownRow label="제약조건 (enum/pattern/format)" value={b.stage3.constraintRatio} />
          <BreakdownRow label="example 제공" value={b.stage3.exampleRatio} />
        </div>
      </details>
      <details className="space-y-1.5">
        <summary className="cursor-pointer font-medium">4차 결과 해석</summary>
        <div className="ml-4 space-y-1">
          <BreakdownRow label="2xx 응답 정의" value={b.stage4.responses2xxDefinedRatio} />
          <BreakdownRow label="response schema" value={b.stage4.responseSchemaRatio} />
          <BreakdownRow label="response example" value={b.stage4.responseExampleRatio} />
          <BreakdownRow label="headers/links" value={b.stage4.headersOrLinksRatio} />
        </div>
      </details>
    </div>
  );
}
