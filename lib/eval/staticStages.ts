/**
 * 4단계 정적 진단 — AI가 OpenAPI를 읽는 흐름 패턴 기반.
 *
 *   1차 관련성:    tags / summary / description / operationId / paths
 *   2차 호출 가능성: servers / security / securitySchemes / method
 *   3차 값 채우기:   parameters / requestBody / required / enum / format / example
 *   4차 결과 해석:   responses / content / schema / headers / links / examples
 *
 * 모두 deterministic — 같은 입력 = 같은 출력. LLM 호출 없음.
 */

import type {
  EndpointDescriptor,
  StaticDiagnosticResult,
  StageId,
  SwaggerSpec,
} from "@/types";

interface ParsedOpenAPILike {
  servers?: Array<{ url?: string }>;
  security?: Array<Record<string, string[]>>;
  components?: {
    securitySchemes?: Record<string, unknown>;
  };
  paths?: Record<string, PathItemLike>;
}

interface PathItemLike {
  parameters?: unknown[];
  get?: OperationLike;
  post?: OperationLike;
  put?: OperationLike;
  patch?: OperationLike;
  delete?: OperationLike;
  head?: OperationLike;
  options?: OperationLike;
}

interface OperationLike {
  tags?: string[];
  summary?: string;
  description?: string;
  operationId?: string;
  parameters?: unknown[];
  requestBody?: {
    content?: Record<string, { schema?: unknown }>;
    required?: boolean;
  };
  responses?: Record<string, ResponseLike>;
  security?: Array<Record<string, string[]>>;
}

interface ResponseLike {
  description?: string;
  content?: Record<
    string,
    {
      schema?: unknown;
      examples?: Record<string, unknown>;
      example?: unknown;
    }
  >;
  headers?: Record<string, unknown>;
  links?: Record<string, unknown>;
}

const HTTP_METHOD_KEYS = [
  "get",
  "post",
  "put",
  "patch",
  "delete",
  "head",
  "options",
] as const;

export function computeStages(
  spec: SwaggerSpec
): NonNullable<StaticDiagnosticResult["stages"]> {
  const parsed = (spec.parsed as ParsedOpenAPILike) ?? {};
  const endpoints = spec.endpoints;
  const total = endpoints.length || 1;

  const operations = collectOperations(parsed);

  // ───────── Stage 1 — 관련성 ─────────
  const tagsCount = endpoints.filter((e) => e.tags.length > 0).length;
  const summaryCount = endpoints.filter((e) => !!e.summary).length;
  const descCount = endpoints.filter((e) => !!e.description).length;
  const opIdCount = endpoints.filter((e) => !!e.operationId).length;

  const stage1Breakdown = {
    tagsRatio: tagsCount / total,
    summaryRatio: summaryCount / total,
    descriptionRatio: descCount / total,
    operationIdRatio: opIdCount / total,
  };
  const stage1 =
    avg([
      stage1Breakdown.tagsRatio,
      stage1Breakdown.summaryRatio,
      stage1Breakdown.descriptionRatio,
      stage1Breakdown.operationIdRatio,
    ]) * 100;

  // ───────── Stage 2 — 호출 가능성 ─────────
  const serversDefined = Array.isArray(parsed.servers) && parsed.servers.length > 0;
  const securitySchemesDefined =
    !!parsed.components?.securitySchemes &&
    Object.keys(parsed.components.securitySchemes).length > 0;
  const globalSecurity = Array.isArray(parsed.security) && parsed.security.length > 0;

  const securityAppliedCount = operations.filter((op) => {
    if (Array.isArray(op.security) && op.security.length > 0) return true;
    return globalSecurity;
  }).length;
  const opsTotal = operations.length || 1;

  // 본 프로젝트의 endpoint id가 "{METHOD} {path}" 형식이라
  // method는 항상 명시되어 있다고 본다. 단 endpoint 0개면 0으로 처리.
  const methodExplicitRatio = endpoints.length > 0 ? 1 : 0;

  const stage2Breakdown = {
    serversDefined,
    securitySchemesDefined,
    securityAppliedRatio: securityAppliedCount / opsTotal,
    methodExplicitRatio,
  };
  const stage2 =
    (serversDefined ? 100 : 0) * 0.3 +
    (securitySchemesDefined ? 100 : 0) * 0.2 +
    stage2Breakdown.securityAppliedRatio * 100 * 0.3 +
    stage2Breakdown.methodExplicitRatio * 100 * 0.2;

  // ───────── Stage 3 — 값 채우기 ─────────
  const allParams = endpoints.flatMap((e) => e.parameters);
  const paramsTotal = allParams.length || 1;
  const paramsDescribed = allParams.filter((p) => !!p.description).length;

  const epWithRequestBody = operations.filter((op) => !!op.requestBody).length;
  const epWithRequestBodySchema = operations.filter((op) => {
    if (!op.requestBody?.content) return false;
    return Object.values(op.requestBody.content).some(
      (c) => c?.schema !== undefined && c.schema !== null
    );
  }).length;
  const requestBodySchemaRatio =
    epWithRequestBody === 0 ? 1 : epWithRequestBodySchema / epWithRequestBody;

  const requiredMarked = endpoints.filter((e) =>
    e.parameters.some((p) => p.required === true || p.required === false)
  ).length;
  const requiredMarkedRatio = endpoints.length === 0 ? 0 : requiredMarked / total;

  const constraintCount = allParams.filter(
    (p) =>
      (p.enum && p.enum.length > 0) || !!p.pattern || !!p.format
  ).length;
  const constraintRatio = constraintCount / paramsTotal;

  const exampleCount = allParams.filter(
    (p) => p.example !== undefined && p.example !== null
  ).length;
  const exampleRatio = exampleCount / paramsTotal;

  const stage3Breakdown = {
    paramsDescribedRatio: paramsDescribed / paramsTotal,
    requestBodySchemaRatio,
    requiredMarkedRatio,
    constraintRatio,
    exampleRatio,
  };
  const stage3 =
    stage3Breakdown.paramsDescribedRatio * 100 * 0.25 +
    stage3Breakdown.requestBodySchemaRatio * 100 * 0.2 +
    stage3Breakdown.requiredMarkedRatio * 100 * 0.2 +
    stage3Breakdown.constraintRatio * 100 * 0.2 +
    stage3Breakdown.exampleRatio * 100 * 0.15;

  // ───────── Stage 4 — 결과 해석 ─────────
  const responseStats = operations.map((op) => analyzeResponses(op.responses));
  const r2xxDefined = responseStats.filter((s) => s.has2xx).length;
  const r2xxSchema = responseStats.filter((s) => s.has2xxSchema).length;
  const rExample = responseStats.filter((s) => s.hasExample).length;
  const rHeadersOrLinks = responseStats.filter((s) => s.hasHeadersOrLinks).length;

  const stage4Breakdown = {
    responses2xxDefinedRatio: r2xxDefined / opsTotal,
    responseSchemaRatio: r2xxSchema / opsTotal,
    responseExampleRatio: rExample / opsTotal,
    headersOrLinksRatio: rHeadersOrLinks / opsTotal,
  };
  const stage4 =
    stage4Breakdown.responses2xxDefinedRatio * 100 * 0.4 +
    stage4Breakdown.responseSchemaRatio * 100 * 0.35 +
    stage4Breakdown.responseExampleRatio * 100 * 0.15 +
    stage4Breakdown.headersOrLinksRatio * 100 * 0.1;

  const stages = { stage1, stage2, stage3, stage4 };
  const weakestStage = (Object.entries(stages) as Array<[StageId, number]>).reduce(
    (acc, [k, v]) => (v < acc[1] ? [k, v] : acc),
    ["stage1", Number.POSITIVE_INFINITY] as [StageId, number]
  )[0];

  return {
    stage1: round1(stage1),
    stage2: round1(stage2),
    stage3: round1(stage3),
    stage4: round1(stage4),
    breakdown: {
      stage1: roundBreakdown(stage1Breakdown),
      stage2: stage2Breakdown,
      stage3: roundBreakdown(stage3Breakdown),
      stage4: roundBreakdown(stage4Breakdown),
    },
    weakestStage,
  };
}

function collectOperations(parsed: ParsedOpenAPILike): OperationLike[] {
  const out: OperationLike[] = [];
  const paths = parsed.paths ?? {};
  for (const item of Object.values(paths)) {
    if (!item || typeof item !== "object") continue;
    for (const m of HTTP_METHOD_KEYS) {
      const op = (item as Record<string, OperationLike | undefined>)[m];
      if (op && typeof op === "object") out.push(op);
    }
  }
  return out;
}

function analyzeResponses(responses: Record<string, ResponseLike> | undefined) {
  const initial = {
    has2xx: false,
    has2xxSchema: false,
    hasExample: false,
    hasHeadersOrLinks: false,
  };
  if (!responses) return initial;
  for (const [code, resp] of Object.entries(responses)) {
    const isOk = code === "default" || /^2\d\d$/.test(code);
    if (!isOk) continue;
    initial.has2xx = true;
    if (resp.content) {
      for (const ct of Object.values(resp.content)) {
        if (ct?.schema) initial.has2xxSchema = true;
        if (ct?.example !== undefined || ct?.examples) initial.hasExample = true;
      }
    }
    if (
      (resp.headers && Object.keys(resp.headers).length > 0) ||
      (resp.links && Object.keys(resp.links).length > 0)
    ) {
      initial.hasHeadersOrLinks = true;
    }
  }
  return initial;
}

function avg(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function roundBreakdown<T extends Record<string, number>>(b: T): T {
  const out = {} as Record<string, number>;
  for (const [k, v] of Object.entries(b)) {
    out[k] = Math.round(v * 1000) / 1000;
  }
  return out as T;
}

/** Convenience — endpoint 단위 4단계 점수 (Drilldown 탭용) */
export function computeStagesForEndpoint(
  spec: SwaggerSpec,
  endpoint: EndpointDescriptor
): { stage1: number; stage2: number; stage3: number; stage4: number } {
  const subSpec: SwaggerSpec = { ...spec, endpoints: [endpoint], endpointCount: 1 };
  const r = computeStages(subSpec);
  return { stage1: r.stage1, stage2: r.stage2, stage3: r.stage3, stage4: r.stage4 };
}
