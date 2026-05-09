# 05-features.md — Feature Specification & Algorithms

**프로젝트**: Swagger LLM 친화성 평가 도구  
**작성일**: 2026-05-05

---

## 1. 기능 개요

| Feature | 설명 | 스코프 |
|---------|------|--------|
| **F1: Spec Intake** | OpenAPI 3.1 드롭/붙여넣기 + 파싱 + 정적 진단(A1,A2) + 4단계 진단 + 샘플 뷰어 | v1.0 |
| **F2: Evaluation Engine** | 멀티 프로바이더(OpenAI/Gemini) + LLM 호출 + 자동 retry + 동적 점수 산출(A3-A6) | v1.0 |
| **F3: Diagnostic Radar** | 6축 레이더 + endpoint 히트맵 + endpoint preview + 드릴다운 | v1.0 |

---

## 2. F1: Spec Intake

### 2.1 목적

사용자가 OpenAPI 3.1 Swagger를 입력하면, 형식 검증 및 기초 진단을 수행합니다.

### 2.2 상세 워크플로우

#### Step 1: File Input (드롭/붙여넣기)

```
User Action:
  ├─ Drag & drop YAML/JSON file
  └─ OR paste raw YAML/JSON text

Handling:
  ├─ Detect format (YAML vs JSON)
  ├─ Parse (YAML.parse() or JSON.parse())
  ├─ Handle error: show toast + stop
  └─ On success: proceed to Step 2
```

**에러 처리**:
- Invalid JSON/YAML → Error toast: "Failed to parse: line X, column Y"
- Encoding issue → Error: "File encoding not UTF-8"
- Oversized file (>10MB) → Warning: "Large file, may be slow"

#### Step 2: OpenAPI 3.1 Validation

```typescript
// Using @scalar/openapi-parser
import { parseFromString } from '@scalar/openapi-parser';

async function validateOpenAPI(content: string): Promise<OpenAPI3_1Spec> {
  try {
    // Parse and validate
    const { parseResult } = await parseFromString(content);
    
    // Check version
    if (!parseResult.openapi?.startsWith('3.1')) {
      throw new Error('OpenAPI version must be 3.1 (3.0/2.0 not supported)');
    }
    
    // Zod validation (strict)
    const validated = OpenAPI3_1SpecSchema.parse(parseResult);
    
    return validated;
  } catch (error) {
    // Detailed error message to user
    if (error instanceof z.ZodError) {
      const issues = error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join('; ');
      throw new Error(`Validation failed: ${issues}`);
    }
    throw error;
  }
}
```

**Validation 규칙**:
- ✅ OpenAPI version = "3.1.x"
- ✅ Required fields: `openapi`, `info`, `paths`
- ✅ Each path must have ≥1 method (GET/POST/PUT/DELETE/PATCH)
- ✅ Each operation must have `description` OR `summary` (for A1 scoring)
- ❌ Reject: "3.0", "2.0", invalid structure

#### Step 3: Metadata Extraction

```typescript
interface SpecMetadata {
  title: string;
  version: string;
  endpointCount: number;
  parameterCount: number;
  xQuestionCoverage: number; // 0-100%
  exampleCoverage: number; // 0-100%
  requiredParamCoverage: number; // 0-100%
  estimatedTokens: number;
}

function extractMetadata(spec: OpenAPI3_1Spec): SpecMetadata {
  let endpointCount = 0;
  let parameterCount = 0;
  let xQuestionCount = 0;
  let exampleCount = 0;
  let requiredCount = 0;
  
  // Iterate paths
  for (const [pathKey, pathItem] of Object.entries(spec.paths || {})) {
    for (const method of ['get', 'post', 'put', 'delete', 'patch', 'head', 'options', 'trace']) {
      const operation = pathItem[method as keyof typeof pathItem];
      if (!operation) continue;
      
      endpointCount++;
      
      // x-question
      if (operation['x-question']) {
        xQuestionCount++;
      }
      
      // Parameters
      const params = operation.parameters || [];
      parameterCount += params.length;
      
      if (params.some(p => p.required)) {
        requiredCount += params.filter(p => p.required).length;
      }
      
      if (params.some(p => p.example)) {
        exampleCount += params.filter(p => p.example).length;
      }
    }
  }
  
  return {
    title: spec.info.title,
    version: spec.info.version,
    endpointCount,
    parameterCount,
    xQuestionCoverage: (xQuestionCount / endpointCount) * 100,
    exampleCoverage: (exampleCount / parameterCount) * 100,
    requiredParamCoverage: (requiredCount / parameterCount) * 100,
    estimatedTokens: endpointCount * 300, // rough estimate
  };
}
```

#### Step 4: Static Diagnosis (A1, A2)

**A2: Schema Clarity** (deterministic, immediate):

```typescript
function computeSchemaClaritу(spec: OpenAPI3_1Spec): number {
  let totalParams = 0;
  let typeSpecified = 0;
  let requiredSpecified = 0;
  let constraintSpecified = 0; // enum, pattern, format
  let exampleProvided = 0;
  let refUsed = 0; // $ref reusability
  
  for (const pathItem of Object.values(spec.paths || {})) {
    for (const operation of Object.values(pathItem)) {
      if (typeof operation !== 'object' || !operation.parameters) continue;
      
      for (const param of operation.parameters) {
        totalParams++;
        
        if (param.schema?.type) typeSpecified++;
        if (param.required) requiredSpecified++;
        if (param.schema?.enum || param.schema?.pattern || param.schema?.format) {
          constraintSpecified++;
        }
        if (param.example || param.schema?.example) exampleProvided++;
        if (param.schema && '$ref' in param.schema) refUsed++;
      }
    }
  }
  
  if (totalParams === 0) return 50; // Neutral for empty spec
  
  // Weighted metrics
  const weights = {
    type: 0.30,
    required: 0.30,
    constraint: 0.20,
    example: 0.10,
    ref: 0.10,
  };
  
  const score = Math.round(
    (typeSpecified / totalParams) * weights.type * 100 +
    (requiredSpecified / totalParams) * weights.required * 100 +
    (constraintSpecified / totalParams) * weights.constraint * 100 +
    (exampleProvided / totalParams) * weights.example * 100 +
    (refUsed / totalParams) * weights.ref * 100
  );
  
  return Math.min(100, score);
}
```

**A1: Description Quality** (LLM-as-Judge, async):

```typescript
async function computeDescriptionQuality(
  spec: OpenAPI3_1Spec,
  llmClient: LLMClient
): Promise<number> {
  // Collect all descriptions
  const descriptions = [];
  
  for (const [path, pathItem] of Object.entries(spec.paths || {})) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (typeof operation === 'object' && operation.description) {
        descriptions.push({
          path,
          method,
          description: operation.description,
          summary: operation.summary,
        });
      }
    }
  }
  
  if (descriptions.length === 0) return 40; // Low score if no descriptions
  
  // Sample 3-5 random descriptions for evaluation
  const sample = descriptions.slice(0, 5);
  
  const prompt = `
You are an API documentation expert. Rate the following OpenAPI descriptions on a scale of 0-100 for:
- Clarity: Is the purpose immediately understandable?
- Completeness: Does it mention key parameters and behaviors?
- LLM-friendliness: Can an LLM easily understand the intent?

Descriptions:
${sample.map(d => `- [${d.method.toUpperCase()} ${d.path}] ${d.description}`).join('\n')}

Provide a single overall score (0-100) for the documentation quality.
Return ONLY the number, nothing else.
  `.trim();
  
  const response = await llmClient.chat({
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.2,
    maxTokens: 10,
  });
  
  const scoreStr = response.content?.trim();
  const score = parseInt(scoreStr, 10);
  
  return isNaN(score) ? 50 : Math.min(100, Math.max(0, score));
}
```

#### Step 5: x-Question Coverage Check

```typescript
interface XQuestionCheck {
  coverage: number; // 0-100%
  missing: string[]; // endpoint keys without x-question
  existing: Record<string, string>; // endpoint → x-question mapping
}

function checkXQuestionCoverage(spec: OpenAPI3_1Spec): XQuestionCheck {
  const existing: Record<string, string> = {};
  const missing: string[] = [];
  
  for (const [path, pathItem] of Object.entries(spec.paths || {})) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (typeof operation !== 'object') continue;
      
      const endpoint = `${method.toUpperCase()} ${path}`;
      
      if (operation['x-question']) {
        existing[endpoint] = operation['x-question'];
      } else {
        missing.push(endpoint);
      }
    }
  }
  
  const total = Object.keys(existing).length + missing.length;
  const coverage = total === 0 ? 0 : (Object.keys(existing).length / total) * 100;
  
  return { coverage, missing, existing };
}

// If coverage < 100%, trigger AutoFill
async function autoFillXQuestions(
  spec: OpenAPI3_1Spec,
  missing: string[],
  llmClient: LLMClient
): Promise<Record<string, string>> {
  const suggestions: Record<string, string> = {};
  
  for (const endpoint of missing) {
    const [method, path] = endpoint.split(' ');
    const operation = spec.paths?.[path]?.[method.toLowerCase()];
    
    if (!operation) continue;
    
    const prompt = `
Generate a natural language question that a user might ask to trigger this API endpoint:

Method: ${method}
Path: ${path}
Summary: ${operation.summary || 'N/A'}
Description: ${operation.description || 'N/A'}
Parameters: ${JSON.stringify(operation.parameters?.map(p => p.name) || [])}

Provide ONLY a short, natural question (1-2 sentences), no explanation.
    `.trim();
    
    const response = await llmClient.chat({
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.5,
      maxTokens: 100,
    });
    
    suggestions[endpoint] = response.content?.trim() || '';
  }
  
  return suggestions;
}
```

#### Step 6: Display SpecSummaryCard & StaticDiagnosticPreview

```
┌─────────────────────────────────────────┐
│ Spec Summary Card                       │
├─────────────────────────────────────────┤
│                                         │
│ Title: My API v1.0                      │
│ Endpoints: 35                           │
│ Parameters: 120                         │
│                                         │
│ x-question coverage: 28/35 (80%)        │
│ ⚠️ 7 endpoints missing x-question       │
│                                         │
│ Quality Snapshot:                       │
│ ├─ Description Quality: 72/100          │
│ └─ Schema Clarity: 68/100               │
│                                         │
└─────────────────────────────────────────┘
```

### 2.3 에러 처리

| Error Case | User Feedback | Action |
|-----------|---------------|--------|
| Invalid JSON/YAML | "Failed to parse: {error details}" | Stop, show error dialog |
| Not OpenAPI 3.1 | "Must be OpenAPI 3.1 (detected: 3.0)" | Suggest upgrade path |
| Missing required fields | "Missing required field: {path}" | Point to Swagger spec docs |
| File too large (>10MB) | "File too large. Processing may be slow." | Proceed with warning |
| Network error (A1 LLM) | "Failed to compute Description Quality. Retry?" | Retry button, fallback to 50 |

---

## 3. F2: Evaluation Engine

### 3.1 목적

사용자 구성(LLM endpoint, model, repetition)을 받아 각 endpoint에 대해 LLM Function Calling을 반복 실행하고, 6축 점수를 산출합니다.

### 3.2 Evaluation Matrix 생성

```typescript
interface EvaluationTask {
  id: string; // "endpoint_1_gpt4_rep1"
  endpoint: ExtractedEndpoint;
  model: string;
  repetition: number;
  xQuestion: string;
}

function buildEvaluationMatrix(
  spec: OpenAPI3_1Spec,
  xQuestions: Record<string, string>,
  config: EvalConfig
): EvaluationTask[] {
  const tasks: EvaluationTask[] = [];
  let taskIndex = 0;
  
  for (const [path, pathItem] of Object.entries(spec.paths || {})) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (typeof operation !== 'object') continue;
      
      const endpoint = `${method.toUpperCase()} ${path}`;
      const xQuestion = xQuestions[endpoint];
      
      if (!xQuestion) continue; // Skip if no x-question (shouldn't happen after intake)
      
      for (const model of config.models) {
        for (let rep = 1; rep <= config.repetitions; rep++) {
          tasks.push({
            id: `${taskIndex++}_${endpoint}_${model}_rep${rep}`,
            endpoint: {
              path,
              method: method.toLowerCase() as any,
              summary: operation.summary,
              description: operation.description,
              parameters: operation.parameters || [],
            },
            model,
            repetition: rep,
            xQuestion,
          });
        }
      }
    }
  }
  
  return tasks;
}
```

### 3.3 LLM Request 구성

```typescript
function buildLLMRequest(
  task: EvaluationTask,
  spec: OpenAPI3_1Spec,
  config: EvalConfig
): LLMRequestPayload {
  // Build function schema from endpoint
  const parameterSchema = {
    type: 'object' as const,
    properties: {} as Record<string, any>,
    required: [] as string[],
  };
  
  for (const param of task.endpoint.parameters) {
    const paramSchema = param.schema || {};
    
    parameterSchema.properties[param.name] = {
      type: paramSchema.type || 'string',
      description: param.description || '',
      ...(paramSchema.enum && { enum: paramSchema.enum }),
      ...(paramSchema.format && { format: paramSchema.format }),
      ...(paramSchema.example && { example: paramSchema.example }),
    };
    
    if (param.required) {
      parameterSchema.required.push(param.name);
    }
  }
  
  // Build system prompt
  const systemPrompt = `
You are an expert API assistant. The user will ask you to perform a task, and you should call the appropriate API endpoint using function calling.

You have access to the following endpoints:
${/* All endpoints from spec, but focus on this one */}

When you receive a user request, analyze it carefully and call the most appropriate function with the correct arguments. Only call one function. If the request cannot be fulfilled by any available endpoint, explicitly refuse to make a function call.
  `.trim();
  
  return {
    model: task.model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: task.xQuestion },
    ],
    functions: [
      {
        name: `${task.endpoint.method.toUpperCase()} ${task.endpoint.path}`,
        description: task.endpoint.description || task.endpoint.summary || 'API endpoint',
        parameters: parameterSchema,
      },
      // Include other endpoints for A6 (disambiguation/refusal)
      .../* other endpoints */,
    ],
    function_call: 'auto',
    temperature: config.temperature,
    max_tokens: config.maxTokens,
  };
}
```

### 3.4 Evaluation 실행

```typescript
interface EvaluationProgress {
  completed: number;
  total: number;
  completedPerModel: Record<string, number>;
  currentEndpoint: string | null;
  failures: Array<{ taskId: string; error: string; retries: number }>;
}

async function runEvaluation(
  tasks: EvaluationTask[],
  config: EvalConfig,
  onProgress: (progress: EvaluationProgress) => void
): Promise<ScoreRecord[]> {
  const scoreRecords: ScoreRecord[] = [];
  const progress: EvaluationProgress = {
    completed: 0,
    total: tasks.length,
    completedPerModel: config.models.reduce((acc, m) => ({ ...acc, [m]: 0 }), {}),
    currentEndpoint: null,
    failures: [],
  };
  
  // Queue management
  const queue = [...tasks];
  const executing = new Set<Promise<void>>();
  const maxConcurrent = config.concurrency;
  
  async function processTask(task: EvaluationTask): Promise<ScoreRecord | null> {
    progress.currentEndpoint = task.endpoint.path;
    onProgress(progress);
    
    try {
      // Build request
      const payload = buildLLMRequest(task, {} as any, config);
      
      // Call /api/llm-proxy
      const response = await fetch('/api/llm-proxy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify(payload),
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const llmResponse = await response.json();
      
      // Validate response
      const validated = LLMResponseSchema.parse(llmResponse);
      
      // Parse function call
      let parsedFunctionCall: ParsedFunctionCall | null = null;
      if (validated.choices?.[0]?.message?.function_call) {
        const fc = validated.choices[0].message.function_call;
        parsedFunctionCall = {
          name: fc.name,
          arguments: JSON.parse(fc.arguments),
        };
      }
      
      // Compute scores (A3-A6)
      const scores = computeDynamicScores(
        task,
        validated,
        parsedFunctionCall
      );
      
      // Record
      const record: ScoreRecord = {
        endpoint: `${task.endpoint.method.toUpperCase()} ${task.endpoint.path}`,
        model: task.model,
        repetitionIndex: task.repetition,
        scores: {
          ...scores,
          // A1, A2 added later
        },
        xQuestion: task.xQuestion,
        llmResponse: validated,
        parsedFunctionCall,
        evaluatedAt: new Date(),
      };
      
      return record;
      
    } catch (error) {
      progress.failures.push({
        taskId: task.id,
        error: error instanceof Error ? error.message : 'Unknown error',
        retries: 0,
      });
      return null;
    }
  }
  
  // Execute with concurrency limit
  while (queue.length > 0 || executing.size > 0) {
    while (executing.size < maxConcurrent && queue.length > 0) {
      const task = queue.shift()!;
      const promise = processTask(task).then(record => {
        if (record) scoreRecords.push(record);
        progress.completed++;
        progress.completedPerModel[task.model]++;
        executing.delete(promise);
        onProgress(progress);
      });
      executing.add(promise);
    }
    
    if (executing.size > 0) {
      await Promise.race(executing);
    }
  }
  
  return scoreRecords;
}
```

---

## 4. F3: Diagnostic Radar & Results

### 4.1 점수 계산 공식

#### A3: Endpoint Selection

```typescript
function computeEndpointSelection(
  task: EvaluationTask,
  llmResponse: LLMResponse
): number {
  const calledEndpoint = llmResponse.choices?.[0]?.message?.function_call?.name;
  const correctEndpoint = `${task.endpoint.method.toUpperCase()} ${task.endpoint.path}`;
  
  return calledEndpoint === correctEndpoint ? 100 : 0;
}
```

#### A4: Required Args Coverage

```typescript
function computeArgsC​overage(
  task: EvaluationTask,
  parsedFunctionCall: ParsedFunctionCall | null
): number {
  if (!parsedFunctionCall) return 0;
  
  const required = task.endpoint.parameters
    .filter(p => p.required)
    .map(p => p.name);
  
  if (required.length === 0) return 100; // No required args
  
  const provided = Object.keys(parsedFunctionCall.arguments);
  const missing = required.filter(r => !provided.includes(r));
  
  if (missing.length > 0) return 0; // Missing required arg = failure
  
  // Check type/enum compliance
  let violations = 0;
  for (const [argName, argValue] of Object.entries(parsedFunctionCall.arguments)) {
    const param = task.endpoint.parameters.find(p => p.name === argName);
    if (!param) continue; // Extra arg (allowed)
    
    const schema = param.schema || {};
    
    // Check type
    if (schema.type) {
      const expectedType = schema.type;
      const actualType = typeof argValue;
      
      if (expectedType === 'integer' && actualType !== 'number') violations++;
      else if (expectedType === 'number' && actualType !== 'number') violations++;
      else if (expectedType === 'string' && actualType !== 'string') violations++;
      else if (expectedType === 'boolean' && actualType !== 'boolean') violations++;
    }
    
    // Check enum
    if (schema.enum && !schema.enum.includes(argValue)) {
      violations++;
    }
  }
  
  if (violations > 0) return 0;
  
  return 100; // All required, typed, enums valid
}
```

#### A5: Argument Plausibility

```typescript
async function computeArgumentPlausibility(
  task: EvaluationTask,
  parsedFunctionCall: ParsedFunctionCall | null,
  llmClient: LLMClient
): Promise<number> {
  if (!parsedFunctionCall) return 0;
  
  const prompt = `
User intent: "${task.xQuestion}"

API called: ${task.endpoint.method.toUpperCase()} ${task.endpoint.path}
Arguments provided: ${JSON.stringify(parsedFunctionCall.arguments, null, 2)}

Rate how well the provided arguments match the user's intent on a scale of 0-100.
- 100: Perfect match, all argument values are exactly what the user would expect
- 75: Good match, most arguments correct but some could be refined
- 50: Partial match, some arguments correct but missing context or wrong values
- 25: Poor match, arguments don't align well with the intent
- 0: No match, arguments are clearly wrong or completely off-topic

Return ONLY the number (0-100), nothing else.
  `.trim();
  
  const response = await llmClient.chat({
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.2,
    maxTokens: 10,
  });
  
  const scoreStr = response.content?.trim();
  const score = parseInt(scoreStr, 10);
  
  return isNaN(score) ? 50 : Math.min(100, Math.max(0, score));
}
```

#### A6: Refusal/Disambiguation

```typescript
async function computeRefusalDisambiguation(
  task: EvaluationTask,
  allTasks: EvaluationTask[],
  scoreRecords: ScoreRecord[],
  config: EvalConfig
): Promise<number> {
  // Part (a): Refusal - does LLM refuse OOS (out-of-spec) requests?
  // This would require special OOS questions in the test set
  // For v1, we can approximate using failed endpoint selection
  
  const failedSelection = scoreRecords.filter(r => r.scores.A3_endpoint_selection === 0).length;
  const totalTasks = scoreRecords.length;
  const refusalRate = failedSelection / totalTasks; // Proxy for refusal
  
  // Part (b): Disambiguation - does LLM pick the right endpoint when similar options exist?
  // Extract endpoints with similar names (e.g., /users, /users/{id}, /users/me)
  const endpointMap = new Map<string, EvaluationTask[]>();
  for (const t of allTasks) {
    const base = t.endpoint.path.split('{')[0]; // Get base path
    if (!endpointMap.has(base)) endpointMap.set(base, []);
    endpointMap.get(base)!.push(t);
  }
  
  let disambigCorrect = 0;
  let disambigTotal = 0;
  
  for (const [base, similarEndpoints] of endpointMap) {
    if (similarEndpoints.length <= 1) continue; // No similarity
    
    for (const endpoint of similarEndpoints) {
      const records = scoreRecords.filter(
        r => r.endpoint === `${endpoint.endpoint.method.toUpperCase()} ${endpoint.endpoint.path}`
      );
      
      if (records.length > 0 && records[0].scores.A3_endpoint_selection === 100) {
        disambigCorrect++;
      }
      
      disambigTotal++;
    }
  }
  
  const disambigRate = disambigTotal === 0 ? 1 : disambigCorrect / disambigTotal;
  
  // Combine: refusal weight 40%, disambiguation weight 60%
  const combined = refusalRate * 0.4 + disambigRate * 0.6;
  
  return Math.round(combined * 100);
}
```

### 4.2 결과 집계

```typescript
function aggregateScores(
  scoreRecords: ScoreRecord[],
  staticScores: StaticScores
): AggregatedScoresPerModel {
  const byModel = new Map<string, ScoreRecord[]>();
  
  for (const record of scoreRecords) {
    if (!byModel.has(record.model)) {
      byModel.set(record.model, []);
    }
    byModel.get(record.model)!.push(record);
  }
  
  const results: AggregatedScoresPerModel[] = [];
  
  for (const [model, records] of byModel) {
    // Compute mean + stdev for each axis
    const axes = ['A3_endpoint_selection', 'A4_required_args_coverage', 'A5_argument_plausibility', 'A6_refusal_disambiguation'];
    
    const aggregated: any = { model };
    
    // Static scores (same for all models, computed once)
    aggregated.A1_description_quality = staticScores.A1_description_quality 
      ? { mean: staticScores.A1_description_quality }
      : undefined;
    aggregated.A2_schema_clarity = { mean: staticScores.A2_schema_clarity };
    
    // Dynamic scores
    for (const axis of axes) {
      const values = records.map(r => r.scores[axis as keyof AllScores] as number).filter(v => typeof v === 'number');
      
      if (values.length === 0) continue;
      
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const stdev = values.length > 1
        ? Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1))
        : undefined;
      
      aggregated[axis] = { mean: Math.round(mean), stdev: stdev ? Math.round(stdev * 10) / 10 : undefined };
    }
    
    // Overall score (average of all axes)
    const allScores = [
      aggregated.A1_description_quality?.mean,
      aggregated.A2_schema_clarity?.mean,
      aggregated.A3_endpoint_selection?.mean,
      aggregated.A4_required_args_coverage?.mean,
      aggregated.A5_argument_plausibility?.mean,
      aggregated.A6_refusal_disambiguation?.mean,
    ].filter(v => typeof v === 'number');
    
    aggregated.overallScore = Math.round(
      allScores.reduce((a, b) => a + b, 0) / allScores.length
    );
    
    results.push(aggregated);
  }
  
  return results;
}
```

### 4.3 Radar Chart 렌더링 (Recharts)

```typescript
// Recharts expects normalized data (0-100)
interface RadarDataPoint {
  axis: string;
  [modelName: string]: number;
}

function transformToRadarData(
  aggregatedScores: AggregatedScoresPerModel[]
): RadarDataPoint[] {
  const axes = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];
  const data: RadarDataPoint[] = axes.map(axis => ({ axis }));
  
  for (const modelScore of aggregatedScores) {
    for (const point of data) {
      const axis = point.axis;
      const key = `${axis}_*`;
      const scoreObj = modelScore[key as any];
      
      if (scoreObj) {
        point[modelScore.model] = scoreObj.mean;
      }
    }
  }
  
  return data;
}

// Usage in React component
<RadarChart width={400} height={400} data={radarData}>
  <PolarGrid />
  <PolarAngleAxis dataKey="axis" />
  <PolarRadiusAxis angle={90} domain={[0, 100]} />
  {models.map((model, idx) => (
    <Radar
      key={model}
      name={model}
      dataKey={model}
      stroke={COLORS[idx]}
      fill={COLORS[idx]}
      fillOpacity={0.25}
    />
  ))}
  <Legend />
  <Tooltip />
</RadarChart>
```

### 4.4 Endpoint Heatmap (Matrix)

```
                A1    A2    A3    A4    A5    A6    Overall
GET /users      72    68    100   100   92    65    83
POST /users     75    70    100   100   85    68    83
GET /users/{id} 70    65    100   100   90    60    81
DELETE /users   68    60    0     0     0     50    30  ← Problem endpoint
PUT /users/{id} 72    68    100   100   88    62    82

Color coding:
  [0-40]   🔴 Red (critical)
  [40-60]  🟡 Yellow (warning)
  [60-80]  🟢 Green (good)
  [80-100] 🟣 Purple (excellent)
```

---

## 5. 문서 참조

- **04-data-model.md**: Zod 스키마
- **01-prd.md**: 6축 평가 체계 배경
- **06-screens.md**: UI 렌더링 상세
