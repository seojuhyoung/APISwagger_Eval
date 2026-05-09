"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Copy, Check, FileCode2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface SampleViewerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  samplePath: string;
  /** 내부 fetch가 끝난 yaml 텍스트를 적용할 때 호출됨 */
  onApply: (yamlText: string) => void;
}

export function SampleViewerModal({
  open,
  onOpenChange,
  samplePath,
  onApply,
}: SampleViewerModalProps) {
  const [text, setText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    setText(null);
    setCopied(false);
    fetch(samplePath, { cache: "no-store" })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setText)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [open, samplePath]);

  async function handleCopy() {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  }

  const lineCount = text ? text.split("\n").length : 0;
  const sizeKb = text ? Math.round((new Blob([text]).size / 1024) * 10) / 10 : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col gap-3">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCode2 className="h-5 w-5" />
            샘플 OpenAPI 3.1 미리보기
          </DialogTitle>
          <DialogDescription>
            사내 회의실 예약 API — 4단계 흐름(관련성 / 호출가능성 / 값채우기 / 결과해석)을
            모두 갖춘 모범 예제. 5개 endpoint, 한국어 x-question 의도 포함.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{loading ? "" : `${lineCount}줄 · ${sizeKb} KB · YAML`}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            disabled={!text}
            aria-label="YAML 클립보드에 복사"
          >
            {copied ? (
              <>
                <Check className="mr-1.5 h-3.5 w-3.5" /> 복사됨
              </>
            ) : (
              <>
                <Copy className="mr-1.5 h-3.5 w-3.5" /> 복사
              </>
            )}
          </Button>
        </div>

        <div className="flex-1 overflow-auto rounded-md border bg-muted/30 p-3">
          {loading && (
            <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              샘플 로드 중...
            </div>
          )}
          {error && (
            <p className="p-4 text-sm text-destructive">로드 실패: {error}</p>
          )}
          {text && (
            <pre className="whitespace-pre-wrap break-all font-mono text-xs leading-relaxed">
              {text}
            </pre>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            닫기
          </Button>
          <Button
            disabled={!text || loading}
            onClick={() => {
              if (text) onApply(text);
            }}
          >
            이 샘플 사용
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
