"use client";

// @TASK P5 - ResultSection 완전 구현
// @SPEC specs/screens/wizard-result.yaml
// @TEST __tests__/components/ResultSection.test.tsx

import React, { useRef, useState } from "react";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { useWizardStore } from "@/store/wizardStore";
import { exportNodeAsPNG } from "@/lib/export/exportPNG";
import { exportEvaluationAsJSON } from "@/lib/export/exportJSON";
import { exportEvaluationAsMarkdown } from "@/lib/export/exportMarkdown";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { EndpointDrilldownDrawer } from "@/components/wizard/EndpointDrilldownDrawer";
import { StaticDiagnosticPreview } from "@/components/wizard/StaticDiagnosticPreview";
import { CallLogPanel } from "@/components/wizard/CallLogPanel";
import { FinalRecommendation } from "@/components/wizard/FinalRecommendation";
import {
  AXIS_LABELS,
  SEVERITY_COLOR,
  severityFromScore,
} from "@/types";
import type {
  AxisId,
  EndpointScoreRow,
  EvaluationResult,
  ModelScoreSummary,
} from "@/types";

// ── 상수 & 헬퍼 ───────────────────────────────────────────────────────
const AXES: AxisId[] = ["A1", "A2", "A3", "A4", "A5", "A6"];

const MODEL_COLORS = [
  "#6366f1", // indigo
  "#f59e0b", // amber
  "#10b981", // emerald
  "#ef4444", // red
  "#8b5cf6", // violet
];

function fmt(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "-";
  return n.toFixed(1);
}

// ── ScoreSummaryHeader ────────────────────────────────────────────────
interface ScoreSummaryHeaderProps {
  result: EvaluationResult;
}

function ScoreSummaryHeader({ result }: ScoreSummaryHeaderProps) {
  const rankLabel: Record<ModelScoreSummary["rank"], string> = {
    best: "Best",
    baseline: "Baseline",
    mid: "Mid",
    weakest: "Weakest",
  };
  const rankColor: Record<ModelScoreSummary["rank"], string> = {
    best: "#a855f7",
    baseline: "#22c55e",
    mid: "#6366f1",
    weakest: "#ef4444",
  };

  return (
    <div
      className="grid gap-4"
      style={{
        gridTemplateColumns: `repeat(${Math.min(result.models.length, 3)}, minmax(0, 1fr))`,
      }}
      data-testid="score-summary-header"
    >
      {result.models.map((model, idx) => {
        const s = result.byModel[model];
        if (!s) return null;
        const sev = severityFromScore(s.overall);
        const color = sev ? SEVERITY_COLOR[sev] : "#6b7280";
        const modelColor = MODEL_COLORS[idx % MODEL_COLORS.length]!;

        return (
          <Card key={model} data-testid={`model-card-${model}`}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle
                  className="text-sm font-mono truncate"
                  title={model}
                >
                  {model}
                </CardTitle>
                <Badge
                  variant="outline"
                  style={{ color: rankColor[s.rank], borderColor: rankColor[s.rank] }}
                  className="text-xs"
                >
                  {rankLabel[s.rank]}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <p
                className="text-3xl font-bold"
                style={{ color }}
              >
                {fmt(s.overall)}
                <span className="text-base text-muted-foreground">/100</span>
              </p>
              <Progress
                value={s.overall}
                className="h-2"
                aria-label={`${model} 종합 점수`}
                style={{ "--progress-color": modelColor } as React.CSSProperties}
              />
              <div className="grid grid-cols-3 gap-x-2 text-xs text-muted-foreground pt-1">
                {AXES.map((a) => (
                  <span key={a}>
                    {a}: {fmt(s[a])}
                  </span>
                ))}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

// ── RadarChart6Axis ───────────────────────────────────────────────────
interface RadarChart6AxisProps {
  result: EvaluationResult;
}

// 6축 한국어 풀이 (영문 약어 옆에 괄호로 표시)
const AXIS_KR: Record<AxisId, string> = {
  A1: "설명 품질",
  A2: "스키마 명확성",
  A3: "엔드포인트 선택",
  A4: "필수 인자 충족",
  A5: "인자 합리성",
  A6: "거부·구분",
};

function RadarChart6Axis({ result }: RadarChart6AxisProps) {
  const data = AXES.map((axis) => {
    const entry: Record<string, string | number> = {
      axis: `${AXIS_LABELS[axis].abbr} (${AXIS_KR[axis]})`,
    };
    for (const model of result.models) {
      const s = result.byModel[model];
      entry[model] = s ? (s[axis] ?? 0) : 0;
    }
    return entry;
  });

  return (
    <div
      className="w-full h-64"
      data-testid="radar-chart"
      aria-label="6축 레이더 차트"
    >
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data}>
          <PolarGrid />
          <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11 }} />
          <PolarRadiusAxis
            angle={90}
            domain={[0, 100]}
            tick={{ fontSize: 10 }}
            tickCount={5}
          />
          {result.models.map((model, idx) => (
            <Radar
              key={model}
              name={model}
              dataKey={model}
              stroke={MODEL_COLORS[idx % MODEL_COLORS.length]}
              fill={MODEL_COLORS[idx % MODEL_COLORS.length]}
              fillOpacity={0.25}
            />
          ))}
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ── ModelCompareTable ─────────────────────────────────────────────────
interface ModelCompareTableProps {
  result: EvaluationResult;
}

type SortKey = AxisId | "overall" | "model";
type SortDir = "asc" | "desc";

function ModelCompareTable({ result }: ModelCompareTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("overall");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const rows = result.models
    .map((m) => result.byModel[m])
    .filter((s): s is ModelScoreSummary => !!s);

  const sorted = [...rows].sort((a, b) => {
    let va: number | string = 0;
    let vb: number | string = 0;
    if (sortKey === "model") {
      va = a.model;
      vb = b.model;
    } else if (sortKey === "overall") {
      va = a.overall;
      vb = b.overall;
    } else {
      va = a[sortKey] ?? 0;
      vb = b[sortKey] ?? 0;
    }
    if (va < vb) return sortDir === "asc" ? -1 : 1;
    if (va > vb) return sortDir === "asc" ? 1 : -1;
    return 0;
  });

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  const cols: { key: SortKey; label: string }[] = [
    { key: "model", label: "Model" },
    ...AXES.map((a) => ({ key: a as SortKey, label: a })),
    { key: "overall", label: "Avg" },
  ];

  return (
    <div className="overflow-x-auto" data-testid="model-compare-table">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="border-b">
            {cols.map(({ key, label }) => (
              <th
                key={key}
                className="text-left py-2 pr-3 cursor-pointer select-none hover:text-foreground text-muted-foreground"
                onClick={() => toggleSort(key)}
                aria-sort={
                  sortKey === key
                    ? sortDir === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                }
              >
                {label}
                {sortKey === key && (sortDir === "asc" ? " ↑" : " ↓")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((s) => (
            <tr key={s.model} className="border-b last:border-0">
              <td className="py-2 pr-3 font-mono truncate max-w-[120px]" title={s.model}>
                {s.model}
              </td>
              {AXES.map((a) => {
                const score = s[a];
                const sev = severityFromScore(score);
                return (
                  <td
                    key={a}
                    className="py-2 pr-3 text-right"
                    style={{
                      color: sev ? SEVERITY_COLOR[sev] : undefined,
                    }}
                  >
                    {fmt(score)}
                  </td>
                );
              })}
              <td
                className="py-2 pr-3 text-right font-bold"
                style={{
                  color: SEVERITY_COLOR[severityFromScore(s.overall) ?? "critical"],
                }}
              >
                {fmt(s.overall)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── EndpointHeatmap ───────────────────────────────────────────────────
interface EndpointHeatmapProps {
  result: EvaluationResult;
  onRowClick: (endpointId: string) => void;
}

function EndpointHeatmap({ result, onRowClick }: EndpointHeatmapProps) {
  const firstModel = result.models[0] ?? "";

  return (
    <div className="overflow-x-auto" data-testid="endpoint-heatmap">
      <table className="w-full text-xs border-collapse min-w-[600px]">
        <thead>
          <tr className="border-b">
            <th className="text-left py-2 pr-3 sticky left-0 bg-background min-w-[180px]">
              Endpoint
            </th>
            {AXES.map((a) => (
              <th key={a} className="text-center py-2 px-2">
                {a}
              </th>
            ))}
            <th className="text-center py-2 px-2">Avg</th>
          </tr>
        </thead>
        <tbody>
          {result.byEndpoint.map((row) => (
            <tr
              key={row.endpointId}
              className="border-b last:border-0 cursor-pointer hover:bg-muted/50 transition-colors"
              onClick={() => onRowClick(row.endpointId)}
              role="button"
              aria-label={`${row.endpointId} 드릴다운 열기`}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onRowClick(row.endpointId);
                }
              }}
            >
              <td
                className="py-2 pr-3 sticky left-0 bg-background font-mono"
                title={row.xQuestion}
              >
                <span className="truncate block max-w-[180px]">
                  {row.endpointId}
                </span>
              </td>
              {AXES.map((a) => {
                const score =
                  row.scoresByModel[firstModel]?.[a] ?? row.overallAvg;
                const sev = severityFromScore(score);
                const bgColor = sev
                  ? SEVERITY_COLOR[sev] + "33"
                  : "transparent";
                return (
                  <td
                    key={a}
                    className="text-center py-2 px-2 rounded"
                    style={{ backgroundColor: bgColor }}
                  >
                    <span
                      style={{ color: sev ? SEVERITY_COLOR[sev] : undefined }}
                    >
                      {fmt(score)}
                    </span>
                  </td>
                );
              })}
              <td
                className="text-center py-2 px-2"
                style={{
                  color:
                    SEVERITY_COLOR[
                      severityFromScore(row.overallAvg) ?? "critical"
                    ],
                  backgroundColor:
                    (SEVERITY_COLOR[
                      severityFromScore(row.overallAvg) ?? "critical"
                    ]) + "22",
                }}
              >
                <strong>{fmt(row.overallAvg)}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── ResultSection (main) ──────────────────────────────────────────────
export function ResultSection() {
  const result = useWizardStore((s) => s.result);
  const config = useWizardStore((s) => s.config);
  const setStep = useWizardStore((s) => s.setStep);
  const clearAll = useWizardStore((s) => s.clearAll);

  const [selectedEndpointId, setSelectedEndpointId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  if (!result) {
    return (
      <section aria-label="평가 결과" className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">4. 평가 결과</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            평가를 먼저 실행하세요
          </p>
        </div>
        <Card>
          <CardContent className="py-6 text-center text-sm text-muted-foreground">
            결과 데이터가 없습니다.
          </CardContent>
        </Card>
      </section>
    );
  }

  function handleExportPNG() {
    if (canvasRef.current) {
      void exportNodeAsPNG(canvasRef.current, `swagger-eval-${result!.runId}.png`);
    }
  }

  function handleExportJSON() {
    exportEvaluationAsJSON(result!);
  }

  function handleExportMarkdown() {
    exportEvaluationAsMarkdown(result!);
  }

  function handleNewEvaluation() {
    clearAll();
    setStep("intake");
  }

  const endpointRow: EndpointScoreRow | undefined = result.byEndpoint.find(
    (r) => r.endpointId === selectedEndpointId
  );

  return (
    <section
      aria-label="평가 결과"
      className="space-y-8 pb-20"
      data-testid="result-section"
    >
      <div id="result-canvas" ref={canvasRef} className="space-y-8">
        {/* 헤더 */}
        <div>
          <h2 className="text-xl font-semibold">4. 평가 결과</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            6축 다차원 평가 결과 — {new Date(result.completedAt).toLocaleString()}
          </p>
        </div>

        {/* 정적 진단 + 4단계 흐름 (평가 후 A1까지 채워진 상태로 표시) */}
        <StaticDiagnosticPreview />

        {/* 상단: 모델 카드 */}
        <ScoreSummaryHeader result={result} />

        {/* 레이더 차트 + 모델 비교 테이블 */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">6축 레이더 차트</CardTitle>
            </CardHeader>
            <CardContent>
              <RadarChart6Axis result={result} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">모델 비교 테이블</CardTitle>
            </CardHeader>
            <CardContent>
              <ModelCompareTable result={result} />
            </CardContent>
          </Card>
        </div>

        {/* 하단: 엔드포인트 히트맵 */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              엔드포인트 히트맵
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                (행 클릭 → 드릴다운)
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <EndpointHeatmap
              result={result}
              onRowClick={(id) => setSelectedEndpointId(id)}
            />
          </CardContent>
        </Card>

        {/* API 호출 로그 — 모든 LLM 호출 summary + 펼침 디테일 */}
        <CallLogPanel result={result} />

        {/* 최종 description — LLM이 작성한 spec 개선 가이드 */}
        <FinalRecommendation />
      </div>

      {/* 드릴다운 드로어 */}
      {endpointRow && (
        <EndpointDrilldownDrawer
          open={!!selectedEndpointId}
          onClose={() => setSelectedEndpointId(null)}
          endpointId={selectedEndpointId}
          result={result}
          repetitions={config.repetitions}
        />
      )}

      {/* Sticky footer — 익스포트 + 네비게이션 */}
      <div className="fixed bottom-0 left-0 right-0 z-40 border-t bg-background/95 backdrop-blur-sm px-4 py-3">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportPNG}
              aria-label="PNG로 내보내기"
            >
              PNG 내보내기
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportJSON}
              aria-label="JSON으로 내보내기"
            >
              JSON 내보내기
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportMarkdown}
              aria-label="Markdown으로 내보내기"
            >
              Markdown 내보내기
            </Button>
          </div>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setStep("intake")}
              aria-label="스웨거 수정"
            >
              스웨거 수정
            </Button>
            <Button
              size="sm"
              onClick={handleNewEvaluation}
              aria-label="새 평가 시작"
            >
              새 평가
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
