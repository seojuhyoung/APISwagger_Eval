"use client";

// API Call Log — 평가에서 일어난 모든 LLM 호출의 summary + 펼침 디테일
// (User intent / Function call / Arguments / Issues / Judge / Raw response)

import React, { useMemo, useState } from "react";
import {
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Search,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { EvaluationResult, ModelCall } from "@/types";
import { cn } from "@/lib/utils";

interface CallLogPanelProps {
  result: EvaluationResult;
}

const STATUS_META: Record<
  ModelCall["status"],
  { icon: typeof CheckCircle2; cls: string; label: string }
> = {
  success: {
    icon: CheckCircle2,
    cls: "text-emerald-600 dark:text-emerald-400",
    label: "성공",
  },
  refusal: {
    icon: AlertCircle,
    cls: "text-amber-600 dark:text-amber-400",
    label: "호출 거부",
  },
  schema_error: {
    icon: AlertCircle,
    cls: "text-orange-600 dark:text-orange-400",
    label: "schema 위반",
  },
  timeout: {
    icon: XCircle,
    cls: "text-rose-600 dark:text-rose-400",
    label: "타임아웃",
  },
  network_error: {
    icon: XCircle,
    cls: "text-rose-600 dark:text-rose-400",
    label: "네트워크 오류",
  },
};

export function CallLogPanel({ result }: CallLogPanelProps) {
  const calls = useMemo(() => Object.values(result.callIndex), [result]);
  const [filter, setFilter] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return calls;
    return calls.filter(
      (c) =>
        c.endpointId.toLowerCase().includes(q) ||
        c.model.toLowerCase().includes(q) ||
        c.status.toLowerCase().includes(q)
    );
  }, [calls, filter]);

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (calls.length === 0) return null;

  return (
    <Card data-testid="call-log-panel">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-sm">
            API 호출 로그{" "}
            <span className="font-normal text-muted-foreground">
              ({filtered.length}/{calls.length})
            </span>
          </CardTitle>
          <div className="relative w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="endpoint / model / status"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="max-h-[28rem] space-y-1 overflow-y-auto pr-2">
          {filtered.map((call) => {
            const isOpen = expanded.has(call.id);
            const meta = STATUS_META[call.status];
            const StatusIcon = meta.icon;
            const intent =
              (call.prompt as { intent?: string } | null)?.intent ?? "";
            return (
              <div
                key={call.id}
                className="overflow-hidden rounded-md border border-border/60"
              >
                <button
                  onClick={() => toggle(call.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-muted/40"
                >
                  <ChevronRight
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform",
                      isOpen && "rotate-90"
                    )}
                  />
                  <StatusIcon className={cn("h-3.5 w-3.5 shrink-0", meta.cls)} />
                  <span className="font-mono text-xs font-medium">
                    {call.endpointId}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    [{call.model}#{call.repetitionIndex}]
                  </span>
                  <span className="ml-auto flex shrink-0 items-center gap-3 text-[11px]">
                    <span className="text-muted-foreground">
                      {call.latencyMs}ms
                    </span>
                    {call.tokenUsage.total > 0 && (
                      <span className="text-muted-foreground">
                        {call.tokenUsage.total} tok
                      </span>
                    )}
                    {call.judgeVerdict && (
                      <span className="rounded bg-primary/10 px-1.5 py-0.5 font-medium text-primary">
                        A5: {call.judgeVerdict.score}
                      </span>
                    )}
                    <span className={cn("font-medium", meta.cls)}>
                      {meta.label}
                    </span>
                  </span>
                </button>

                {isOpen && (
                  <div className="space-y-2.5 border-t border-border/40 bg-muted/20 px-4 py-3 text-xs">
                    {/* User intent */}
                    {intent && (
                      <div>
                        <p className="mb-0.5 font-medium">User intent (x-question)</p>
                        <p className="ml-3 italic text-muted-foreground">
                          &ldquo;{intent}&rdquo;
                        </p>
                      </div>
                    )}

                    {/* Function call result */}
                    <div>
                      <p className="mb-0.5 font-medium">Function call</p>
                      {call.parsed?.chosenEndpointId ? (
                        <div className="ml-3 space-y-0.5">
                          <p className="font-mono">
                            {call.parsed.chosenEndpointId}{" "}
                            {call.parsed.matchedExpected ? (
                              <span className="text-emerald-600">✓ matched</span>
                            ) : (
                              <span className="text-rose-600">
                                ✗ expected: {call.endpointId}
                              </span>
                            )}
                          </p>
                        </div>
                      ) : (
                        <div className="ml-3 space-y-1">
                          <p className="text-muted-foreground italic">
                            (호출하지 않음 — refusal)
                          </p>
                          {call.parsed && call.parsed.missingRequired.length > 0 && (
                            <p className="rounded border-l-2 border-amber-500/60 bg-amber-50/60 dark:bg-amber-900/10 px-2 py-1.5 text-amber-800 dark:text-amber-200">
                              <span className="font-medium">추정 원인:</span> 필수 파라미터{" "}
                              <span className="font-mono">
                                {call.parsed.missingRequired.join(", ")}
                              </span>
                              을(를) 의도에서 추론하지 못해 호출 포기 가능성. parameter description에 hint를 추가하거나 default를 정의하면 개선됩니다.
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Arguments — 호출이 있을 때만 */}
                    {call.parsed?.chosenEndpointId &&
                      Object.keys(call.parsed.arguments).length > 0 && (
                        <div>
                          <p className="mb-0.5 font-medium">Arguments</p>
                          <pre className="ml-3 max-h-40 overflow-auto rounded bg-background/80 p-2 font-mono text-[10px]">
                            {JSON.stringify(call.parsed.arguments, null, 2)}
                          </pre>
                        </div>
                      )}

                    {/* Issues — 실제 호출이 있을 때만 의미가 있음 */}
                    {call.parsed?.chosenEndpointId &&
                      (call.parsed.missingRequired.length > 0 ||
                        call.parsed.typeViolations.length > 0) && (
                        <div>
                          <p className="mb-0.5 font-medium text-destructive">
                            Issues
                          </p>
                          <ul className="ml-3 space-y-0.5 text-destructive/90">
                            {call.parsed.missingRequired.map((p) => (
                              <li key={`miss-${p}`}>
                                missing required: <span className="font-mono">{p}</span>
                              </li>
                            ))}
                            {call.parsed.typeViolations.map((v, i) => (
                              <li key={`tv-${i}`}>
                                {v.violationKind}:{" "}
                                <span className="font-mono">{v.paramName}</span>{" "}
                                (expected {v.expectedType})
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                    {/* Judge verdict */}
                    {call.judgeVerdict && (
                      <div className="rounded border-l-2 border-primary/60 bg-primary/5 px-2 py-1.5">
                        <p className="text-[10px] font-medium uppercase tracking-wide text-primary">
                          Judge (A5 Argument Plausibility)
                        </p>
                        <p className="mt-0.5">
                          <span className="font-semibold">{call.judgeVerdict.score}/100</span>{" "}
                          — {call.judgeVerdict.reason}
                          {typeof call.judgeVerdict.confidence === "number" && (
                            <span className="ml-2 text-muted-foreground">
                              (conf {(call.judgeVerdict.confidence * 100).toFixed(0)}%)
                            </span>
                          )}
                        </p>
                      </div>
                    )}

                    {/* Raw response toggle */}
                    <details>
                      <summary className="cursor-pointer select-none text-[11px] text-muted-foreground hover:text-foreground">
                        Raw LLM response (JSON)
                      </summary>
                      <pre className="mt-1 max-h-60 overflow-auto rounded bg-background/80 p-2 font-mono text-[10px] whitespace-pre-wrap break-all">
                        {JSON.stringify(call.rawResponse, null, 2).slice(0, 4000)}
                      </pre>
                    </details>
                  </div>
                )}
              </div>
            );
          })}
          {filtered.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              검색 결과가 없습니다
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
