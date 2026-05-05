import { z } from "zod";

// ============================================================
// Shared enums (specs/shared/types.yaml 기준)
// ============================================================

export const AxisIdSchema = z.enum(["A1", "A2", "A3", "A4", "A5", "A6"]);
export type AxisId = z.infer<typeof AxisIdSchema>;

export const AXIS_LABELS: Record<AxisId, { full: string; abbr: string; category: "static" | "dynamic"; method: "deterministic" | "llm_judge" }> = {
  A1: { full: "Description Quality", abbr: "Description", category: "static", method: "llm_judge" },
  A2: { full: "Schema Clarity", abbr: "Schema", category: "static", method: "deterministic" },
  A3: { full: "Endpoint Selection", abbr: "Selection", category: "dynamic", method: "deterministic" },
  A4: { full: "Required Args Coverage", abbr: "Args", category: "dynamic", method: "deterministic" },
  A5: { full: "Argument Plausibility", abbr: "Plausibility", category: "dynamic", method: "llm_judge" },
  A6: { full: "Refusal/Disambiguation", abbr: "Refusal", category: "dynamic", method: "deterministic" },
};

export const ScoreSeveritySchema = z.enum(["critical", "warning", "ok", "excellent"]);
export type ScoreSeverity = z.infer<typeof ScoreSeveritySchema>;

export function severityFromScore(score: number | null | undefined): ScoreSeverity | null {
  if (score === null || score === undefined || Number.isNaN(score)) return null;
  if (score < 40) return "critical";
  if (score < 60) return "warning";
  if (score < 80) return "ok";
  return "excellent";
}

export const SEVERITY_COLOR: Record<ScoreSeverity, string> = {
  critical: "#ef4444",
  warning: "#eab308",
  ok: "#22c55e",
  excellent: "#a855f7",
};

export const WizardStepSchema = z.enum(["intake", "config", "run", "result"]);
export type WizardStep = z.infer<typeof WizardStepSchema>;

export const RunStateSchema = z.enum(["idle", "running", "paused", "done", "cancelled", "failed"]);
export type RunState = z.infer<typeof RunStateSchema>;

export const ApprovalStateSchema = z.enum([
  "idle",
  "generating",
  "awaiting_review",
  "approved",
  "rejected",
]);
export type ApprovalState = z.infer<typeof ApprovalStateSchema>;

export const ModelCallStatusSchema = z.enum([
  "success",
  "refusal",
  "schema_error",
  "timeout",
  "network_error",
]);
export type ModelCallStatus = z.infer<typeof ModelCallStatusSchema>;

export const XQuestionSourceSchema = z.enum(["generator", "autofilled", "user_edited"]);
export type XQuestionSource = z.infer<typeof XQuestionSourceSchema>;

export const ExportFormatSchema = z.enum(["png", "json", "markdown"]);
export type ExportFormat = z.infer<typeof ExportFormatSchema>;

// ============================================================
// Swagger spec
// ============================================================

export const ParameterDescriptorSchema = z.object({
  name: z.string(),
  in: z.enum(["query", "path", "header", "cookie", "body"]),
  required: z.boolean(),
  type: z.string().nullable().optional(),
  format: z.string().nullable().optional(),
  enum: z.array(z.unknown()).nullable().optional(),
  pattern: z.string().nullable().optional(),
  example: z.unknown().nullable().optional(),
  description: z.string().nullable().optional(),
  schemaRef: z.string().nullable().optional(),
});
export type ParameterDescriptor = z.infer<typeof ParameterDescriptorSchema>;

export const EndpointDescriptorSchema = z.object({
  id: z.string(),
  path: z.string(),
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]),
  operationId: z.string().nullable().optional(),
  summary: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  tags: z.array(z.string()).default([]),
  parameters: z.array(ParameterDescriptorSchema).default([]),
  requestBodySchema: z.unknown().nullable().optional(),
  responseSchemas: z.record(z.string(), z.unknown()).default({}),
  xQuestion: z.string().nullable().optional(),
  xQuestionSource: XQuestionSourceSchema.default("generator"),
});
export type EndpointDescriptor = z.infer<typeof EndpointDescriptorSchema>;

export const SwaggerSpecSchema = z.object({
  rawText: z.string(),
  format: z.enum(["yaml", "json"]),
  parsed: z.unknown(),
  title: z.string(),
  version: z.string(),
  openapiVersion: z.string(),
  endpointCount: z.number().int().nonnegative(),
  parameterCount: z.number().int().nonnegative(),
  endpoints: z.array(EndpointDescriptorSchema),
  parsedAt: z.number(),
  validationError: z.string().nullable(),
});
export type SwaggerSpec = z.infer<typeof SwaggerSpecSchema>;

// ============================================================
// x-question set
// ============================================================

export const AutofillCandidateSchema = z.object({
  endpointId: z.string(),
  suggested: z.string(),
  edited: z.string().nullable().optional(),
  confidence: z.number().min(0).max(1).default(0.7),
  status: z.enum(["pending", "kept", "edited", "removed"]).default("pending"),
});
export type AutofillCandidate = z.infer<typeof AutofillCandidateSchema>;

export const XQuestionSetSchema = z.object({
  total: z.number().int().nonnegative(),
  filled: z.number().int().nonnegative(),
  missing: z.number().int().nonnegative(),
  coveragePercent: z.number().min(0).max(100),
  missingEndpoints: z.array(z.string()),
  autofillCandidates: z.array(AutofillCandidateSchema).default([]),
  approvalState: ApprovalStateSchema.default("idle"),
});
export type XQuestionSet = z.infer<typeof XQuestionSetSchema>;

// ============================================================
// Evaluation config
// ============================================================

export const EvaluationConfigSchema = z.object({
  gatewayEndpoint: z
    .string()
    .url()
    .refine((u) => u.startsWith("https://"), "https URL only"),
  apiKey: z.string().min(1),
  models: z.array(z.string().min(1)).min(1).max(5),
  repetitions: z.union([z.literal(1), z.literal(3), z.literal(5)]).default(1),
  temperature: z.number().min(0).max(2).default(0.1),
  maxTokens: z.number().int().positive().default(200),
  timeoutSeconds: z.number().int().positive().default(30),
  concurrency: z.union([z.literal(1), z.literal(3), z.literal(5)]).default(3),
  endpointFilter: z
    .object({
      tags: z.array(z.string()).default([]),
      paths: z.array(z.string()).default([]),
    })
    .nullable()
    .optional(),
  gatewayReachable: z.boolean().nullable().optional(),
});
export type EvaluationConfig = z.infer<typeof EvaluationConfigSchema>;

export const CostEstimateSchema = z.object({
  totalCalls: z.number().int().nonnegative(),
  estimatedTokens: z.number().int().nonnegative(),
  estimatedCostUSD: z.number().nonnegative(),
  estimatedDurationSec: z.number().nonnegative(),
  hasWarning: z.boolean(),
});
export type CostEstimate = z.infer<typeof CostEstimateSchema>;

// ============================================================
// Run state
// ============================================================

export const ModelCallTaskSchema = z.object({
  taskId: z.string(),
  endpointId: z.string(),
  model: z.string(),
  repetitionIndex: z.number().int().nonnegative(),
  elapsedSeconds: z.number().nonnegative(),
});
export type ModelCallTask = z.infer<typeof ModelCallTaskSchema>;

export const ModelCallFailureSchema = z.object({
  taskId: z.string(),
  endpointId: z.string(),
  model: z.string(),
  errorType: z.enum(["timeout", "network", "http_error", "parse_error", "refusal", "unknown"]),
  errorMessage: z.string(),
  retries: z.number().int().nonnegative().default(0),
});
export type ModelCallFailure = z.infer<typeof ModelCallFailureSchema>;

export const EvaluationRunSchema = z.object({
  runId: z.string(),
  state: RunStateSchema,
  startedAt: z.number().nullable(),
  endedAt: z.number().nullable(),
  completed: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  progressPercent: z.number().min(0).max(100),
  completedPerModel: z.record(z.string(), z.number()),
  totalPerModel: z.record(z.string(), z.number()),
  currentTask: ModelCallTaskSchema.nullable(),
  failures: z.array(ModelCallFailureSchema),
  estimatedRemainingSec: z.number().nullable(),
});
export type EvaluationRun = z.infer<typeof EvaluationRunSchema>;

// ============================================================
// Model call (drilldown 데이터)
// ============================================================

export const TypeViolationSchema = z.object({
  paramName: z.string(),
  expectedType: z.string(),
  actualValue: z.unknown(),
  violationKind: z.enum([
    "type_mismatch",
    "enum_violation",
    "format_violation",
    "pattern_violation",
  ]),
});
export type TypeViolation = z.infer<typeof TypeViolationSchema>;

export const ParsedFunctionCallSchema = z.object({
  chosenEndpointId: z.string().nullable(),
  arguments: z.record(z.string(), z.unknown()).default({}),
  missingRequired: z.array(z.string()).default([]),
  typeViolations: z.array(TypeViolationSchema).default([]),
  matchedExpected: z.boolean(),
});
export type ParsedFunctionCall = z.infer<typeof ParsedFunctionCallSchema>;

export const ModelCallSchema = z.object({
  id: z.string(),
  endpointId: z.string(),
  model: z.string(),
  repetitionIndex: z.number().int().nonnegative(),
  prompt: z.unknown(),
  rawResponse: z.unknown(),
  parsed: ParsedFunctionCallSchema.nullable(),
  latencyMs: z.number().nonnegative(),
  tokenUsage: z
    .object({
      prompt: z.number().int().nonnegative().default(0),
      completion: z.number().int().nonnegative().default(0),
      total: z.number().int().nonnegative().default(0),
    })
    .default({ prompt: 0, completion: 0, total: 0 }),
  status: ModelCallStatusSchema,
  judgeVerdict: z
    .object({
      score: z.number().min(0).max(100),
      reason: z.string(),
      confidence: z.number().min(0).max(1).optional(),
    })
    .nullable()
    .default(null),
  timestamp: z.number(),
});
export type ModelCall = z.infer<typeof ModelCallSchema>;

// ============================================================
// Result (final aggregated)
// ============================================================

export const ModelScoreSummarySchema = z.object({
  model: z.string(),
  A1: z.number().nullable(),
  A2: z.number(),
  A3: z.number(),
  A4: z.number(),
  A5: z.number(),
  A6: z.number(),
  overall: z.number(),
  stdev: z.record(AxisIdSchema, z.number()).nullable().optional(),
  rank: z.enum(["best", "baseline", "mid", "weakest"]).default("mid"),
});
export type ModelScoreSummary = z.infer<typeof ModelScoreSummarySchema>;

export const EndpointScoreRowSchema = z.object({
  endpointId: z.string(),
  xQuestion: z.string(),
  scoresByModel: z.record(z.string(), z.record(z.string(), z.number().nullable())),
  overallAvg: z.number(),
  severity: ScoreSeveritySchema,
  weakestAxis: AxisIdSchema.nullable(),
});
export type EndpointScoreRow = z.infer<typeof EndpointScoreRowSchema>;

export const StaticDiagnosticResultSchema = z.object({
  A1: z.number().nullable(),
  A2: z.number(),
  A2_breakdown: z.object({
    typeRatio: z.number(),
    requiredRatio: z.number(),
    constraintRatio: z.number(),
    exampleRatio: z.number(),
    refRatio: z.number(),
  }),
  A1_breakdown: z
    .object({
      summaryProvidedRatio: z.number(),
      paramsDescribedRatio: z.number(),
      judgeComment: z.string().optional(),
    })
    .nullable(),
});
export type StaticDiagnosticResult = z.infer<typeof StaticDiagnosticResultSchema>;

export const EvaluationResultSchema = z.object({
  runId: z.string(),
  completedAt: z.number(),
  models: z.array(z.string()),
  byModel: z.record(z.string(), ModelScoreSummarySchema),
  byEndpoint: z.array(EndpointScoreRowSchema),
  callIndex: z.record(z.string(), ModelCallSchema),
  staticDiagnostic: StaticDiagnosticResultSchema,
});
export type EvaluationResult = z.infer<typeof EvaluationResultSchema>;
