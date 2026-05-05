"use client";

// @TASK P4 - EndpointDrilldownDrawer
// @SPEC specs/screens/drawer-endpoint-drilldown.yaml
// @TEST __tests__/components/EndpointDrilldownDrawer.test.tsx

import React, { useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AXIS_LABELS,
  SEVERITY_COLOR,
  severityFromScore,
} from "@/types";
import type {
  AxisId,
  EndpointScoreRow,
  EvaluationResult,
  ModelCall,
} from "@/types";

// ── 축 개선 팁 ────────────────────────────────────────────────────────
function getImprovementTip(axis: AxisId, score: number): string {
  if (score >= 80) return "현재 점수가 우수합니다. 현 수준을 유지하세요.";
  switch (axis) {
    case "A1":
      return "엔드포인트 summary 및 description을 충실히 작성하세요. 각 파라미터에 명확한 설명을 추가하면 LLM이 의도를 더 잘 파악합니다.";
    case "A2":
      return "파라미터 type, required, enum, pattern, example 필드를 빠짐없이 채우세요. $ref 재사용으로 스키마 일관성을 높이세요.";
    case "A3":
      return "x-question이 엔드포인트의 고유 기능을 명확히 표현하는지 확인하세요. 유사한 엔드포인트와 구별되는 키워드를 포함시키세요.";
    case "A4":
      return "모든 required 파라미터가 x-question에서 유추 가능한지 확인하세요. 모호한 표현 대신 구체적인 예시 값을 포함시키세요.";
    case "A5":
      return "LLM이 전달한 인자 값의 합리성을 높이려면 enum, format, pattern 제약을 명확히 정의하세요. example 필드 추가도 효과적입니다.";
    case "A6":
      return "유사 엔드포인트 간 명확한 구분 기준을 summary/description에 기술하세요. x-question을 더욱 구체적으로 작성하면 모호성이 줄어듭니다.";
    default:
      return "스펙 문서를 전반적으로 보강하세요.";
  }
}

// ── ScoresTab ─────────────────────────────────────────────────────────
interface ScoresTabProps {
  row: EndpointScoreRow;
  selectedModel: string;
  calls: ModelCall[];
}

function ScoresTab({ row, selectedModel, calls }: ScoresTabProps) {
  const axes: AxisId[] = ["A1", "A2", "A3", "A4", "A5", "A6"];
  const scoresByAxis = row.scoresByModel[selectedModel] ?? {};

  const judgeCommentByAxis: Partial<Record<AxisId, string>> = useMemo(() => {
    const map: Partial<Record<AxisId, string>> = {};
    for (const call of calls) {
      if (call.model === selectedModel && call.judgeVerdict?.reason) {
        map["A5"] = call.judgeVerdict.reason;
      }
    }
    return map;
  }, [calls, selectedModel]);

  return (
    <div className="space-y-3" data-testid="scores-tab">
      {axes.map((axis) => {
        const score = scoresByAxis[axis] ?? null;
        const sev = severityFromScore(score);
        const color = sev ? SEVERITY_COLOR[sev] : "#6b7280";
        const label = AXIS_LABELS[axis];

        return (
          <div
            key={axis}
            className="rounded-lg border p-3 space-y-1"
            style={{ borderLeftColor: color, borderLeftWidth: 4 }}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">
                {axis} {label.full}
              </span>
              <div className="flex items-center gap-2">
                {score !== null ? (
                  <span
                    className="text-sm font-bold"
                    style={{ color }}
                  >
                    {Math.round(score)}/100
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">N/A</span>
                )}
                {sev && (
                  <Badge
                    variant="outline"
                    style={{ color, borderColor: color }}
                    className="text-xs"
                  >
                    {sev === "excellent"
                      ? "✓ 우수"
                      : sev === "ok"
                      ? "양호"
                      : sev === "warning"
                      ? "⚠ 주의"
                      : "❌ 위험"}
                  </Badge>
                )}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {label.category === "static" ? "정적 분석" : "동적 평가"} —{" "}
              {label.method === "deterministic" ? "결정론적" : "LLM 판정"}
            </p>
            {judgeCommentByAxis[axis] && (
              <p className="text-xs italic text-muted-foreground border-t pt-1">
                Judge: {judgeCommentByAxis[axis]}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── LLMResponseTab ────────────────────────────────────────────────────
interface LLMResponseTabProps {
  call: ModelCall | undefined;
}

function LLMResponseTab({ call }: LLMResponseTabProps) {
  if (!call) {
    return (
      <p className="text-sm text-muted-foreground py-4">
        선택된 모델의 호출 데이터가 없습니다.
      </p>
    );
  }

  const parsed = call.parsed;

  return (
    <div className="space-y-4" data-testid="llm-response-tab">
      {/* Raw response */}
      <div>
        <p className="text-xs font-medium text-muted-foreground mb-1">
          원본 응답 (rawResponse)
        </p>
        <pre className="rounded-md bg-muted p-3 text-xs overflow-x-auto max-h-40">
          {JSON.stringify(call.rawResponse, null, 2)}
        </pre>
      </div>

      {/* Parsed function call */}
      {parsed && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            파싱된 함수 호출
          </p>
          <div className="rounded-md border p-3 text-xs space-y-1">
            <p>
              <span className="text-muted-foreground">선택 엔드포인트:</span>{" "}
              <span className="font-mono">{parsed.chosenEndpointId ?? "없음"}</span>
            </p>
            <p>
              <span className="text-muted-foreground">매칭 성공:</span>{" "}
              {parsed.matchedExpected ? "✓" : "❌"}
            </p>
            {Object.keys(parsed.arguments).length > 0 && (
              <div>
                <p className="text-muted-foreground mb-1">전달 인자:</p>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-1 pr-2">이름</th>
                      <th className="text-left py-1">값</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(parsed.arguments).map(([k, v]) => (
                      <tr key={k} className="border-b last:border-0">
                        <td className="font-mono py-1 pr-2">{k}</td>
                        <td className="font-mono py-1">{JSON.stringify(v)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {parsed.missingRequired.length > 0 && (
              <p className="text-destructive">
                ⚠ 필수 누락: {parsed.missingRequired.join(", ")}
              </p>
            )}
            {parsed.typeViolations.length > 0 && (
              <ul className="text-destructive space-y-0.5">
                {parsed.typeViolations.map((v, i) => (
                  <li key={i}>
                    ⚠ {v.paramName}: 예상 {v.expectedType}, 실제{" "}
                    {JSON.stringify(v.actualValue)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Judge verdict */}
      {call.judgeVerdict && (
        <div className="rounded-md border border-muted p-3 text-xs space-y-1">
          <p className="font-medium">Judge 판정</p>
          <p>
            <span className="text-muted-foreground">점수:</span>{" "}
            {call.judgeVerdict.score}/100
          </p>
          <p>
            <span className="text-muted-foreground">이유:</span>{" "}
            {call.judgeVerdict.reason}
          </p>
          {call.judgeVerdict.confidence !== undefined && (
            <p>
              <span className="text-muted-foreground">신뢰도:</span>{" "}
              {Math.round(call.judgeVerdict.confidence * 100)}%
            </p>
          )}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        지연: {call.latencyMs}ms | 토큰: {call.tokenUsage.total}
      </p>
    </div>
  );
}

// ── AllRepsTab ────────────────────────────────────────────────────────
interface AllRepsTabProps {
  calls: ModelCall[];
  selectedModel: string;
  repetitions: number;
}

function mean(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function stdev(nums: number[]): number {
  if (nums.length < 2) return 0;
  const m = mean(nums);
  return Math.sqrt(nums.reduce((acc, n) => acc + (n - m) ** 2, 0) / nums.length);
}

function AllRepsTab({ calls, selectedModel, repetitions }: AllRepsTabProps) {
  if (repetitions <= 1) {
    return (
      <div data-testid="all-reps-tab">
        <p className="text-sm text-muted-foreground py-4">
          반복 횟수 1 — 반복 데이터가 없습니다.
        </p>
      </div>
    );
  }

  const modelCalls = calls
    .filter((c) => c.model === selectedModel)
    .sort((a, b) => a.repetitionIndex - b.repetitionIndex);

  const a5Scores = modelCalls
    .map((c) => c.judgeVerdict?.score)
    .filter((s): s is number => s !== undefined);

  return (
    <div className="space-y-4" data-testid="all-reps-tab">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="border-b">
            <th className="text-left py-2 pr-2">반복</th>
            <th className="text-left py-2 pr-2">상태</th>
            <th className="text-left py-2 pr-2">A5(Judge)</th>
            <th className="text-left py-2">지연(ms)</th>
          </tr>
        </thead>
        <tbody>
          {modelCalls.map((call) => (
            <tr key={call.repetitionIndex} className="border-b last:border-0">
              <td className="py-1.5 pr-2">{call.repetitionIndex + 1}</td>
              <td className="py-1.5 pr-2 font-mono">{call.status}</td>
              <td className="py-1.5 pr-2">
                {call.judgeVerdict !== null
                  ? call.judgeVerdict.score.toFixed(1)
                  : "-"}
              </td>
              <td className="py-1.5">{call.latencyMs}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {a5Scores.length > 0 && (
        <div className="text-xs text-muted-foreground space-y-0.5">
          <p>평균: {mean(a5Scores).toFixed(2)}</p>
          <p>표준편차: {stdev(a5Scores).toFixed(2)}</p>
          <p>
            최소/최대: {Math.min(...a5Scores).toFixed(1)}/{Math.max(...a5Scores).toFixed(1)}
          </p>
        </div>
      )}
    </div>
  );
}

// ── TipsTab ───────────────────────────────────────────────────────────
interface TipsTabProps {
  row: EndpointScoreRow;
  selectedModel: string;
}

function TipsTab({ row, selectedModel }: TipsTabProps) {
  const axes: AxisId[] = ["A1", "A2", "A3", "A4", "A5", "A6"];
  const scoresByAxis = row.scoresByModel[selectedModel] ?? {};

  const weak = axes
    .map((a) => ({ axis: a, score: scoresByAxis[a] ?? 100 }))
    .filter((x) => (x.score ?? 100) < 80)
    .sort((a, b) => (a.score ?? 0) - (b.score ?? 0));

  return (
    <div className="space-y-4" data-testid="tips-tab">
      {weak.length === 0 ? (
        <p className="text-sm text-muted-foreground py-2">
          모든 축이 80점 이상입니다. 현 수준을 유지하세요.
        </p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm font-medium">약점 축 개선 제안</p>
          {weak.map(({ axis, score }) => {
            const color = SEVERITY_COLOR[severityFromScore(score) ?? "critical"];
            return (
              <div
                key={axis}
                className="rounded-lg border p-3 space-y-1"
                style={{ borderLeftColor: color, borderLeftWidth: 3 }}
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold" style={{ color }}>
                    {axis}
                  </span>
                  <span className="text-xs">{AXIS_LABELS[axis].full}</span>
                  <span className="text-xs text-muted-foreground ml-auto">
                    {Math.round(score ?? 0)}/100
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {getImprovementTip(axis, score ?? 0)}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {row.weakestAxis && (
        <p className="text-xs text-muted-foreground border-t pt-3">
          최약 축: <strong>{row.weakestAxis}</strong> —{" "}
          {AXIS_LABELS[row.weakestAxis].full}
        </p>
      )}
    </div>
  );
}

// ── EndpointDrilldownDrawer (main) ────────────────────────────────────
export interface EndpointDrilldownDrawerProps {
  open: boolean;
  onClose: () => void;
  endpointId: string | null;
  result: EvaluationResult;
  repetitions: number;
  /** 테스트용 초기 탭 값 */
  initialTab?: string;
}

export function EndpointDrilldownDrawer({
  open,
  onClose,
  endpointId,
  result,
  repetitions,
  initialTab = "scores",
}: EndpointDrilldownDrawerProps) {
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [selectedModel, setSelectedModel] = useState<string>(
    result.models[0] ?? ""
  );

  const row: EndpointScoreRow | undefined = useMemo(
    () => result.byEndpoint.find((r) => r.endpointId === endpointId),
    [result.byEndpoint, endpointId]
  );

  const calls: ModelCall[] = useMemo(() => {
    if (!endpointId) return [];
    return Object.values(result.callIndex).filter(
      (c) => c.endpointId === endpointId
    );
  }, [result.callIndex, endpointId]);

  const currentCall: ModelCall | undefined = useMemo(
    () => calls.find((c) => c.model === selectedModel && c.repetitionIndex === 0),
    [calls, selectedModel]
  );

  if (!row) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="sm:max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        aria-label="엔드포인트 드릴다운"
        aria-describedby="drilldown-description"
        data-testid="drilldown-drawer"
      >
        <DialogHeader className="flex-shrink-0">
          <DialogTitle className="font-mono text-sm">{endpointId}</DialogTitle>
          <p
            id="drilldown-description"
            className="text-xs text-muted-foreground mt-1"
          >
            x-질문: &quot;{row.xQuestion}&quot;
          </p>
        </DialogHeader>

        {/* 모델 선택기 */}
        {result.models.length > 1 && (
          <div className="flex items-center gap-2 flex-shrink-0">
            <label
              htmlFor="drilldown-model-select"
              className="text-xs text-muted-foreground"
            >
              모델:
            </label>
            <select
              id="drilldown-model-select"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="h-7 text-xs border rounded px-2 bg-background"
              aria-label="비교 모델 선택"
            >
              {result.models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* 탭 */}
        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="flex-1 flex flex-col overflow-hidden"
        >
          <TabsList className="flex-shrink-0 w-full justify-start">
            <TabsTrigger value="scores" className="text-xs" data-testid="tab-scores">
              점수
            </TabsTrigger>
            <TabsTrigger value="llm_response" className="text-xs" data-testid="tab-llm-response">
              LLM 응답
            </TabsTrigger>
            <TabsTrigger value="all_reps" className="text-xs" data-testid="tab-all-reps">
              모든 반복
            </TabsTrigger>
            <TabsTrigger value="tips" className="text-xs" data-testid="tab-tips">
              개선 팁
            </TabsTrigger>
          </TabsList>

          <div className="flex-1 overflow-y-auto pt-3">
            <TabsContent value="scores" className="mt-0">
              <ScoresTab row={row} selectedModel={selectedModel} calls={calls} />
            </TabsContent>

            <TabsContent value="llm_response" className="mt-0">
              <LLMResponseTab call={currentCall} />
            </TabsContent>

            <TabsContent value="all_reps" className="mt-0">
              <AllRepsTab
                calls={calls}
                selectedModel={selectedModel}
                repetitions={repetitions}
              />
            </TabsContent>

            <TabsContent value="tips" className="mt-0">
              <TipsTab row={row} selectedModel={selectedModel} />
            </TabsContent>
          </div>
        </Tabs>

        {/* 푸터 메타 */}
        <div className="flex-shrink-0 border-t pt-2 text-xs text-muted-foreground flex justify-between">
          <span>전체 평균: {row.overallAvg.toFixed(1)}/100</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-xs"
            onClick={onClose}
          >
            닫기
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
