"use client";

// API Gateway / Swagger UI 스타일의 endpoint 미리보기.
// 작은 창 + 내부 스크롤 + endpoint 클릭 시 펼쳐서 parameters/responses/x-question 표시.

import React, { useState, useMemo } from "react";
import { ChevronRight, Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useWizardStore } from "@/store/wizardStore";
import { cn } from "@/lib/utils";

const METHOD_COLORS: Record<string, string> = {
  GET: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-300/50 dark:bg-emerald-900/30 dark:text-emerald-300",
  POST: "bg-sky-50 text-sky-700 ring-1 ring-sky-300/50 dark:bg-sky-900/30 dark:text-sky-300",
  PUT: "bg-amber-50 text-amber-700 ring-1 ring-amber-300/50 dark:bg-amber-900/30 dark:text-amber-300",
  PATCH: "bg-violet-50 text-violet-700 ring-1 ring-violet-300/50 dark:bg-violet-900/30 dark:text-violet-300",
  DELETE: "bg-rose-50 text-rose-700 ring-1 ring-rose-300/50 dark:bg-rose-900/30 dark:text-rose-300",
  HEAD: "bg-zinc-100 text-zinc-700 ring-1 ring-zinc-300/50 dark:bg-zinc-800 dark:text-zinc-300",
  OPTIONS: "bg-zinc-100 text-zinc-700 ring-1 ring-zinc-300/50 dark:bg-zinc-800 dark:text-zinc-300",
};

export function SpecPreview() {
  const spec = useWizardStore((s) => s.spec);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("");

  const filteredEndpoints = useMemo(() => {
    if (!spec) return [];
    const q = filter.trim().toLowerCase();
    if (!q) return spec.endpoints;
    return spec.endpoints.filter(
      (e) =>
        e.path.toLowerCase().includes(q) ||
        e.method.toLowerCase().includes(q) ||
        (e.summary?.toLowerCase().includes(q) ?? false) ||
        (e.operationId?.toLowerCase().includes(q) ?? false) ||
        e.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [spec, filter]);

  if (!spec) return null;

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // tag별 그룹화 (Swagger UI 스타일)
  const grouped = filteredEndpoints.reduce<Record<string, typeof filteredEndpoints>>(
    (acc, e) => {
      const tag = e.tags[0] ?? "default";
      if (!acc[tag]) acc[tag] = [];
      acc[tag].push(e);
      return acc;
    },
    {}
  );

  return (
    <Card data-testid="spec-preview">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-sm">
            API 엔드포인트{" "}
            <span className="font-normal text-muted-foreground">
              ({filteredEndpoints.length}/{spec.endpoints.length})
            </span>
          </CardTitle>
          <div className="relative w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="검색 (path, method, summary, tag)"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="max-h-96 space-y-3 overflow-y-auto pr-2">
          {Object.entries(grouped).map(([tag, eps]) => (
            <div key={tag} className="space-y-1.5">
              <div className="flex items-baseline gap-2 border-b border-border/60 pb-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {tag}
                </span>
                <span className="text-[10px] text-muted-foreground/70">
                  {eps.length} endpoint{eps.length > 1 ? "s" : ""}
                </span>
              </div>
              <ul className="space-y-1">
                {eps.map((ep) => {
                  const isOpen = expanded.has(ep.id);
                  return (
                    <li key={ep.id} className="overflow-hidden rounded-md border border-border/60">
                      <button
                        onClick={() => toggle(ep.id)}
                        className="flex w-full items-center gap-2 px-2.5 py-2 text-left transition-colors hover:bg-muted/40"
                        aria-expanded={isOpen}
                      >
                        <ChevronRight
                          className={cn(
                            "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform",
                            isOpen && "rotate-90"
                          )}
                        />
                        <span
                          className={cn(
                            "min-w-[60px] rounded px-1.5 py-0.5 text-center font-mono text-[10px] font-bold",
                            METHOD_COLORS[ep.method] ?? METHOD_COLORS.GET
                          )}
                        >
                          {ep.method}
                        </span>
                        <span className="font-mono text-xs font-medium">
                          {ep.path}
                        </span>
                        {ep.summary && (
                          <span className="ml-1 truncate text-xs text-muted-foreground">
                            {ep.summary}
                          </span>
                        )}
                        {ep.xQuestion && (
                          <span
                            className="ml-auto shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary"
                            title={ep.xQuestion}
                          >
                            x-q
                          </span>
                        )}
                      </button>
                      {isOpen && (
                        <div className="space-y-2 border-t border-border/40 bg-muted/20 px-3 py-2.5 text-xs">
                          {ep.description && (
                            <p className="text-muted-foreground">{ep.description}</p>
                          )}
                          {ep.operationId && (
                            <div>
                              <span className="font-medium">operationId: </span>
                              <span className="font-mono text-muted-foreground">
                                {ep.operationId}
                              </span>
                            </div>
                          )}
                          {ep.parameters.length > 0 && (
                            <div>
                              <p className="mb-1 font-medium">Parameters</p>
                              <table className="w-full text-[11px]">
                                <thead className="text-muted-foreground">
                                  <tr className="text-left">
                                    <th className="pr-2 font-normal">name</th>
                                    <th className="pr-2 font-normal">in</th>
                                    <th className="pr-2 font-normal">type</th>
                                    <th className="pr-2 font-normal">req</th>
                                    <th className="font-normal">enum/format</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {ep.parameters.map((p) => (
                                    <tr
                                      key={`${ep.id}-${p.name}`}
                                      className="border-t border-border/30"
                                    >
                                      <td className="py-0.5 pr-2 font-mono">
                                        {p.name}
                                      </td>
                                      <td className="py-0.5 pr-2">{p.in}</td>
                                      <td className="py-0.5 pr-2">
                                        {p.type ?? "—"}
                                      </td>
                                      <td className="py-0.5 pr-2">
                                        {p.required ? "✓" : ""}
                                      </td>
                                      <td className="py-0.5 text-muted-foreground">
                                        {p.enum
                                          ? `[${p.enum.join("|")}]`
                                          : p.format ?? ""}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                          {ep.requestBodySchema !== null &&
                          ep.requestBodySchema !== undefined ? (
                            <div className="text-muted-foreground">
                              <span className="font-medium text-foreground">
                                Request Body
                              </span>
                              : 정의됨
                            </div>
                          ) : null}
                          {Object.keys(ep.responseSchemas).length > 0 && (
                            <div>
                              <span className="font-medium">Responses: </span>
                              <span className="font-mono text-muted-foreground">
                                {Object.keys(ep.responseSchemas).join(", ")}
                              </span>
                            </div>
                          )}
                          {ep.xQuestion && (
                            <div className="rounded border-l-2 border-primary/60 bg-primary/5 px-2 py-1.5">
                              <p className="text-[10px] font-medium text-primary">
                                x-question
                              </p>
                              <p className="mt-0.5 italic">{ep.xQuestion}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {filteredEndpoints.length === 0 && filter && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              검색 결과가 없습니다
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
