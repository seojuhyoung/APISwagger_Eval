"use client";

// @TASK P2 - XQuestionAutoFillModal
// @SPEC specs/screens/modal-x-question-autofill.yaml

import React, { useCallback, useState } from "react";
import { useWizardStore } from "@/store/wizardStore";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { AutofillCandidate } from "@/types";

interface XQuestionAutoFillModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApprove: () => void;
}

type CandidateStatus = AutofillCandidate["status"];

interface LocalCandidate {
  endpointId: string;
  suggested: string;
  edited: string | null;
  confidence: number;
  status: CandidateStatus;
}

function CandidateRow({
  candidate,
  onStatusChange,
  onEdit,
}: {
  candidate: LocalCandidate;
  onStatusChange: (id: string, status: CandidateStatus) => void;
  onEdit: (id: string, text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(candidate.edited ?? candidate.suggested);
  const confidencePct = Math.round(candidate.confidence * 100);

  const displayText = candidate.edited ?? candidate.suggested;
  const isRemoved = candidate.status === "removed";

  function startEdit() {
    setDraft(candidate.edited ?? candidate.suggested);
    setEditing(true);
  }

  function saveEdit() {
    onEdit(candidate.endpointId, draft);
    onStatusChange(candidate.endpointId, "edited");
    setEditing(false);
  }

  function cancelEdit() {
    setEditing(false);
  }

  return (
    <div
      className={cn(
        "rounded-md border p-3 space-y-2 transition-opacity",
        isRemoved && "opacity-40"
      )}
      data-testid={`candidate-row-${candidate.endpointId}`}
    >
      <div className="flex items-start justify-between gap-2">
        <code className="text-xs font-bold break-all">{candidate.endpointId}</code>
        <Badge
          variant="outline"
          className={cn(
            "shrink-0 text-xs",
            confidencePct >= 80
              ? "border-green-400 text-green-700"
              : confidencePct >= 60
              ? "border-yellow-400 text-yellow-700"
              : "border-red-400 text-red-700"
          )}
        >
          신뢰도 {confidencePct}%
        </Badge>
      </div>

      {editing ? (
        <textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={3}
          className="w-full rounded border border-input bg-background p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
          aria-label={`${candidate.endpointId} x-질문 편집`}
        />
      ) : (
        <p
          className={cn(
            "text-sm cursor-text rounded p-1.5 hover:bg-muted/40 transition-colors",
            candidate.status === "edited" && "italic"
          )}
          onClick={isRemoved ? undefined : startEdit}
          role={isRemoved ? undefined : "button"}
          tabIndex={isRemoved ? -1 : 0}
          onKeyDown={(e) => e.key === "Enter" && !isRemoved && startEdit()}
          aria-label="클릭하여 편집"
        >
          {displayText}
        </p>
      )}

      <div className="flex gap-2 flex-wrap">
        {editing ? (
          <>
            <Button size="sm" onClick={saveEdit}>저장</Button>
            <Button size="sm" variant="outline" onClick={cancelEdit}>취소</Button>
          </>
        ) : isRemoved ? (
          <Button size="sm" variant="outline" onClick={() => onStatusChange(candidate.endpointId, "pending")}>
            복원
          </Button>
        ) : (
          <>
            <Button size="sm" variant="outline" onClick={startEdit}>편집</Button>
            <Button size="sm" variant="outline" onClick={() => onStatusChange(candidate.endpointId, "kept")}>
              유지
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onStatusChange(candidate.endpointId, "removed")}
              className="text-destructive hover:text-destructive">
              제거
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export function XQuestionAutoFillModal({ open, onOpenChange, onApprove }: XQuestionAutoFillModalProps) {
  const xqs = useWizardStore((s) => s.xQuestionSet);
  const setXQuestionSet = useWizardStore((s) => s.setXQuestionSet);
  const spec = useWizardStore((s) => s.spec);
  const setSpec = useWizardStore((s) => s.setSpec);

  const [candidates, setCandidates] = useState<LocalCandidate[]>(() =>
    (xqs?.autofillCandidates ?? []).map((c) => ({
      endpointId: c.endpointId,
      suggested: c.suggested,
      edited: c.edited ?? null,
      confidence: c.confidence,
      status: c.status,
    }))
  );

  // Refresh when xqs changes
  React.useEffect(() => {
    if (xqs?.autofillCandidates) {
      setCandidates(
        xqs.autofillCandidates.map((c) => ({
          endpointId: c.endpointId,
          suggested: c.suggested,
          edited: c.edited ?? null,
          confidence: c.confidence,
          status: c.status,
        }))
      );
    }
  }, [xqs?.autofillCandidates]);

  const handleStatusChange = useCallback((id: string, status: CandidateStatus) => {
    setCandidates((prev) => prev.map((c) => (c.endpointId === id ? { ...c, status } : c)));
  }, []);

  const handleEdit = useCallback((id: string, text: string) => {
    setCandidates((prev) =>
      prev.map((c) => (c.endpointId === id ? { ...c, edited: text, status: "edited" } : c))
    );
  }, []);

  const handleApproveAll = useCallback(() => {
    // Apply all non-removed candidates to spec
    if (spec && xqs) {
      const updatedEndpoints = spec.endpoints.map((ep) => {
        const candidate = candidates.find((c) => c.endpointId === ep.id && c.status !== "removed");
        if (!candidate) return ep;
        return {
          ...ep,
          xQuestion: candidate.edited ?? candidate.suggested,
          xQuestionSource:
            candidate.status === "edited"
              ? ("user_edited" as const)
              : ("autofilled" as const),
        };
      });
      setSpec({ ...spec, endpoints: updatedEndpoints });
      const newFilled = updatedEndpoints.filter((ep) => ep.xQuestion).length;
      setXQuestionSet({
        ...xqs,
        filled: newFilled,
        missing: updatedEndpoints.length - newFilled,
        coveragePercent: (newFilled / updatedEndpoints.length) * 100,
        autofillCandidates: candidates.map((c) => ({ ...c, edited: c.edited ?? undefined })),
        approvalState: "approved",
      });
    }
    onApprove();
  }, [candidates, spec, xqs, setSpec, setXQuestionSet, onApprove]);

  const activeCount = candidates.filter((c) => c.status !== "removed").length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] max-w-2xl flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>자동 생성된 x-질문 검수</DialogTitle>
          <DialogDescription>
            AI가 누락된 엔드포인트의 자연어 의도를 생성했습니다. 검토 후 승인해 주세요.
          </DialogDescription>
        </DialogHeader>

        {/* Candidate list with scroll */}
        <div
          className="flex-1 overflow-y-auto space-y-2 pr-1"
          role="list"
          aria-label="자동 생성 x-질문 목록"
        >
          {candidates.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">
              생성된 후보가 없습니다
            </p>
          ) : (
            candidates.map((c) => (
              <CandidateRow
                key={c.endpointId}
                candidate={c}
                onStatusChange={handleStatusChange}
                onEdit={handleEdit}
              />
            ))
          )}
        </div>

        <DialogFooter className="gap-2 border-t pt-4 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            취소
          </Button>
          <Button onClick={handleApproveAll} disabled={activeCount === 0}>
            모두 승인 ({activeCount}개)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
