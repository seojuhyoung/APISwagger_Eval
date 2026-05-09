"use client";

// @TASK P4 - RunSection 완전 구현
// @SPEC specs/screens/wizard-run.yaml
// @TEST __tests__/components/RunSection.test.tsx

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useWizardStore } from "@/store/wizardStore";
import { runEvaluation } from "@/lib/eval/orchestrator";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { EvaluationRun, ModelCallFailure } from "@/types";

// ── 상수 ──────────────────────────────────────────────────────────────
const THROTTLE_MS = 250; // RAF 기반 store 갱신 간격

// ── RunButton ─────────────────────────────────────────────────────────
interface RunButtonProps {
  state: EvaluationRun["state"];
  onStart: () => void;
  onCancel: () => void;
  disabled?: boolean;
}

function RunButton({ state, onStart, onCancel, disabled }: RunButtonProps) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const idle = state === "idle" || state === "cancelled" || state === "failed";
  const running = state === "running";
  const done = state === "done";

  if (done) {
    return (
      <Button size="lg" disabled className="min-w-[180px]" aria-label="평가 완료">
        ✓ 완료
      </Button>
    );
  }
  if (running) {
    return (
      <Button
        size="lg"
        variant="destructive"
        onClick={onCancel}
        className="min-w-[180px]"
        aria-label="평가 취소"
      >
        ⏹ 취소
      </Button>
    );
  }
  return (
    <Button
      size="lg"
      onClick={onStart}
      disabled={disabled}
      className="min-w-[180px]"
      aria-label="평가 시작"
    >
      ▶ 평가 시작
    </Button>
  );
}

// ── OverallProgress ───────────────────────────────────────────────────
interface OverallProgressProps {
  completed: number;
  total: number;
  progressPercent: number;
  estimatedRemainingSec: number | null;
}

function OverallProgress({
  completed,
  total,
  progressPercent,
  estimatedRemainingSec,
}: OverallProgressProps) {
  const minutes =
    estimatedRemainingSec !== null
      ? Math.ceil(estimatedRemainingSec / 60)
      : null;

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">전체 진행도</p>
      <Progress value={progressPercent} className="h-3" aria-label="전체 진행도" />
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>
          {completed} / {total} ({Math.round(progressPercent)}%)
        </span>
        {minutes !== null && (
          <span>예상 남은 시간: ~{minutes}분</span>
        )}
      </div>
    </div>
  );
}

// ── PerModelProgress ──────────────────────────────────────────────────
interface PerModelProgressProps {
  models: string[];
  completedPerModel: Record<string, number>;
  totalPerModel: Record<string, number>;
}

function PerModelProgress({
  models,
  completedPerModel,
  totalPerModel,
}: PerModelProgressProps) {
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">모델별 진행도</p>
      {models.map((model) => {
        const comp = completedPerModel[model] ?? 0;
        const tot = totalPerModel[model] ?? 0;
        const pct = tot === 0 ? 0 : Math.round((comp / tot) * 100);
        return (
          <div key={model} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="font-mono truncate max-w-[200px]" title={model}>
                {model}
              </span>
              <span className="text-muted-foreground">
                {comp}/{tot} {pct === 100 && "✓"}
              </span>
            </div>
            <Progress value={pct} className="h-2" aria-label={`${model} 진행도`} />
          </div>
        );
      })}
    </div>
  );
}

// ── CurrentTask ───────────────────────────────────────────────────────
interface CurrentTaskProps {
  task: EvaluationRun["currentTask"];
  repetitions: number;
}

function CurrentTask({ task, repetitions }: CurrentTaskProps) {
  const [elapsed, setElapsed] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!task) {
      setElapsed(0);
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }
    setElapsed(0);
    intervalRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [task?.taskId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!task) return null;

  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">진행 중인 작업</p>
      <div className="rounded-md bg-muted px-3 py-2 text-xs space-y-0.5">
        <p>
          <span className="text-muted-foreground">엔드포인트:</span>{" "}
          <span className="font-mono">{task.endpointId}</span>
        </p>
        <p>
          <span className="text-muted-foreground">모델:</span> {task.model} —
          반복 {task.repetitionIndex + 1}/{repetitions}
        </p>
        <p>
          <span className="text-muted-foreground">경과:</span> {elapsed}초
        </p>
      </div>
    </div>
  );
}

// ── FailuresPanel ─────────────────────────────────────────────────────
interface FailuresPanelProps {
  failures: ModelCallFailure[];
  onRetry: () => void;
  onSkip: () => void;
}

function FailuresPanel({ failures, onRetry, onSkip }: FailuresPanelProps) {
  if (failures.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-destructive">
        ⚠ {failures.length}개 실패
      </p>
      <ul className="space-y-1 max-h-40 overflow-y-auto text-xs">
        {failures.map((f) => (
          <li
            key={f.taskId}
            className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-1.5"
          >
            <span className="font-mono">{f.endpointId}</span>{" "}
            <span className="text-muted-foreground">({f.model})</span>:{" "}
            {f.errorMessage}
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={onRetry} aria-label="실패 재시도">
          재시도 (전체 다시 실행)
        </Button>
        <Button size="sm" variant="ghost" onClick={onSkip} aria-label="실패 건너뛰기">
          현재 결과로 진행
        </Button>
      </div>
    </div>
  );
}

// ── RunSection (main) ─────────────────────────────────────────────────
export function RunSection() {
  const spec = useWizardStore((s) => s.spec);
  const config = useWizardStore((s) => s.config);
  const staticDiagnostic = useWizardStore((s) => s.staticDiagnostic);
  const run = useWizardStore((s) => s.run);
  const step = useWizardStore((s) => s.step);
  const setRun = useWizardStore((s) => s.setRun);
  const resetRun = useWizardStore((s) => s.resetRun);
  const setResult = useWizardStore((s) => s.setResult);
  const setStaticDiagnostic = useWizardStore((s) => s.setStaticDiagnostic);
  const setStep = useWizardStore((s) => s.setStep);

  const abortRef = useRef<AbortController | null>(null);
  // RAF throttle timestamp
  const lastUpdateRef = useRef<number>(0);

  const handleProgress = useCallback(
    (patch: Partial<EvaluationRun>) => {
      // 마지막 갱신(완료/취소/실패) 또는 currentTask null clear은 throttle 무시 후 즉시 반영
      const isTerminal =
        patch.state === "done" ||
        patch.state === "cancelled" ||
        patch.state === "failed" ||
        patch.progressPercent === 100;
      if (!isTerminal) {
        const now = performance.now();
        if (now - lastUpdateRef.current < THROTTLE_MS) return;
        lastUpdateRef.current = now;
      }
      setRun(patch);
    },
    [setRun]
  );

  const handleStart = useCallback(async () => {
    if (!spec || !staticDiagnostic) return;

    resetRun();
    const ac = new AbortController();
    abortRef.current = ac;

    setRun({
      state: "running",
      startedAt: Date.now(),
      total:
        spec.endpoints.filter((e) => !!e.xQuestion).length *
        config.models.length *
        config.repetitions,
    });

    try {
      const result = await runEvaluation({
        spec,
        config,
        staticDiagnostic,
        signal: ac.signal,
        onProgress: handleProgress,
      });
      setResult(result);
      // orchestrator가 A1을 채워서 result.staticDiagnostic에 담아줌 — store에도 반영
      setStaticDiagnostic(result.staticDiagnostic);
      setRun({ state: "done", endedAt: Date.now() });
      setStep("result");
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        setRun({ state: "cancelled" });
      } else {
        setRun({ state: "failed" });
      }
    }
  }, [
    spec,
    config,
    staticDiagnostic,
    resetRun,
    setRun,
    setResult,
    setStaticDiagnostic,
    setStep,
    handleProgress,
  ]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    setRun({ state: "cancelled" });
  }, [setRun]);

  // step="run" 진입 시 idle 상태면 자동으로 평가 시작 — ConfigSection에서 [다음: 실행] 누르면 즉시 시작
  useEffect(() => {
    if (
      step === "run" &&
      run.state === "idle" &&
      spec &&
      staticDiagnostic &&
      config.gatewayEndpoint &&
      config.apiKey &&
      config.models.length > 0
    ) {
      handleStart();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, run.state]);

  const showMonitor = run.state !== "idle";
  const canStart = !!spec && !!staticDiagnostic && config.models.length > 0;

  return (
    <section aria-label="평가 실행" className="space-y-6" data-testid="run-section">
      <div>
        <h2 className="text-xl font-semibold">3. 평가 실행</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          LLM Function Calling 평가를 실행합니다
        </p>
      </div>

      {/* RunButton */}
      <div className="flex items-center gap-4">
        <RunButton
          state={run.state}
          onStart={() => void handleStart()}
          onCancel={handleCancel}
          disabled={!canStart}
        />
        {run.state === "done" && (
          <Button variant="outline" size="sm" onClick={() => setStep("result")}>
            결과 보기 →
          </Button>
        )}
        {(run.state === "cancelled" || run.state === "failed") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              resetRun();
            }}
          >
            초기화
          </Button>
        )}
      </div>

      {/* ProgressMonitor */}
      {showMonitor && (
        <Card data-testid="progress-monitor">
          <CardHeader>
            <CardTitle className="text-base">진행 현황</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <OverallProgress
              completed={run.completed}
              total={run.total}
              progressPercent={run.progressPercent}
              estimatedRemainingSec={run.estimatedRemainingSec}
            />

            {config.models.length > 0 && (
              <PerModelProgress
                models={config.models}
                completedPerModel={run.completedPerModel}
                totalPerModel={run.totalPerModel}
              />
            )}

            <CurrentTask
              task={run.currentTask}
              repetitions={config.repetitions}
            />

            <FailuresPanel
              failures={run.failures}
              onRetry={handleStart}
              onSkip={() => setStep("result")}
            />
          </CardContent>
        </Card>
      )}
    </section>
  );
}
