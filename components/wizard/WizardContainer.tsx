"use client";

// @TASK P2 - Wizard Container with Material AppBar + Side Navigation
// @SPEC specs/screens/wizard.yaml

import React, { useEffect, useRef, useState } from "react";
import {
  Menu,
  HelpCircle,
  FileUp,
  Settings as SettingsIcon,
  Play,
  BarChart3,
  CircleDot,
} from "lucide-react";
import { useWizardStore } from "@/store/wizardStore";
import { cn } from "@/lib/utils";
import { IntakeSection } from "./IntakeSection";
import { ConfigSection } from "./ConfigSection";
import { RunSection } from "./RunSection";
import { ResultSection } from "./ResultSection";
import type { WizardStep } from "@/types";

interface NavItem {
  step: WizardStep;
  label: string;
  hint: string;
  icon: typeof FileUp;
}

const NAV_ITEMS: NavItem[] = [
  { step: "intake", label: "1. 인테이크", hint: "Swagger 업로드 + x-question", icon: FileUp },
  { step: "config", label: "2. 설정", hint: "LLM provider · 모델 · 반복", icon: SettingsIcon },
  { step: "run", label: "3. 실행", hint: "동적 평가 + 진행 모니터", icon: Play },
  { step: "result", label: "4. 결과", hint: "6축 레이더 + 4단계 진단", icon: BarChart3 },
];

export function WizardContainer() {
  const step = useWizardStore((s) => s.step);
  const setStep = useWizardStore((s) => s.setStep);
  const spec = useWizardStore((s) => s.spec);
  const result = useWizardStore((s) => s.result);
  const run = useWizardStore((s) => s.run);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const sectionRefs = useRef<Record<WizardStep, HTMLDivElement | null>>({
    intake: null,
    config: null,
    run: null,
    result: null,
  });

  useEffect(() => {
    useWizardStore.getState().hydrateFromSession();
    void useWizardStore.getState().hydrateFromRuntimeJson();
  }, []);

  // step 변경 시 해당 섹션으로 스크롤
  useEffect(() => {
    const node = sectionRefs.current[step];
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [step]);

  function reachable(target: WizardStep): boolean {
    if (target === "intake") return true;
    if (target === "config") return !!spec;
    if (target === "run") return !!spec;
    if (target === "result") return !!result;
    return false;
  }

  function handleNavClick(target: WizardStep) {
    if (!reachable(target)) return;
    setStep(target);
  }

  return (
    <div className="min-h-screen bg-background">
      {/* ─────────── 검은 Material AppBar ─────────── */}
      <header className="fixed inset-x-0 top-0 z-50 h-16 border-b border-zinc-800 bg-zinc-900 text-zinc-100 shadow-elev-3">
        <div className="flex h-full items-center gap-3 px-4">
          <button
            onClick={() => setDrawerOpen((v) => !v)}
            aria-label="메뉴 토글"
            className="rounded-full p-2 transition-colors hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-elev-2">
              <CircleDot className="h-4 w-4" />
            </div>
            <div className="flex flex-col leading-tight">
              <span className="text-sm font-semibold tracking-tight">
                APISwagger LLM Eval
              </span>
              <span className="text-[11px] text-zinc-400">
                Swagger LLM 친화성 평가 · 6축 진단
              </span>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <span className="hidden text-xs text-zinc-400 sm:inline">
              {step === "intake" && "스펙 업로드 단계"}
              {step === "config" && "평가 파라미터 설정"}
              {step === "run" && (run.state === "running" ? "평가 실행 중..." : "실행 단계")}
              {step === "result" && "결과 분석"}
            </span>
            <button
              aria-label="도움말"
              className="rounded-full p-2 text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* ─────────── 좌측 Side Navigation ─────────── */}
      <aside
        className={cn(
          "fixed bottom-0 left-0 top-16 z-40 flex flex-col border-r border-border bg-card transition-all duration-200",
          drawerOpen ? "w-64" : "w-16"
        )}
        aria-label="단계 네비게이션"
      >
        <nav className="flex-1 space-y-1 p-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = step === item.step;
            const enabled = reachable(item.step);
            return (
              <button
                key={item.step}
                onClick={() => handleNavClick(item.step)}
                disabled={!enabled}
                aria-current={active ? "step" : undefined}
                title={drawerOpen ? undefined : item.label}
                className={cn(
                  "group flex w-full items-center gap-3 rounded-full px-3 py-2.5 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  drawerOpen ? "justify-start" : "justify-center",
                  active &&
                    "bg-accent text-accent-foreground shadow-elev-1",
                  !active && enabled && "text-foreground hover:bg-accent/60",
                  !enabled && "cursor-not-allowed text-muted-foreground/50"
                )}
              >
                <Icon
                  className={cn(
                    "h-5 w-5 shrink-0",
                    active && "text-primary"
                  )}
                />
                {drawerOpen && (
                  <div className="flex flex-1 flex-col leading-tight">
                    <span>{item.label}</span>
                    <span
                      className={cn(
                        "text-[11px] font-normal",
                        active ? "text-accent-foreground/80" : "text-muted-foreground"
                      )}
                    >
                      {item.hint}
                    </span>
                  </div>
                )}
                {drawerOpen && active && (
                  <span className="ml-auto h-2 w-2 rounded-full bg-primary" />
                )}
              </button>
            );
          })}
        </nav>

        {drawerOpen && (
          <div className="border-t border-border/60 p-3 text-[11px] leading-relaxed text-muted-foreground">
            <p className="font-medium">상태</p>
            <p className="mt-1">
              {spec
                ? `endpoints ${spec.endpointCount} · params ${spec.parameterCount}`
                : "스펙 미적재"}
            </p>
            {result && (
              <p className="mt-0.5">
                models {result.models.length} · 평가완료
              </p>
            )}
          </div>
        )}
      </aside>

      {/* ─────────── Main content ─────────── */}
      <main
        className={cn(
          "min-h-[calc(100vh-4rem)] pt-20 pb-12 pr-8 transition-[padding] duration-200",
          drawerOpen ? "pl-72" : "pl-24"
        )}
      >
        <div className="mx-auto max-w-6xl space-y-12">
          {/* Section 1 — always visible */}
          <div ref={(el) => { sectionRefs.current.intake = el; }}>
            <IntakeSection />
          </div>

          {/* Section 2 */}
          <div
            ref={(el) => { sectionRefs.current.config = el; }}
            className={cn(
              "transition-opacity duration-300",
              !spec ? "pointer-events-none opacity-40" : "opacity-100"
            )}
          >
            <ConfigSection />
          </div>

          {/* Section 3 */}
          <div
            ref={(el) => { sectionRefs.current.run = el; }}
            className={cn(
              "transition-opacity duration-300",
              !spec || (step !== "run" && step !== "result")
                ? "pointer-events-none opacity-40"
                : "opacity-100"
            )}
          >
            <RunSection />
          </div>

          {/* Section 4 */}
          <div
            ref={(el) => { sectionRefs.current.result = el; }}
            className={cn(
              "transition-opacity duration-300",
              !result ? "pointer-events-none opacity-40" : "opacity-100"
            )}
          >
            <ResultSection />
          </div>
        </div>
      </main>
    </div>
  );
}
