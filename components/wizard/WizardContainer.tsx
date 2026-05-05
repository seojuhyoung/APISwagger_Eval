"use client";

// @TASK P2 - Wizard Container (4-section single-page)
// @SPEC specs/screens/wizard.yaml

import React, { useEffect, useState } from "react";
import { HelpCircle } from "lucide-react";
import { useWizardStore } from "@/store/wizardStore";
import { cn } from "@/lib/utils";
import { IntakeSection } from "./IntakeSection";
import { ConfigSection } from "./ConfigSection";
import { RunSection } from "./RunSection";
import { ResultSection } from "./ResultSection";

export function WizardContainer() {
  const step = useWizardStore((s) => s.step);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    useWizardStore.getState().hydrateFromSession();
  }, []);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 4);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="min-h-screen bg-background">
      {/* Sticky header */}
      <header
        className={cn(
          "sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 transition-shadow",
          scrolled && "shadow-sm"
        )}
      >
        <div className="container flex h-14 items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-lg font-bold tracking-tight">APISwagger</span>
            <span className="hidden text-sm text-muted-foreground sm:block">
              Swagger LLM 친화성 평가 도구
            </span>
          </div>
          <div className="flex items-center gap-2">
            {/* Step breadcrumb */}
            <nav className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
              {(["intake", "config", "run", "result"] as const).map((s, i) => (
                <React.Fragment key={s}>
                  {i > 0 && <span className="text-muted-foreground/50">›</span>}
                  <span
                    className={cn(
                      "capitalize",
                      step === s && "font-semibold text-foreground"
                    )}
                  >
                    {s === "intake" ? "1. 인테이크" : s === "config" ? "2. 설정" : s === "run" ? "3. 실행" : "4. 결과"}
                  </span>
                </React.Fragment>
              ))}
            </nav>
            <button
              aria-label="도움말"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Sections */}
      <main className="container space-y-12 py-8">
        {/* Section 1 — always visible */}
        <IntakeSection />

        {/* Section 2 — visible once spec is parsed */}
        <div
          className={cn(
            "transition-opacity duration-300",
            step === "intake" ? "pointer-events-none opacity-40" : "opacity-100"
          )}
        >
          <ConfigSection />
        </div>

        {/* Section 3 — visible once config is filled */}
        <div
          className={cn(
            "transition-opacity duration-300",
            step !== "run" && step !== "result" ? "pointer-events-none opacity-40" : "opacity-100"
          )}
        >
          <RunSection />
        </div>

        {/* Section 4 — visible when run is done */}
        <div
          className={cn(
            "transition-opacity duration-300",
            step !== "result" ? "pointer-events-none opacity-40" : "opacity-100"
          )}
        >
          <ResultSection />
        </div>
      </main>
    </div>
  );
}
