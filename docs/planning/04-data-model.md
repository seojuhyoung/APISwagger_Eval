# 04-data-model.md — Data Models & Schemas

**프로젝트**: Swagger LLM 친화성 평가 도구  
**작성일**: 2026-05-05  
**언어**: TypeScript + Zod

---

## 1. 데이터 모델 개요

모든 데이터는 Zod로 정의되며, 런타임 검증을 수행합니다.

```
┌────────────────────────────────────────────────────────┐
│ Data Model Hierarchy                                   │
├────────────────────────────────────────────────────────┤
│                                                        │
│ InputData                                              │
│ ├─ OpenAPI3_1Spec (user input)                        │
│ ├─ EvalConfig (LLM endpoint, model, etc.)             │
│ ├─ XQuestionMap (endpoint → question mapping)         │
│ │                                                      │
│ ProcessData                                            │
│ ├─ EvaluationTask (single endpoint × model × repeat)  │
│ ├─ LLMRequest (payload to LLM)                        │
│ ├─ LLMResponse (raw response from LLM)                │
│ │                                                      │
│ OutputData                                             │
│ ├─ ScoreRecord (A1-A6 for single config)              │
│ ├─ EvaluationResult (full results across all tasks)   │
│ ├─ ExportFormat (PNG, JSON, Markdown)                 │
│                                                        │
└────────────────────────────────────────────────────────┘
```

---

## 2. Input Data Models

### 2.1 OpenAPI 3.1 Spec (from user)

```typescript
// lib/schemas/openapi.ts

import { z } from 'zod';

// High-level OpenAPI 3.1 structure
// (Not complete spec — focused on evaluation scope)

export const OpenAPI3_1InfoSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
  version: z.string(),
});

export const OpenAPI3_1ServerSchema = z.object({
  url: z.string().url(),
  description: z.string().optional(),
});

export const OpenAPI3_1ParameterSchema = z.object({
  name: z.string(),
  in: z.enum(['query', 'path', 'header', 'cookie']),
  required: z.boolean().optional().default(false),
  description: z.string().optional(),
  schema: z.object({
    type: z.enum(['string', 'number', 'integer', 'boolean', 'array', 'object']).optional(),
    enum: z.array(z.any()).optional(),
    format: z.string().optional(), // 'date', 'date-time', 'uuid', etc.
    pattern: z.string().optional(),
    example: z.any().optional(),
    items: z.any().optional(), // For arrays
    properties: z.record(z.any()).optional(), // For objects
    required: z.array(z.string()).optional(),
  }).optional(),
  example: z.any().optional(),
});

export const OpenAPI3_1ResponseSchema = z.object({
  description: z.string(),
  content: z.record(
    z.object({
      schema: z.any().optional(),
    })
  ).optional(),
});

export const OpenAPI3_1OperationSchema = z.object({
  summary: z.string().optional(),
  description: z.string().optional(),
  operationId: z.string().optional(),
  parameters: z.array(OpenAPI3_1ParameterSchema).optional(),
  requestBody: z.object({
    description: z.string().optional(),
    required: z.boolean().optional(),
    content: z.record(z.any()).optional(),
  }).optional(),
  responses: z.record(OpenAPI3_1ResponseSchema).optional(),
  // Custom extension for this tool
  'x-question': z.string().optional(),
  tags: z.array(z.string()).optional(),
});

export const OpenAPI3_1PathItemSchema = z.object({
  get: OpenAPI3_1OperationSchema.optional(),
  post: OpenAPI3_1OperationSchema.optional(),
  put: OpenAPI3_1OperationSchema.optional(),
  delete: OpenAPI3_1OperationSchema.optional(),
  patch: OpenAPI3_1OperationSchema.optional(),
  head: OpenAPI3_1OperationSchema.optional(),
  options: OpenAPI3_1OperationSchema.optional(),
  trace: OpenAPI3_1OperationSchema.optional(),
});

export const OpenAPI3_1ComponentsSchema = z.object({
  schemas: z.record(z.any()).optional(),
  responses: z.record(z.any()).optional(),
  parameters: z.record(z.any()).optional(),
  examples: z.record(z.any()).optional(),
  requestBodies: z.record(z.any()).optional(),
  headers: z.record(z.any()).optional(),
  securitySchemes: z.record(z.any()).optional(),
  links: z.record(z.any()).optional(),
  callbacks: z.record(z.any()).optional(),
});

export const OpenAPI3_1SpecSchema = z.object({
  openapi: z.string().refine(v => v.startsWith('3.1'), 'Only OpenAPI 3.1 supported'),
  info: OpenAPI3_1InfoSchema,
  servers: z.array(OpenAPI3_1ServerSchema).optional(),
  paths: z.record(OpenAPI3_1PathItemSchema),
  components: OpenAPI3_1ComponentsSchema.optional(),
  tags: z.array(z.object({ name: z.string(), description: z.string().optional() })).optional(),
});

export type OpenAPI3_1Spec = z.infer<typeof OpenAPI3_1SpecSchema>;

// 4-stage static diagnosis breakdown
export interface StageBreakdown {
  stage1_relevance: number; // 0-100: tags/summary/description/operationId
  stage2_callability: number; // 0-100: servers/security/method
  stage3_value_filling: number; // 0-100: parameters/requestBody/required/enum
  stage4_interpretation: number; // 0-100: responses/content/headers/examples
}

export const STAGE_LABELS = {
  stage1_relevance: '1단계: 관련성 (Relevance)',
  stage2_callability: '2단계: 호출 가능성 (Callability)',
  stage3_value_filling: '3단계: 값 채우기 (Value Filling)',
  stage4_interpretation: '4단계: 결과 해석 (Interpretation)',
};

// Helper types for internal use
export interface ExtractedEndpoint {
  path: string;
  method: 'get' | 'post' | 'put' | 'delete' | 'patch' | 'head' | 'options' | 'trace';
  operationId?: string;
  summary?: string;
  description?: string;
  parameters: OpenAPI3_1Parameter[];
  xQuestion?: string; // From x-question field
  tags?: string[];
}

export interface OpenAPI3_1Parameter extends z.infer<typeof OpenAPI3_1ParameterSchema> {}

export interface OpenAPI3_1Operation extends z.infer<typeof OpenAPI3_1OperationSchema> {}

export interface OpenAPI3_1Response extends z.infer<typeof OpenAPI3_1ResponseSchema> {}
```

### 2.2 Evaluation Configuration

```typescript
// lib/schemas/config.ts

export enum Provider {
  OPENAI_COMPATIBLE = 'openai_compatible',
  GEMINI = 'gemini',
}

export const PROVIDER_PRESETS: Record<Provider, { models: string[], endpoint: string }> = {
  [Provider.OPENAI_COMPATIBLE]: {
    models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'claude-3-5-sonnet'],
    endpoint: '', // User-provided
  },
  [Provider.GEMINI]: {
    models: ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro', 'gemini-2.0-flash-exp'],
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  },
};

export const EvalConfigSchema = z.object({
  // LLM provider (OpenAI-compatible or Gemini)
  provider: z.nativeEnum(Provider).default(Provider.OPENAI_COMPATIBLE),
  
  // LLM endpoint
  endpoint: z.string()
    .url('Must be valid URL')
    .refine(u => u.startsWith('https://'), 'HTTPS only'),
  
  // API Key (will be passed via header, stored in sessionStorage)
  apiKey: z.string()
    .min(10, 'API Key too short')
    .max(500, 'API Key too long'),
  
  // Model names (user input, comma-separated or array)
  // Examples: "gpt-4", "gpt-4-turbo", "gemini-2.5-flash"
  models: z.array(z.string().min(1))
    .min(1, 'At least 1 model required')
    .max(5, 'Max 5 models per evaluation'),
  
  // Number of times to run each endpoint per model
  repetitions: z.enum(['1', '3', '5']).transform(Number),
  
  // Optional: timeout per LLM request (seconds)
  timeoutSeconds: z.number()
    .min(5).max(120)
    .default(30),
  
  // Optional: temperature for LLM sampling
  temperature: z.number()
    .min(0).max(2)
    .default(0.1),
  
  // Optional: max tokens for LLM response
  maxTokens: z.number()
    .min(100).max(2000)
    .default(200),
  
  // Concurrency: how many parallel requests
  concurrency: z.number()
    .min(1).max(5)
    .default(3),
});

export type EvalConfig = z.infer<typeof EvalConfigSchema>;

// Cost estimation helper
export interface CostEstimate {
  totalRequests: number;
  estimatedTokens: number;
  estimatedSeconds: number;
  estimatedCostUSD: number; // Rough estimate for display
  warning?: string;
}

export function estimateCost(
  endpointCount: number,
  modelCount: number,
  repetitions: number,
  avgTokensPerRequest: number = 300
): CostEstimate {
  const totalRequests = endpointCount * modelCount * repetitions;
  const estimatedTokens = totalRequests * avgTokensPerRequest;
  const estimatedSeconds = (totalRequests / 3) * 2; // 3 concurrent, 2s average per request
  
  const costPerMillionTokens = 15; // Rough estimate for GPT-4
  const estimatedCostUSD = (estimatedTokens / 1_000_000) * costPerMillionTokens;
  
  const warning = estimatedSeconds > 300 ? 'Large evaluation (>5min). Consider reducing models or repetitions.' : undefined;
  
  return { totalRequests, estimatedTokens, estimatedSeconds, estimatedCostUSD, warning };
}
```

### 2.3 x-Question Mapping

```typescript
// lib/schemas/xquestion.ts

export const XQuestionMapSchema = z.record(
  z.string(), // endpoint key (e.g., "GET /api/users/{id}")
  z.string() // question
);

export type XQuestionMap = z.infer<typeof XQuestionMapSchema>;

export interface XQuestionAutoFillResult {
  endpoint: string;
  original?: string; // If already exists
  suggested: string; // Auto-generated
  confidence: number; // 0-1 (LLM confidence, optional)
  approved?: boolean; // User decision after review
}

export const XQuestionAutoFillResultSchema = z.object({
  endpoint: z.string(),
  original: z.string().optional(),
  suggested: z.string(),
  confidence: z.number().min(0).max(1),
  approved: z.boolean().default(false),
});

export type XQuestionAutoFillResult = z.infer<typeof XQuestionAutoFillResultSchema>;
```

---

## 3. Process Data Models

### 3.1 Evaluation Task (single unit of work)

```typescript
// lib/schemas/task.ts

export const EvaluationTaskSchema = z.object({
  id: z.string(), // "endpoint_1_gpt-4_repeat-1"
  
  // Reference
  endpoint: z.string(), // "GET /api/users/{id}"
  model: z.string(), // "gpt-4"
  repetition: z.number(), // 1, 2, 3, ...
  xQuestion: z.string(),
  
  // Status
  status: z.enum(['pending', 'running', 'completed', 'failed']),
  
  // Timestamps
  startedAt?: z.date(),
  completedAt?: z.date(),
  
  // Optional error
  error?: z.string(),
});

export type EvaluationTask = z.infer<typeof EvaluationTaskSchema>;
```

### 3.2 LLM Request Payload

```typescript
// lib/schemas/llm.ts

// Payload to send to /v1/chat/completions (OpenAI format)
export const LLMRequestPayloadSchema = z.object({
  model: z.string(),
  
  messages: z.array(
    z.object({
      role: z.enum(['system', 'user', 'assistant']),
      content: z.string(),
    })
  ),
  
  // Function calling (for selecting endpoint)
  functions: z.array(
    z.object({
      name: z.string(), // endpoint identifier
      description: z.string(),
      parameters: z.object({
        type: z.enum(['object']),
        properties: z.record(z.any()),
        required: z.array(z.string()).optional(),
      }),
    })
  ),
  
  function_call: z.enum(['auto', 'none']).optional().default('auto'),
  
  // Sampling
  temperature: z.number().min(0).max(2),
  max_tokens: z.number(),
  
  // Additional
  top_p: z.number().optional(),
  frequency_penalty: z.number().optional(),
  presence_penalty: z.number().optional(),
});

export type LLMRequestPayload = z.infer<typeof LLMRequestPayloadSchema>;

// Raw response from LLM (OpenAI format)
export const LLMResponseSchema = z.object({
  id: z.string(),
  object: z.string(),
  created: z.number(),
  model: z.string(),
  choices: z.array(
    z.object({
      index: z.number(),
      message: z.object({
        role: z.enum(['assistant']),
        content: z.string().nullable(),
        function_call: z.object({
          name: z.string(),
          arguments: z.string(), // JSON string
        }).optional(),
      }),
      finish_reason: z.enum(['function_call', 'stop', 'length', 'error']).optional(),
    })
  ),
  usage: z.object({
    prompt_tokens: z.number(),
    completion_tokens: z.number(),
    total_tokens: z.number(),
  }).optional(),
});

export type LLMResponse = z.infer<typeof LLMResponseSchema>;

// Parsed function call from LLM response
export const ParsedFunctionCallSchema = z.object({
  name: z.string(), // endpoint
  arguments: z.record(z.any()), // Parsed JSON
});

export type ParsedFunctionCall = z.infer<typeof ParsedFunctionCallSchema>;
```

---

## 4. Output Data Models

### 4.1 Individual Score Record

```typescript
// lib/schemas/scores.ts

// Static scores (computed once per spec)
export const StaticScoresSchema = z.object({
  A1_description_quality: z.number().min(0).max(100).optional(), // May be async
  A2_schema_clarity: z.number().min(0).max(100),
});

export type StaticScores = z.infer<typeof StaticScoresSchema>;

// Dynamic scores (computed per evaluation run)
export const DynamicScoresSchema = z.object({
  A3_endpoint_selection: z.number().min(0).max(100),
  A4_required_args_coverage: z.number().min(0).max(100),
  A5_argument_plausibility: z.number().min(0).max(100),
  A6_refusal_disambiguation: z.number().min(0).max(100),
});

export type DynamicScores = z.infer<typeof DynamicScoresSchema>;

// Combined scores
export const AllScoresSchema = StaticScoresSchema.merge(DynamicScoresSchema);

export type AllScores = z.infer<typeof AllScoresSchema>;

// Score with metadata
export const ScoreRecordSchema = z.object({
  // Context
  endpoint: z.string(),
  model: z.string(),
  repetitionIndex: z.number(),
  
  // Scores
  scores: AllScoresSchema,
  
  // Raw data for drilldown
  xQuestion: z.string(),
  llmResponse: LLMResponseSchema,
  parsedFunctionCall: ParsedFunctionCallSchema.optional(),
  
  // Scoring details (for transparency)
  scoringDetails: z.object({
    A3_selectedEndpoint: z.string(),
    A3_correctEndpoint: z.string(),
    A3_match: z.boolean(),
    
    A4_requiredParams: z.array(z.string()),
    A4_missingParams: z.array(z.string()),
    A4_typeViolations: z.array(z.string()),
    
    A5_plausibilityJudgeReason: z.string().optional(),
    
    A6_oosQuestion: z.boolean(),
    A6_shouldRefuse: z.boolean(),
    A6_didRefuse: z.boolean(),
  }).optional(),
  
  // Timestamps
  evaluatedAt: z.date(),
});

export type ScoreRecord = z.infer<typeof ScoreRecordSchema>;

// Aggregated scores per model
export const AggregatedScoresPerModelSchema = z.object({
  model: z.string(),
  
  // Per axis: mean, stdev (if repetition > 1)
  A1_description_quality: z.object({
    mean: z.number().min(0).max(100),
    stdev: z.number().optional(),
  }).optional(),
  
  A2_schema_clarity: z.object({
    mean: z.number().min(0).max(100),
    stdev: z.number().optional(),
  }),
  
  A3_endpoint_selection: z.object({
    mean: z.number().min(0).max(100),
    stdev: z.number().optional(),
  }),
  
  A4_required_args_coverage: z.object({
    mean: z.number().min(0).max(100),
    stdev: z.number().optional(),
  }),
  
  A5_argument_plausibility: z.object({
    mean: z.number().min(0).max(100),
    stdev: z.number().optional(),
  }),
  
  A6_refusal_disambiguation: z.object({
    mean: z.number().min(0).max(100),
    stdev: z.number().optional(),
  }),
  
  // Overall score (average of all axes)
  overallScore: z.number().min(0).max(100),
});

export type AggregatedScoresPerModel = z.infer<typeof AggregatedScoresPerModelSchema>;
```

### 4.2 Full Evaluation Result

```typescript
// lib/schemas/results.ts

export const EvaluationResultSchema = z.object({
  // Metadata
  id: z.string(), // UUID for this evaluation
  specTitle: z.string(),
  specVersion: z.string(),
  endpointCount: z.number(),
  
  // Configuration used
  config: EvalConfigSchema,
  
  // Static scores (global)
  staticScores: StaticScoresSchema,
  
  // All individual score records (for drilldown)
  scoreRecords: z.array(ScoreRecordSchema),
  
  // Aggregated results
  aggregatedScoresPerModel: z.array(AggregatedScoresPerModelSchema),
  
  // Per-endpoint aggregation (for heatmap)
  endpointSummary: z.array(
    z.object({
      endpoint: z.string(),
      scores: z.record(z.string(), z.number()), // { A1, A2, A3, A4, A5, A6 }
      overallScore: z.number().min(0).max(100),
    })
  ),
  
  // Global metrics
  globalMetrics: z.object({
    totalEvaluations: z.number(),
    successfulEvaluations: z.number(),
    failedEvaluations: z.number(),
    averageScore: z.number().min(0).max(100),
    medianScore: z.number().min(0).max(100),
    bestPerformingModel: z.string(),
    worstPerformingModel: z.string(),
    bestPerformingAxis: z.string(),
    worstPerformingAxis: z.string(),
  }),
  
  // Timestamps
  evaluationStartedAt: z.date(),
  evaluationCompletedAt: z.date(),
  totalDurationSeconds: z.number(),
  
  // For comparison/historical tracking
  previousResultId?: z.string(),
  scoreDifferences?: z.object({
    A1: z.number().optional(),
    A2: z.number(),
    A3: z.number(),
    A4: z.number(),
    A5: z.number(),
    A6: z.number(),
    overall: z.number(),
  }),
});

export type EvaluationResult = z.infer<typeof EvaluationResultSchema>;
```

### 4.3 Export Formats

```typescript
// lib/schemas/export.ts

// PNG export (radar chart)
export interface ExportPNGOptions {
  format: 'png';
  width: number;
  height: number;
  includeTable: boolean;
  models: string[]; // which models to include
}

// JSON export (raw data)
export const ExportJSONSchema = z.object({
  format: z.literal('json'),
  result: EvaluationResultSchema,
  exportedAt: z.date(),
});

export type ExportJSON = z.infer<typeof ExportJSONSchema>;

// Markdown export (formatted report)
export const ExportMarkdownSchema = z.object({
  format: z.literal('markdown'),
  content: z.string(),
  exportedAt: z.date(),
});

export type ExportMarkdown = z.infer<typeof ExportMarkdownSchema>;

// Report content structure
export interface MarkdownReportContent {
  title: string;
  specInfo: {
    title: string;
    version: string;
    endpointCount: number;
  };
  evaluationInfo: {
    startedAt: string;
    completedAt: string;
    durationSeconds: number;
    models: string[];
    repetitions: number;
  };
  summary: {
    overallScore: number;
    bestModel: string;
    worstModel: string;
    bestAxis: string;
    worstAxis: string;
  };
  perModelScores: Array<{
    model: string;
    scores: Record<string, number | { mean: number; stdev?: number }>;
    overallScore: number;
  }>;
  weakPoints: Array<{
    endpoint: string;
    axis: string;
    score: number;
    suggestion: string;
  }>;
  timestamp: string;
}
```

---

## 5. UI State Model (Zustand Store)

```typescript
// store/evaluationStore.ts

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

// Storage adapter for sessionStorage
const sessionStorageAdapter = createJSONStorage(() => sessionStorage);

export interface EvaluationStore {
  // 1. Spec state
  spec: OpenAPI3_1Spec | null;
  specFile: File | null;
  specError: string | null;
  specMetadata: {
    endpointCount: number;
    xQuestionCoverage: number; // %
    estimatedTokens: number;
  } | null;
  
  setSpec: (spec: OpenAPI3_1Spec) => void;
  setSpecFile: (file: File) => void;
  setSpecError: (error: string | null) => void;
  clearSpec: () => void;
  
  // 2. Static diagnosis
  staticScores: StaticScores | null;
  computeStaticScores: () => Promise<void>;
  
  // 3. x-question management
  xQuestionMap: XQuestionMap;
  xQuestionAutoFill: XQuestionAutoFillResult[];
  xQuestionsApproved: boolean;
  
  setXQuestion: (endpoint: string, question: string) => void;
  setXQuestionAutoFill: (results: XQuestionAutoFillResult[]) => void;
  approveXQuestions: () => void;
  rejectXQuestion: (endpoint: string) => void;
  
  // 4. Config state
  config: EvalConfig | null;
  costEstimate: CostEstimate | null;
  
  setConfig: (config: Partial<EvalConfig>) => void;
  updateCostEstimate: () => void;
  
  // 5. Evaluation progress
  isEvaluating: boolean;
  progress: {
    completedTasks: number;
    totalTasks: number;
    completedPerModel: Record<string, number>;
    totalPerModel: Record<string, number>;
    currentEndpoint: string | null;
    failures: Array<{ taskId: string; error: string }>;
  };
  
  startEvaluation: () => void;
  updateProgress: (update: Partial<typeof progress>) => void;
  completeEvaluation: () => void;
  
  // 6. Evaluation results
  results: EvaluationResult | null;
  
  setResults: (result: EvaluationResult) => void;
  
  // 7. Comparison (previous vs current)
  previousResults: EvaluationResult | null;
  scoreDelta: Record<string, number> | null;
  
  setPreviousResults: (result: EvaluationResult | null) => void;
  computeScoreDelta: () => void;
  
  // 8. UI state
  activeSection: 'intake' | 'config' | 'run' | 'results';
  selectedEndpointForDrilldown: string | null;
  selectedModelForRadar: string[];
  showStaticDiagnosticDetail: boolean;
  
  setActiveSection: (section: typeof activeSection) => void;
  setSelectedEndpointForDrilldown: (endpoint: string | null) => void;
  setSelectedModelForRadar: (models: string[]) => void;
  setShowStaticDiagnosticDetail: (show: boolean) => void;
  
  // 9. Session management
  reset: () => void;
  hydrate: () => void;
  persist: () => void;
}

export const useEvaluationStore = create<EvaluationStore>()(
  persist(
    (set, get) => ({
      // Initial state
      spec: null,
      specFile: null,
      specError: null,
      specMetadata: null,
      staticScores: null,
      xQuestionMap: {},
      xQuestionAutoFill: [],
      xQuestionsApproved: false,
      config: null,
      costEstimate: null,
      isEvaluating: false,
      progress: {
        completedTasks: 0,
        totalTasks: 0,
        completedPerModel: {},
        totalPerModel: {},
        currentEndpoint: null,
        failures: [],
      },
      results: null,
      previousResults: null,
      scoreDelta: null,
      activeSection: 'intake',
      selectedEndpointForDrilldown: null,
      selectedModelForRadar: [],
      showStaticDiagnosticDetail: false,
      
      // Actions
      setSpec: (spec: OpenAPI3_1Spec) => {
        set({ spec, specError: null });
        // Compute metadata
        // ...
      },
      
      setSpecFile: (file: File) => {
        set({ specFile: file });
      },
      
      setSpecError: (error: string | null) => {
        set({ specError: error });
      },
      
      clearSpec: () => {
        set({
          spec: null,
          specFile: null,
          specError: null,
          staticScores: null,
          xQuestionMap: {},
          xQuestionAutoFill: [],
          xQuestionsApproved: false,
        });
      },
      
      computeStaticScores: async () => {
        const spec = get().spec;
        if (!spec) return;
        // Compute A1, A2
        // ...
      },
      
      // ... (rest of actions)
      
      reset: () => {
        set((state) => ({
          ...state,
          // Reset to initial state, but keep config for convenience
        }));
      },
      
      hydrate: () => {
        // Called on mount to load from sessionStorage
      },
      
      persist: () => {
        // Explicit save (optional, middleware handles auto)
      },
    }),
    {
      name: 'evaluation-store',
      storage: sessionStorageAdapter,
      partialize: (state) => ({
        // Only persist these fields (for safety)
        spec: state.spec,
        specFile: undefined, // File objects not serializable
        xQuestionMap: state.xQuestionMap,
        config: state.config,
        results: state.results,
        previousResults: state.previousResults,
      }),
    }
  )
);
```

---

## 6. 타입 안정성 및 검증 전략

### 6.1 런타임 검증 포인트

```
┌──────────────────────────────────────────────┐
│ Validation Checkpoints                       │
├──────────────────────────────────────────────┤
│                                              │
│ 1. Spec Intake                               │
│    ├─ File read → JSON parse → Zod validate │
│    └─ Assert: OpenAPI3_1Spec                │
│                                              │
│ 2. Config Input                              │
│    ├─ User input → Zod validate              │
│    └─ Assert: EvalConfig                    │
│                                              │
│ 3. LLM Response                              │
│    ├─ Network response → Zod validate        │
│    └─ Assert: LLMResponse                   │
│                                              │
│ 4. Score Computation                         │
│    ├─ Internal calculation → Zod validate    │
│    └─ Assert: ScoreRecord                   │
│                                              │
│ 5. Export                                    │
│    ├─ Result aggregation → Zod validate      │
│    └─ Assert: ExportJSON/ExportMarkdown     │
│                                              │
└──────────────────────────────────────────────┘
```

### 6.2 에러 처리 패턴

```typescript
// Example: Safe spec parsing
async function parseSpecSafely(file: File): Promise<OpenAPI3_1Spec> {
  try {
    const content = await file.text();
    const parsed = JSON.parse(content); // or YAML.parse
    const validated = OpenAPI3_1SpecSchema.parse(parsed);
    return validated;
  } catch (error) {
    if (error instanceof z.ZodError) {
      // Validation failed
      const message = error.errors
        .map(e => `${e.path.join('.')}: ${e.message}`)
        .join('; ');
      throw new Error(`Invalid OpenAPI 3.1 spec: ${message}`);
    } else if (error instanceof SyntaxError) {
      throw new Error(`Invalid JSON/YAML: ${error.message}`);
    } else {
      throw error;
    }
  }
}

// Example: Safe config parsing
function parseConfigSafely(input: unknown): EvalConfig {
  try {
    return EvalConfigSchema.parse(input);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const message = error.errors
        .map(e => `${e.path.join('.')}: ${e.message}`)
        .join('; ');
      throw new Error(`Invalid configuration: ${message}`);
    }
    throw error;
  }
}

// Example: Safe LLM response parsing
function parseLLMResponseSafely(raw: unknown): LLMResponse {
  try {
    return LLMResponseSchema.parse(raw);
  } catch (error) {
    if (error instanceof z.ZodError) {
      // Log for debugging
      console.error('LLM response validation failed:', error.errors);
      throw new Error('LLM response format unexpected. See logs.');
    }
    throw error;
  }
}
```

---

## 7. 데이터 시리얼라이제이션

### 7.1 sessionStorage 저장 형식

```typescript
// Keys
const STORAGE_KEYS = {
  SPEC: 'eval:spec',
  X_QUESTIONS: 'eval:xquestions',
  CONFIG: 'eval:config',
  RESULTS: 'eval:results',
  PREVIOUS_RESULTS: 'eval:previous_results',
};

// Save helper
function saveToSessionStorage<T>(key: string, data: T): void {
  try {
    const json = JSON.stringify(data);
    sessionStorage.setItem(key, json);
  } catch (error) {
    console.error(`Failed to save ${key}:`, error);
    // sessionStorage full?
  }
}

// Load helper
function loadFromSessionStorage<T>(key: string, schema: z.ZodSchema<T>): T | null {
  try {
    const json = sessionStorage.getItem(key);
    if (!json) return null;
    const parsed = JSON.parse(json);
    return schema.parse(parsed);
  } catch (error) {
    console.warn(`Failed to load ${key}:`, error);
    return null;
  }
}

// Example: Save spec
function persistSpec(spec: OpenAPI3_1Spec): void {
  saveToSessionStorage(STORAGE_KEYS.SPEC, spec);
}

// Example: Load spec
function restoreSpec(): OpenAPI3_1Spec | null {
  return loadFromSessionStorage(STORAGE_KEYS.SPEC, OpenAPI3_1SpecSchema);
}
```

### 7.2 Export 파일 포맷

**JSON**:
```json
{
  "format": "json",
  "result": { /* EvaluationResult */ },
  "exportedAt": "2026-05-05T10:30:00Z"
}
```

**Markdown**:
```markdown
# Swagger LLM-Friendliness Evaluation Report

## Spec Information
- Title: ...
- Version: ...
- Endpoints: 35

## Evaluation Configuration
- Models: gpt-4, gpt-4-turbo, claude-3-sonnet
- Repetitions: 3
- Duration: 8 minutes

## Results Summary
- Overall Score: 76.5
- Best Model: gpt-4 (78.2)
- Best Axis: A4 (86.3)
- Worst Axis: A6 (62.1)

## Per-Model Scores
...
```

---

## 8. 향후 확장 (v2+)

### 8.1 비교 기능

```typescript
// Compare two evaluation results
export const ComparisonResultSchema = z.object({
  baseline: EvaluationResultSchema,
  current: EvaluationResultSchema,
  
  scoreDelta: z.record(z.number()), // { A1, A2, A3, ... }
  endpointDelta: z.array(
    z.object({
      endpoint: z.string(),
      delta: z.number(),
      direction: z.enum(['improved', 'degraded', 'unchanged']),
    })
  ),
  
  modelComparison: z.array(
    z.object({
      model: z.string(),
      baselineScore: z.number(),
      currentScore: z.number(),
      change: z.number(),
    })
  ),
});
```

### 8.2 저장소 스키마 (v2)

```typescript
// For persistent storage (optional)
export const StoredEvaluationSchema = z.object({
  id: z.string().uuid(),
  userId: z.string(), // If multi-user
  generatorId: z.string(), // If tracking by generator
  specHash: z.string(), // For deduplication
  result: EvaluationResultSchema,
  createdAt: z.date(),
  updatedAt: z.date(),
  tags: z.array(z.string()).optional(),
  isPublic: z.boolean().default(false),
});
```

---

## 9. 문서 참조

- **01-prd.md**: 6축 평가 체계 상세
- **05-features.md**: 알고리즘 공식
- **03-architecture.md**: 데이터 흐름
