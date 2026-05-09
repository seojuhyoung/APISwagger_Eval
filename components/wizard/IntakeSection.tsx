"use client";

// @TASK P2 - Intake Section
// @SPEC specs/screens/wizard-intake.yaml

import React, { useCallback, useRef, useState } from "react";
import { Upload, FileText, AlertCircle, CheckCircle2 } from "lucide-react";
import { useWizardStore } from "@/store/wizardStore";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SpecSummaryCard } from "./SpecSummaryCard";
import { SpecPreview } from "./SpecPreview";
import { XQuestionAutoFillModal } from "./XQuestionAutoFillModal";
import { SampleViewerModal } from "./SampleViewerModal";
import type { StaticDiagnosticResult, SwaggerSpec, XQuestionSet } from "@/types";

// Wrapper around backend parser. backend signature: parseSwagger(rawText) -> { ok, spec, xq } | { ok: false, error }
async function parseSwagger(
  text: string,
  filename?: string // eslint-disable-line @typescript-eslint/no-unused-vars
): Promise<{ spec: SwaggerSpec; xqs: XQuestionSet }> {
  const mod = await import("@/lib/parser/parseSwagger");
  const r = await mod.parseSwagger(text);
  if (!r.ok) throw new Error(r.error);
  return { spec: r.spec, xqs: r.xq };
}

// 정적 진단 (A2 + 4단계) — LLM 호출 없는 즉시 점수
async function computeStaticDiagnostic(
  spec: SwaggerSpec
): Promise<StaticDiagnosticResult> {
  const [{ computeStaticA2 }, { computeStages }] = await Promise.all([
    import("@/lib/eval/staticA2"),
    import("@/lib/eval/staticStages"),
  ]);
  const a2 = computeStaticA2(spec.endpoints, spec);
  const stages = computeStages(spec);
  return {
    A1: null, // LLM-Judge는 동적 평가 단계에서 채워짐
    A2: a2.score,
    A2_breakdown: a2.breakdown,
    A1_breakdown: null,
    stages,
  };
}

const SAMPLE_PATH = "/samples/meeting-room-rich.json";

type DropState = "idle" | "hovering" | "parsing" | "success" | "error";

export function IntakeSection() {
  const setSpec = useWizardStore((s) => s.setSpec);
  const setXQuestionSet = useWizardStore((s) => s.setXQuestionSet);
  const setStaticDiagnostic = useWizardStore((s) => s.setStaticDiagnostic);
  const setStep = useWizardStore((s) => s.setStep);
  const spec = useWizardStore((s) => s.spec);
  const xqs = useWizardStore((s) => s.xQuestionSet);

  const [dropState, setDropState] = useState<DropState>("idle");
  const [dropError, setDropError] = useState<string | null>(null);
  const [loadedFilename, setLoadedFilename] = useState<string | null>(null);
  const [pasteContent, setPasteContent] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showSampleViewer, setShowSampleViewer] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(async (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      setDropError("파일 크기 제한 10MB 초과");
      setDropState("error");
      return;
    }
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (!["yaml", "yml", "json"].includes(ext ?? "")) {
      setDropError("YAML 또는 JSON 파일만 지원합니다");
      setDropState("error");
      return;
    }
    setDropState("parsing");
    setDropError(null);
    try {
      const text = await file.text();
      const { spec: parsedSpec, xqs: parsedXqs } = await parseSwagger(text, file.name);
      setSpec(parsedSpec);
      setXQuestionSet(parsedXqs);
      setStaticDiagnostic(await computeStaticDiagnostic(parsedSpec));
      setStep("config");
      setLoadedFilename(file.name);
      setDropState("success");
      if (parsedXqs.coveragePercent < 100) {
        setShowModal(true);
      }
    } catch (err) {
      setDropError(err instanceof Error ? err.message : "파싱 실패");
      setDropState("error");
    }
  }, [setSpec, setXQuestionSet]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDropState("idle");
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDropState("hovering");
  };
  const handleDragLeave = () => setDropState("idle");

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = "";
  };

  const handleApplySample = useCallback(
    async (text: string) => {
      setIsParsing(true);
      setParseError(null);
      setShowSampleViewer(false);
      try {
        setPasteContent(text);
        const { spec: parsedSpec, xqs: parsedXqs } = await parseSwagger(
          text,
          "meeting-room-rich.json"
        );
        setSpec(parsedSpec);
        setXQuestionSet(parsedXqs);
        setStaticDiagnostic(await computeStaticDiagnostic(parsedSpec));
        setStep("config");
        setLoadedFilename("meeting-room-rich.json (샘플)");
        setDropState("success");
        if (parsedXqs.coveragePercent < 100) setShowModal(true);
      } catch (err) {
        setParseError(err instanceof Error ? err.message : "샘플 적용 실패");
      } finally {
        setIsParsing(false);
      }
    },
    [setSpec, setXQuestionSet, setStaticDiagnostic]
  );

  const handleParse = async () => {
    if (!pasteContent.trim()) {
      setParseError("내용을 입력하세요");
      return;
    }
    setIsParsing(true);
    setParseError(null);
    try {
      const { spec: parsedSpec, xqs: parsedXqs } = await parseSwagger(pasteContent);
      setSpec(parsedSpec);
      setXQuestionSet(parsedXqs);
      setStaticDiagnostic(await computeStaticDiagnostic(parsedSpec));
      setStep("config");
      setDropState("success");
      if (parsedXqs.coveragePercent < 100) {
        setShowModal(true);
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "파싱 실패");
    } finally {
      setIsParsing(false);
    }
  };

  const handleModalApprove = useCallback(() => {
    setShowModal(false);
    setStep("config");
  }, [setStep]);

  const dropZoneLabel =
    dropState === "hovering"
      ? "파일을 여기 놓으세요"
      : dropState === "parsing"
      ? "파싱 중..."
      : dropState === "success"
      ? `로드됨: ${loadedFilename}`
      : dropState === "error"
      ? `오류: ${dropError}`
      : "YAML/JSON 파일을 드롭하거나 클릭하여 찾기";

  return (
    <section aria-label="스펙 인테이크" className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">1. 스펙 인테이크</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            OpenAPI 3.1 스웨거를 업로드하고 품질을 검토합니다
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowSampleViewer(true)}
          disabled={isParsing}
          aria-label="4단계 모범 샘플 미리보기"
        >
          {isParsing ? "적용 중..." : "샘플 보기"}
        </Button>
      </div>

      <SampleViewerModal
        open={showSampleViewer}
        onOpenChange={setShowSampleViewer}
        samplePath={SAMPLE_PATH}
        onApply={handleApplySample}
      />

      <Tabs defaultValue="drop" className="w-full">
        <TabsList>
          <TabsTrigger value="drop">
            <Upload className="mr-1.5 h-4 w-4" />
            파일 드롭
          </TabsTrigger>
          <TabsTrigger value="paste">
            <FileText className="mr-1.5 h-4 w-4" />
            텍스트 붙여넣기
          </TabsTrigger>
        </TabsList>

        {/* Drop file tab */}
        <TabsContent value="drop">
          <div
            role="button"
            tabIndex={0}
            aria-label="파일 드롭존"
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
            className={cn(
              "flex min-h-[180px] cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-8 text-center transition-colors",
              dropState === "idle" && "border-border bg-muted/30 hover:border-primary/40 hover:bg-muted/50",
              dropState === "hovering" && "border-primary bg-primary/5",
              dropState === "parsing" && "border-border bg-muted/30",
              dropState === "success" && "border-green-400 bg-green-50 dark:bg-green-950/20",
              dropState === "error" && "border-destructive bg-destructive/5"
            )}
          >
            {dropState === "success" ? (
              <CheckCircle2 className="h-10 w-10 text-green-500" />
            ) : dropState === "error" ? (
              <AlertCircle className="h-10 w-10 text-destructive" />
            ) : (
              <Upload
                className={cn(
                  "h-10 w-10",
                  dropState === "hovering" ? "text-primary" : "text-muted-foreground"
                )}
              />
            )}
            <div>
              <p
                className={cn(
                  "font-medium",
                  dropState === "success" && "text-green-700 dark:text-green-400",
                  dropState === "error" && "text-destructive"
                )}
              >
                {dropZoneLabel}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                지원 형식: .yaml, .yml, .json — 최대 10MB
              </p>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".yaml,.yml,.json"
            className="hidden"
            onChange={handleFileInput}
            aria-hidden="true"
          />
        </TabsContent>

        {/* Paste text tab */}
        <TabsContent value="paste" className="space-y-3">
          <textarea
            value={pasteContent}
            onChange={(e) => setPasteContent(e.target.value)}
            placeholder={"openapi: 3.1.0\ninfo:\n  title: My API\n  version: 1.0.0\npaths: {}"}
            className="font-mono h-[400px] w-full resize-y rounded-md border border-input bg-background p-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="OpenAPI 스펙 텍스트 입력"
            spellCheck={false}
          />
          {parseError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>파싱 오류</AlertTitle>
              <AlertDescription>{parseError}</AlertDescription>
            </Alert>
          )}
          <div className="flex gap-2">
            <Button onClick={handleParse} disabled={isParsing || !pasteContent.trim()}>
              {isParsing ? "파싱 중..." : "파싱"}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setPasteContent("");
                setParseError(null);
                setSpec(null);
                setXQuestionSet(null);
              }}
            >
              초기화
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      {/* SpecSummaryCard — appears after parse */}
      {spec && (
        <SpecSummaryCard
          spec={spec}
          xqs={xqs}
          onAutoFillClick={() => setShowModal(true)}
        />
      )}

      {/* Swagger UI 스타일 endpoint 미리보기 */}
      {spec && <SpecPreview />}

      {/* x-question coverage warning */}
      {xqs && xqs.coveragePercent < 100 && xqs.approvalState !== "approved" && (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>x-질문 누락</AlertTitle>
          <AlertDescription className="flex items-center justify-between">
            <span>{xqs.missing}개 엔드포인트에 x-질문이 없습니다</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setShowModal(true)}>
                자동 보충
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Next button */}
      {spec && xqs?.approvalState === "approved" && (
        <div className="flex justify-end">
          <Button onClick={() => setStep("config")}>다음: 설정 →</Button>
        </div>
      )}

      {/* XQuestion Modal */}
      <XQuestionAutoFillModal
        open={showModal}
        onOpenChange={setShowModal}
        onApprove={handleModalApprove}
      />
    </section>
  );
}
