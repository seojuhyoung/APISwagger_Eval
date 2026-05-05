import { AXIS_LABELS, type EvaluationResult } from "@/types";

export function exportEvaluationAsMarkdown(
  result: EvaluationResult,
  filename = `swagger-eval-${result.runId}.md`
): void {
  const md = buildMarkdown(result);
  const blob = new Blob([md], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, filename);
  URL.revokeObjectURL(url);
}

export function buildMarkdown(result: EvaluationResult): string {
  const lines: string[] = [];
  lines.push(`# Swagger LLM 친화성 평가 리포트`);
  lines.push(``);
  lines.push(`- Run ID: \`${result.runId}\``);
  lines.push(`- Completed: ${new Date(result.completedAt).toISOString()}`);
  lines.push(`- Models: ${result.models.join(", ")}`);
  lines.push(``);
  lines.push(`## 모델별 종합 점수`);
  lines.push(``);
  lines.push(`| Model | Overall | A1 | A2 | A3 | A4 | A5 | A6 | Rank |`);
  lines.push(`|-------|---------|----|----|----|----|----|----|------|`);
  for (const model of result.models) {
    const s = result.byModel[model];
    if (!s) continue;
    lines.push(
      `| ${model} | ${fmt(s.overall)} | ${fmt(s.A1)} | ${fmt(s.A2)} | ${fmt(s.A3)} | ${fmt(s.A4)} | ${fmt(s.A5)} | ${fmt(s.A6)} | ${s.rank} |`
    );
  }
  lines.push(``);
  lines.push(`## 6축 의미`);
  lines.push(``);
  for (const axis of ["A1", "A2", "A3", "A4", "A5", "A6"] as const) {
    const meta = AXIS_LABELS[axis];
    lines.push(`- **${axis} ${meta.full}** (${meta.category}, ${meta.method})`);
  }
  lines.push(``);
  lines.push(`## 약점 endpoint Top 10`);
  lines.push(``);
  const sorted = [...result.byEndpoint].sort((a, b) => a.overallAvg - b.overallAvg);
  lines.push(`| Endpoint | Overall | Severity | Weakest Axis |`);
  lines.push(`|----------|---------|----------|--------------|`);
  for (const row of sorted.slice(0, 10)) {
    lines.push(
      `| \`${row.endpointId}\` | ${fmt(row.overallAvg)} | ${row.severity} | ${row.weakestAxis ?? "-"} |`
    );
  }
  lines.push(``);
  return lines.join("\n");
}

function fmt(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "-";
  return n.toFixed(1);
}

function triggerDownload(href: string, filename: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
