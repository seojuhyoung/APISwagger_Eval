"use client";

// 평가 결과를 LLM에게 다시 던져 "spec 개선 가이드"를 받아 표시.
// CallLogPanel 아래에 위치.

import React, { useCallback, useEffect, useState } from "react";
import {
  Sparkles,
  Loader2,
  RefreshCw,
  AlertCircle,
  Lightbulb,
  CheckCircle2,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useWizardStore } from "@/store/wizardStore";
import {
  generateFinalDescription,
  type FinalDescriptionResult,
  type FinalRecommendation,
} from "@/lib/eval/finalDescription";
import { cn } from "@/lib/utils";

const PRIORITY_STYLE: Record<
  FinalRecommendation["priority"],
  { cls: string; label: string }
> = {
  high: {
    cls: "bg-rose-50 text-rose-700 ring-1 ring-rose-300/50 dark:bg-rose-900/30 dark:text-rose-300",
    label: "높음",
  },
  medium: {
    cls: "bg-amber-50 text-amber-700 ring-1 ring-amber-300/50 dark:bg-amber-900/30 dark:text-amber-300",
    label: "중간",
  },
  low: {
    cls: "bg-sky-50 text-sky-700 ring-1 ring-sky-300/50 dark:bg-sky-900/30 dark:text-sky-300",
    label: "낮음",
  },
};

const CATEGORY_LABEL: Record<FinalRecommendation["category"], string> = {
  description: "설명",
  schema: "스키마",
  constraint: "제약조건",
  example: "예제",
  tool_choice: "도구선택",
  general: "일반",
};

export function FinalRecommendation() {
  const spec = useWizardStore((s) => s.spec);
  const result = useWizardStore((s) => s.result);
  const config = useWizardStore((s) => s.config);
  const [data, setData] = useState<FinalDescriptionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const judgeModel = config.models[0] ?? "";

  const generate = useCallback(async () => {
    if (!spec || !result || !judgeModel) return;
    setLoading(true);
    setError(null);
    try {
      const r = await generateFinalDescription({
        spec,
        result,
        cfg: config,
        judgeModel,
      });
      setData(r);
    } catch (err) {
      setError((err as Error).message ?? "알 수 없는 오류");
    } finally {
      setLoading(false);
    }
  }, [spec, result, config, judgeModel]);

  // 결과가 새로 들어오면 자동 1회 생성
  useEffect(() => {
    if (result && !data && !loading) {
      void generate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.runId]);

  if (!result) return null;

  return (
    <Card data-testid="final-recommendation">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Sparkles className="h-4 w-4 text-primary" />
            최종 description — spec 개선 가이드
          </CardTitle>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void generate()}
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                생성 중...
              </>
            ) : (
              <>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                재생성
              </>
            )}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {loading && !data && (
          <div className="flex items-center gap-2 rounded-md border border-dashed border-border/60 bg-muted/30 px-3 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            평가 결과를 종합하여 개선 가이드를 작성하고 있습니다...
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">생성 실패</p>
              <p className="text-xs">{error}</p>
            </div>
          </div>
        )}

        {data && (
          <>
            {/* 요약 */}
            <div className="rounded-md border border-primary/30 bg-primary/5 p-3">
              <p className="text-sm font-medium text-foreground">{data.summary}</p>
              {data.weakest_axis && (
                <div className="mt-2 flex items-center gap-2 text-xs">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                  <span className="font-medium">가장 약한 축:</span>
                  <Badge variant="outline" className="font-mono">
                    {data.weakest_axis}
                  </Badge>
                  <span className="text-muted-foreground">
                    {data.weakest_axis_reason}
                  </span>
                </div>
              )}
            </div>

            {/* 권장 사항 */}
            {data.recommendations.length > 0 ? (
              <div className="space-y-2">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Lightbulb className="h-3.5 w-3.5" />
                  개선 권장 ({data.recommendations.length}건)
                </h4>
                <ul className="space-y-2">
                  {data.recommendations.map((r, i) => (
                    <li
                      key={i}
                      className="rounded-md border border-border/60 bg-card p-3 text-sm"
                    >
                      <div className="mb-1.5 flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "rounded px-2 py-0.5 text-[10px] font-bold uppercase",
                            PRIORITY_STYLE[r.priority].cls
                          )}
                        >
                          {PRIORITY_STYLE[r.priority].label}
                        </span>
                        <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-secondary-foreground">
                          {CATEGORY_LABEL[r.category] ?? r.category}
                        </span>
                        {r.axis && (
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-mono text-primary">
                            {r.axis}
                          </span>
                        )}
                        {r.endpoint && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono">
                            {r.endpoint}
                          </span>
                        )}
                        {typeof r.expected_score_delta === "number" && (
                          <span className="ml-auto text-[11px] font-semibold text-emerald-600">
                            +{r.expected_score_delta}점 예상
                          </span>
                        )}
                      </div>
                      <p className="mb-1 text-foreground">
                        <span className="font-medium">현재:</span> {r.issue}
                      </p>
                      <div className="text-muted-foreground">
                        <p className="mb-0.5 font-medium text-foreground">개선:</p>
                        <p className="ml-3 whitespace-pre-line">{r.suggested_fix}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-md border border-emerald-300/40 bg-emerald-50/40 px-3 py-2.5 text-sm dark:bg-emerald-900/20">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>현재 spec은 거의 최적 — 추가 권장 사항 없음.</span>
              </div>
            )}

            {/* 일반 충고 */}
            {data.general_advice && (
              <div className="rounded-md border border-border/60 bg-muted/30 p-3 text-sm">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  전반 충고
                </p>
                <p className="mt-1 text-foreground">{data.general_advice}</p>
              </div>
            )}

            <p className="pt-1 text-[10px] text-muted-foreground">
              생성: {new Date(data.generatedAt).toLocaleString()} · 모델:{" "}
              <span className="font-mono">{judgeModel}</span>
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
