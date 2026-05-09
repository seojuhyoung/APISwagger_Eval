# 03-architecture.md — System Architecture & Infrastructure

**프로젝트**: Swagger LLM 친화성 평가 도구  
**작성일**: 2026-05-05  
**관점**: L3 개발자, 아키텍처 결정 및 트레이드오프 중심

---

## 1. 아키텍처 개요 및 설계 원칙

### 1.1 핵심 설계 원칙

| 원칙 | 목적 | 구현 방식 |
|-----|------|---------|
| **Zero Server-side Storage** | 회사 기밀 스펙 보호 | 모든 사용자 데이터 = 브라우저 메모리/sessionStorage |
| **Stateless Proxy** | 확장성 + 보안 | API Key 저장 0, 헤더 패스스루만 수행 |
| **Browser-first Evaluation** | 지연시간 최소화, 실시간 진행도 | 모든 LLM 호출 전처리는 브라우저에서 수행 |
| **Single Source of Truth** | 스펙 오류 조기 발견 | OpenAPI 3.1 표준 엄격 준수, 3.0/2.0 거부 |
| **Explicit over Implicit** | 사용자 의도 명확화 | x-question 필수, 자동 보충은 검수 필수 |

### 1.2 아키텍처 계층

```
┌────────────────────────────────────────────────────────────┐
│  Client (Browser)                                          │
│  ├─ React 19 + TypeScript 5.x                            │
│  ├─ State: Zustand (persistent X, sessionStorage only)    │
│  ├─ Config: lib/runtimeConfig (env + json merge)         │
│  ├─ UI: shadcn/ui + Tailwind + Material 3 tokens         │
│  ├─ Layout: AppBar + Side Navigation                      │
│  ├─ Charts: Recharts (6-axis radar)                       │
│  └─ Validation: Zod (input/config/result)                │
├────────────────────────────────────────────────────────────┤
│  Network Layer (Fetch API)                                │
│  └─ All requests signed by browser                        │
│     - /api/llm-proxy (OpenAI or Gemini)                  │
│     - Auto retry: 408/429/500/502/503/504/timeout (5x)  │
├────────────────────────────────────────────────────────────┤
│  Edge/Serverless (Next.js Route Handler)                  │
│  ├─ /api/llm-proxy (stateless, headers passthrough)      │
│  └─ /api/validate-openapi (optional, O3.1 precheck)     │
├────────────────────────────────────────────────────────────┤
│  External LLM Providers                                    │
│  ├─ Option A: 사내 OpenAI-compatible gateway             │
│  │  └─ /v1/chat/completions (standard format)            │
│  ├─ Option B: Google Gemini API                          │
│  │  └─ /v1beta/openai/chat/completions (compat mode)    │
│  └─ Rate limiting / Auth (API Key via sessionStorage)    │
├────────────────────────────────────────────────────────────┤
│  Storage Layer                                             │
│  ├─ Client: sessionStorage (Swagger, Config, Results)    │
│  ├─ Public: /runtime-config.json (운영자 갈아끼우기)    │
│  ├─ Env: NEXT_PUBLIC_DEFAULT_* (.env.local)             │
│  ├─ Server: Deployment logs only (no user data)          │
│  └─ User export: PNG/JSON/Markdown (to local disk)       │
└────────────────────────────────────────────────────────────┘
```

---

## 2. 상세 흐름도: Swagger 입력부터 결과까지

### 2.1 Spec Intake Flow

```
┌────────────────────────────────────────────────────────────────┐
│  User: "Swagger 드롭 또는 붙여넣기"                            │
└──────────────────────┬─────────────────────────────────────────┘
                       │
                       ▼
        ┌──────────────────────────────┐
        │ Browser: Validate OpenAPI 3.1 │
        │ via @scalar/openapi-parser    │
        └──────────────┬────────────────┘
                       │
            ┌──────────┴──────────┐
            ▼                     ▼
    ✅ Valid                  ❌ Invalid
    │                         │
    │                         └─→ Display Error Toast
    │                             "Invalid OpenAPI 3.1: ..."
    │
    ▼
┌────────────────────────────────┐
│ Extract Metadata               │
│ - Endpoint count               │
│ - Parameters per endpoint       │
│ - x-question coverage (%)       │
│ - Example presence (%)          │
└──────────────┬─────────────────┘
               │
               ▼
    ┌─────────────────────┐
    │ Static Diagnosis    │
    │ (A1, A2)            │
    │ ↓                   │
    │ A1: Description LLM │
    │ A2: Schema metrics  │
    │     (computed)      │
    │ ↓                   │
    │ Display immediately │
    │ (Sec1 below fold)   │
    └──────┬──────────────┘
           │
           ▼
    ┌──────────────────────────────┐
    │ x-question Coverage Check    │
    └──────────────┬───────────────┘
                   │
       ┌───────────┴───────────┐
       │                       │
       ▼ (Coverage = 100%)    ▼ (Coverage < 100%)
    Ready for                Auto-fill Modal:
    Eval Config             - Suggest x-question
    (Sec2)                  - User: Edit + Save
                           - Then → Eval Config
```

**주요 특성**:
- **@scalar/openapi-parser**: 브라우저에서 3.1 파싱 (네트워크 왕복 0)
- **정적 진단 UI 블로킹 없음**: async compute, result 즉시 표시
- **x-question 자동 보충**: Modal로 사용자 검수 강제 (완전 자동 금지)

### 2.2 Configuration & Evaluation Flow

```
┌──────────────────────────────────────────────────────────┐
│ User: "LLM Endpoint, API Key, Model(s), Repetition(s)"  │
└──────────────────┬───────────────────────────────────────┘
                   │
                   ▼
    ┌──────────────────────────────┐
    │ Browser: Build Request Matrix│
    │ (Endpoint × Model × Repeat)  │
    │                              │
    │ Example:                     │
    │ 35 endpoint × 3 model × 3   │
    │ repeat = 315 evaluations    │
    │                              │
    │ Compute token estimate       │
    │ + cost/time warning          │
    └──────────────┬───────────────┘
                   │
                   ▼
        ┌──────────────────────┐
        │ User: [Evaluate]     │
        └──────────┬───────────┘
                   │
                   ▼
    ┌──────────────────────────────────────┐
    │ Browser: Queue requests + State mgmt │
    │                                      │
    │ For each endpoint:                  │
    │  For each model:                    │
    │   For each repeat:                  │
    │    1. Construct /v1/chat/completions
    │       payload (x-question + system) │
    │    2. POST to /api/llm-proxy        │
    │    3. Collect response              │
    │    4. Parse + validate response     │
    │    5. Compute score (A3-A6)        │
    │    6. Update UI (progress)          │
    │    7. Store in sessionStorage       │
    │                                      │
    │ Concurrent: 3-5 parallel requests   │
    │ (to balance speed vs resource)      │
    └──────────────┬──────────────────────┘
                   │
                   ▼
    ┌──────────────────────────────┐
    │ [Evaluate] → [Running...]    │
    │                              │
    │ Progress widget:             │
    │ - Endpoint 12/35             │
    │ - gpt-4: 35/105 (1 repeat)  │
    │ - gpt-4-turbo: 20/105        │
    │ - claude: 10/105             │
    │ - Failures: 3 (retry?)       │
    │                              │
    │ User can [Pause] or [Cancel] │
    └──────────────┬───────────────┘
                   │
          ┌────────┴────────┐
          ▼                 ▼
       Success            Partial Failure
       │                  │
       │                  ├─→ Retry failed
       │                  │    (exponential backoff)
       │                  │
       │                  └─→ Skip failed
       │                      (mark as N/A)
       │
       ▼
    ┌────────────────────────────────┐
    │ Compute Final Scores (A3-A6)   │
    │                                │
    │ A3: Endpoint Selection %       │
    │ A4: Args Coverage %            │
    │ A5: Plausibility LLM-Judge    │
    │ A6: Refusal/Disambig %         │
    │                                │
    │ Aggregate per model:           │
    │ A3-A6 avg + stdev (if repeat>1)
    │                                │
    │ Combine with A1,A2:            │
    │ Final 6-axis score per model   │
    └──────────────┬─────────────────┘
                   │
                   ▼
    ┌────────────────────────────────┐
    │ Render Results (Sec4)          │
    │ - ScoreSummaryHeader           │
    │ - 6-axis RadarChart (overlay)  │
    │ - ModelCompareTable            │
    │ - EndpointHeatmap              │
    │ - Drilldown Drawer (on click)  │
    │                                │
    │ Enable exports                 │
    │ - PNG, JSON, Markdown          │
    └────────────────────────────────┘
```

**주요 특성**:
- **브라우저 병렬 요청**: 3-5개 concurrent (사내 LLM gateway 부하 vs 속도 트레이드오프)
- **Stateless Proxy**: 모든 auth header 패스스루 (API Key 저장 0)
- **부분 실패 처리**: retry + skip 옵션 (100% 완료 강제 X)
- **Real-time Progress**: WebSocket이 아닌 polling으로 가벼움 (sessionStorage 상태 읽기)

---

## 3. Stateless Proxy 아키텍처 상세

### 3.1 /api/llm-proxy Route Handler

```typescript
// Next.js Route Handler
// POST /api/llm-proxy

// Request body (from browser):
{
  "endpoint": "https://llm-api.company.com",
  "model": "gpt-4",
  "messages": [
    {
      "role": "system",
      "content": "You are an API expert..."
    },
    {
      "role": "user",
      "content": "사용자 ID로 프로필 조회"  // x-question
    }
  ],
  "functions": [
    {
      "name": "GET /api/users/{id}",
      "description": "...",
      "parameters": { ... }
    }
  ],
  "temperature": 0.1,
  "timeout_ms": 30000
}

// Processing (server):
1. Validate request shape (Zod)
2. Extract API Key from Authorization header (passed from browser)
3. Forward to endpoint + model
   - POST to {endpoint}/v1/chat/completions
   - Headers: Authorization: Bearer {apiKey}, Content-Type, etc.
4. Await response (timeout: 30s)
5. Validate response (function_call, alternatives, etc.)
6. Return to browser (no logging, no caching)

// Response (to browser):
{
  "choices": [
    {
      "message": {
        "role": "assistant",
        "content": null,
        "function_call": {
          "name": "GET /api/users/{id}",
          "arguments": "{\"id\": \"user123\"}"
        }
      }
    }
  ],
  "usage": {
    "prompt_tokens": 150,
    "completion_tokens": 50,
    "total_tokens": 200
  },
  "model": "gpt-4",
  "timestamp": "2026-05-05T10:30:00Z"
}

// Constraints:
- No logging of payload/response (기밀)
- No caching (statefulness 금지)
- Timeout strict (30s default, user-configurable)
- Error passthrough (LLM 에러 그대로 반환, no obfuscation)
```

### 3.2 Proxy 설계 근거

| 선택지 | 장점 | 단점 | 우리 선택 |
|-------|------|------|---------|
| **직접 CORS fetch** | 코드 0줄 | CORS 정책 깨짐, 키 노출 | ❌ |
| **Stateless Proxy** | 키 숨김, 간단 | 서버 1개 추가 | ✅ (경량, stateless) |
| **API Gateway** | 복합 라우팅 가능 | 무거움, 상태 관리 | ❌ (over-engineered) |
| **서버사이드 저장소** | 반복 실행 쉬움 | 기밀 유출 위험 | ❌ (policy 위배) |

### 3.3 API Key 관리

**흐름**:
```
1. User 입력: LLM Endpoint URL + API Key (plaintext UI)
   ↓
2. Zustand Store + sessionStorage
   (Window close = auto purge)
   ↓
3. Browser → /api/llm-proxy
   Authorization: Bearer {API_KEY}
   ↓
4. Server: 헤더 검증 + 즉시 external endpoint로 패스스루
   (저장 0, 로깅 0)
   ↓
5. Response ← LLM gateway
   ↓
6. Server → Browser (무정보 반환, 상태 유지 0)
```

**보안 가정**:
- 사내 HTTPS only (HTTP 거부)
- sessionStorage는 XSS 대상 (하지만 기업 네트워크 + 단일 사용자 환경 가정)
- v2에서는 OAuth2/OIDC 추가 검토 가능

---

## 4. 모듈 구성 및 책임

### 4.1 Client-side (React Components + State)

```
src/
├── app/
│   ├── page.tsx                    # One-page Wizard layout (4 sections)
│   ├── layout.tsx                  # Root layout + providers
│   └── api/
│       └── llm-proxy/
│           └── route.ts            # Stateless proxy handler
│
├── components/
│   ├── sections/
│   │   ├── SpecIntakeSection.tsx   # Sec1
│   │   ├── ConfigSection.tsx        # Sec2
│   │   ├── RunSection.tsx           # Sec3
│   │   └── ResultsSection.tsx       # Sec4
│   │
│   ├── intake/
│   │   ├── DropZone.tsx
│   │   ├── PasteArea.tsx
│   │   ├── SpecSummaryCard.tsx
│   │   ├── XQuestionAutoFillModal.tsx
│   │   └── StaticDiagnosticPreview.tsx
│   │
│   ├── config/
│   │   ├── EndpointInput.tsx
│   │   ├── ApiKeyInput.tsx
│   │   ├── ModelMultiSelect.tsx
│   │   ├── RepetitionPicker.tsx
│   │   └── EstimatedCostBanner.tsx
│   │
│   ├── run/
│   │   ├── RunButton.tsx
│   │   ├── ProgressMonitor.tsx
│   │   └── PartialFailurePanel.tsx
│   │
│   ├── results/
│   │   ├── ScoreSummaryHeader.tsx
│   │   ├── RadarChart.tsx           # Recharts 6-axis
│   │   ├── ModelCompareTable.tsx
│   │   ├── EndpointHeatmap.tsx
│   │   ├── EndpointDrilldownDrawer.tsx
│   │   ├── ExportButtons.tsx        # PNG/JSON/Markdown
│   │   └── StaticDiagnosticDetail.tsx
│   │
│   └── common/
│       ├── LoadingSpinner.tsx
│       ├── ErrorBoundary.tsx
│       └── HeaderNav.tsx
│
├── hooks/
│   ├── useEvaluationState.ts       # Zustand + sessionStorage sync
│   ├── useOpenAPIParser.ts         # @scalar/openapi-parser wrapper
│   ├── useLLMEvaluation.ts         # /api/llm-proxy orchestration
│   ├── useScoring.ts               # A1-A6 computation
│   └── useExport.ts                # PNG/JSON/Markdown generation
│
├── lib/
│   ├── schemas/
│   │   ├── openapi.ts              # Zod: OpenAPI 3.1 validation
│   │   ├── config.ts               # Zod: EvalConfig schema
│   │   ├── results.ts              # Zod: EvaluationResult schema
│   │   └── index.ts                # Re-exports
│   │
│   ├── scoring/
│   │   ├── staticScores.ts         # A1, A2 computation
│   │   ├── dynamicScores.ts        # A3, A4, A5, A6 computation
│   │   ├── aggregation.ts          # Per-model + global aggregation
│   │   └── index.ts
│   │
│   ├── export/
│   │   ├── toPNG.ts               # Recharts → Canvas → PNG
│   │   ├── toJSON.ts              # Raw results
│   │   ├── toMarkdown.ts          # Formatted report
│   │   └── index.ts
│   │
│   ├── llm/
│   │   ├── proxyClient.ts         # Fetch wrapper to /api/llm-proxy
│   │   ├── payloadBuilder.ts      # Construct /v1/chat/completions
│   │   ├── responseValidator.ts   # Zod: LLM response
│   │   └── index.ts
│   │
│   ├── storage/
│   │   ├── sessionStorageManager.ts  # Zustand plugin
│   │   └── index.ts
│   │
│   └── utils.ts                   # Helpers (formatting, etc.)
│
├── store/
│   └── evaluationStore.ts         # Zustand (spec, config, results, ui state)
│
├── types/
│   ├── api.ts                     # OpenAPI domain types
│   ├── evaluation.ts              # Scoring types
│   └── index.ts
│
└── styles/
    └── globals.css                # Tailwind config + custom CSS
```

### 4.2 State Management (Zustand)

```typescript
// store/evaluationStore.ts

interface EvaluationStore {
  // Spec state
  spec: OpenAPI3_1Spec | null
  specFile: File | null
  specError: string | null
  setSpec: (spec: OpenAPI3_1Spec) => void
  clearSpec: () => void

  // Static diagnosis
  staticScores: StaticScores | null  // { A1, A2 }
  computeStaticScores: () => void

  // x-question state
  xQuestions: Record<string, string>  // endpoint → question
  xQuestionsAuto: Record<string, string>  // auto-filled
  xQuestionsApproved: boolean
  setXQuestion: (endpoint: string, q: string) => void
  approveXQuestions: () => void

  // Config state
  config: EvalConfig  // { endpoint, apiKey, models, repetitions }
  setConfig: (config: EvalConfig) => void

  // Evaluation state
  isEvaluating: boolean
  progress: EvaluationProgress  // { completed, total, by model, failures }
  results: EvaluationResult | null  // Full 6-axis scores + raw responses
  setEvaluating: (flag: boolean) => void
  setProgress: (p: EvaluationProgress) => void
  setResults: (r: EvaluationResult) => void

  // UI state
  activeTab: 'intake' | 'config' | 'run' | 'results'
  selectedEndpoint: string | null  // For drilldown
  setActiveTab: (tab) => void
  setSelectedEndpoint: (endpoint: string | null) => void

  // Persistence
  hydrate: () => void  // Load from sessionStorage
  persist: () => void  // Save to sessionStorage
}
```

### 4.3 API/Scoring Modules

**staticScores.ts**:
```typescript
// A1: Description Quality (LLM-as-Judge)
export async function computeDescriptionQuality(
  spec: OpenAPI3_1Spec,
  llmClient: LLMClient
): Promise<number> {
  // Collect all descriptions (paths, parameters, etc.)
  // Prompt LLM: "Rate clarity/completeness/LLM-friendliness"
  // Return 0-100
}

// A2: Schema Clarity (deterministic)
export function computeSchemaClaritу(spec: OpenAPI3_1Spec): number {
  const requiredRatio = ...
  const typeRatio = ...
  const constraintRatio = ...  // enum, pattern, format
  const refRatio = ...
  const exampleRatio = ...
  return weighted_sum(...)
}
```

**dynamicScores.ts**:
```typescript
// A3: Endpoint Selection
export function computeEndpointSelection(
  results: LLMResponse[],  // { correct_endpoint, called_endpoint }[]
  repetitions: number
): number {
  const accuracy = results.filter(r => r.correct === r.called).length / results.length
  return accuracy * 100
}

// A4: Required Args Coverage
export function computeArgsC​overage(
  llmArgs: Record<string, any>,
  spec: ParameterSchema,
  required: string[]
): number {
  // Check: all required present, all types match, all enum values valid
  // Return 0-100
}

// A5: Argument Plausibility (LLM-as-Judge)
export async function computeArgumentPlausibility(
  xQuestion: string,
  llmArgs: Record<string, any>,
  llmClient: LLMClient
): Promise<number> {
  // Prompt: "Do these args match the intent?"
  // Return 0-100
}

// A6: Refusal/Disambiguation
export function computeRefusalDisambiguation(
  oosResults: boolean[],      // Should refuse
  disambigResults: boolean[]  // Should pick right endpoint
): number {
  const refusalRate = oosResults.filter(r => r).length / oosResults.length
  const disambigRate = disambigResults.filter(r => r).length / disambigResults.length
  return (refusalRate + disambigRate) / 2 * 100
}
```

---

## 5. 데이터 흐름 상세

### 5.1 Spec Intake 상세

```
User Input (YAML/JSON)
    ↓
@scalar/openapi-parser (browser)
    ↓
Validation (Zod schema)
    ├─ Structure valid?
    ├─ Version = 3.1?
    └─ Required fields present?
    ├─ ✅ → continue
    └─ ❌ → Error display + stop
    ↓
Extract Metadata
    ├─ Endpoint list
    ├─ Parameter list (per endpoint)
    ├─ Schema definitions
    └─ x-question coverage
    ↓
Compute Static Scores (A1, A2)
    ├─ A2 (deterministic) → immediate
    └─ A1 (LLM) → async, show in Sec1
    ↓
Check x-question Coverage
    ├─ 100%? → Ready for Config
    └─ < 100%? → Show AutoFill Modal
    ↓
sessionStorage.setItem('spec', JSON.stringify(spec))
```

### 5.2 Evaluation Flow 상세

```
Config submitted
    ↓
Zustand: Update config + set isEvaluating = true
    ↓
Browser: Build request matrix
    [endpoint_1, endpoint_2, ..., endpoint_N] ×
    [model_1, model_2, ..., model_M] ×
    [repeat_1, repeat_2, ..., repeat_R]
    = N × M × R requests (queue)
    ↓
Browser: Start concurrent fetches (3-5 parallel)
    For each request in queue:
        1. Build /v1/chat/completions payload
           {
             "model": model_name,
             "messages": [
               { role: "system", content: "Function calling..." },
               { role: "user", content: x-question }
             ],
             "functions": [
               { name: endpoint, parameters: {...}, description: ... },
               ...
             ]
           }
        2. POST /api/llm-proxy
           Authorization: Bearer {apiKey}
           Body: payload
        3. Server: validate + passthrough
        4. LLM Gateway: process → function_call
        5. Server: return raw response
        6. Browser: parse response
           ├─ Validate: function_call present?
           ├─ Validate: function_call.name matches endpoint?
           ├─ Validate: arguments match schema?
           └─ Extract for scoring
        7. Zustand: update progress
        8. sessionStorage: cache response (for drilldown)
        9. Next request
    ↓
All complete (or partial failures)
    ↓
Compute A3-A6 scores
    ├─ Aggregate per model
    ├─ Compute mean + stdev (if repeat > 1)
    └─ Combine with A1, A2
    ↓
Zustand: setResults(finalScores)
    ↓
Render results section
    ├─ RadarChart (6-axis)
    ├─ ModelCompareTable
    ├─ EndpointHeatmap
    └─ Enable drilldown
```

---

## 6. 트레이드오프 및 설계 결정

### 6.1 브라우저 vs 서버 분담

| 작업 | 브라우저 | 서버 | 근거 |
|------|---------|------|------|
| OpenAPI 파싱 | ✅ | | 네트워크 지연 제거, 로컬 처리 |
| 정적 점수 (A2) | ✅ | | 확정적, 빠름 |
| 정적 점수 (A1) | ✅* | | LLM 호출 필요하면 서버거쳐도 무방, 하지만 auth 간단히 하려고 브라우저에서 |
| 동적 평가 (A3-A6) | ✅ | | 브라우저가 queue 관리, 진행도 UI 갱신 |
| LLM 프록시 | | ✅ | 보안 (API Key 숨김), 로깅 (선택사항) |
| 결과 저장 | ✅ (session) | | 정책: 서버 저장 0 |

\* A1 LLM 호출은 /api/llm-proxy를 거치므로 사실상 서버 포함 (브라우저 오케스트레이션)

### 6.2 병렬 요청 수 (Concurrency)

**선택**: 3-5개 concurrent

**트레이드오프**:
```
1개 sequential:
  - 한 번에 하나 → 느림 (315회 × 3초 = 15분+)
  - ❌ UX 답답함

3개:
  - 중간 속도 (5-10분)
  - ✅ 사내 LLM 게이트웨이 부하 적음
  - ✅ 브라우저 리소스 절약

5개:
  - 빠름 (3-5분)
  - ⚠️ 게이트웨이 부하 증가 → 요청 실패 가능성
  - ⚠️ 브라우저 메모리 (pending promises 누적)

선택: 3-5 (사용자 config 가능)
```

### 6.3 Stateless vs State-storing Proxy

**선택**: Stateless

**비교**:
```
Stateless (우리 선택):
  ✅ 확장 간단 (replicas 가능)
  ✅ API Key 저장 안 함 (기밀)
  ✅ 코드 간단
  ❌ 반복 실행 시 상태 관리 브라우저에서 필요

State-storing:
  ✅ 서버에서 history 관리 가능
  ❌ API Key 저장 → 보안 이슈
  ❌ v1에서 과도 (MVP 아님)
```

### 6.4 결과 저장소 (v1 범위)

**선택**: sessionStorage (저장 없음)

**근거**:
- v1 use case: "같은 세션 내 비교" (Gen-Dev 시나리오)
- 회사 기밀 보호 (정책)
- v2에서는 opt-in 저장소 검토 (AWS S3, on-prem)

---

## 7. 배포 및 운영 고려사항

### 7.1 배포 옵션

| 옵션 | 설명 | 적합성 |
|------|------|--------|
| **Vercel** | Next.js 네이티브, edge functions | ✅ (권장) |
| **Docker + K8s** | 사내 self-host | ✅ (정책 요구 시) |
| **AWS Lambda** | serverless route handlers | ✅ (cold start OK) |

### 7.2 모니터링

**로깅 정책**:
- ❌ 사용자 Swagger 스펙 로깅
- ❌ API Key 로깅
- ❌ LLM 응답 콘텐츠 로깅
- ✅ 요청 count (per endpoint, per model)
- ✅ 응답 시간 (latency histogram)
- ✅ 에러율 (4xx/5xx counts)

**메트릭**:
```
- api_llm_proxy_requests_total (by model, status)
- api_llm_proxy_duration_seconds (histogram)
- app_evaluation_count_total (by user, by spec size)
- browser_evaluation_errors (distinct error types)
```

### 7.3 성능 목표

| 지표 | 목표 | 방법 |
|------|------|------|
| **Spec 파싱 시간** | < 1초 (100 endpoint) | @scalar 최적화 |
| **정적 진단 UI 반응** | < 100ms | async compute, debounce |
| **LLM 호출 지연** | < 3초/호출 (평균) | 사내 gateway 책임 |
| **총 평가 시간** | 5-10분 (35 endpoint × 3 model × 1 repeat) | 병렬 + 게이트웨이 최적화 |
| **Export (PNG)** | < 500ms | recharts-to-image 라이브러리 |

---

## 8. 보안 및 규정 준수

### 8.1 데이터 분류

| 데이터 | 분류 | 처리 방식 | 보관 기간 |
|-------|------|---------|---------|
| Swagger 스펙 | 기밀 | sessionStorage만 | Session close |
| API Key | 기밀 | sessionStorage만 | Session close |
| LLM 응답 | 민감 | sessionStorage만 | Session close |
| 평가 결과 (점수) | 내부용 | Export file (user disk) | User decision |
| 요청 로그 | 일반 | 서버 로그 (aggregate) | 7일 |

### 8.2 위협 모델

| 위협 | 영향 | 완화 |
|-----|------|------|
| **XSS** | sessionStorage에서 spec/key 탈취 | CSP header, input sanitize |
| **MITM** | spec/key 가로채기 | HTTPS only (policy) |
| **API Key 노출** (accidentally shared) | LLM 무단 접근 | Key rotation 가능하게 설계 |
| **브라우저 히스토리** | spec 일부 노출 | 무정보 URL (no query params) |

### 8.3 규정 준수

- **GDPR**: 사용자 개인정보 저장 0
- **사내 정보보안 정책**: 기밀 데이터 서버 저장 금지 준수
- **감사 추적**: API 호출 로그만 (스펙/결과 제외)

---

## 9. 확장성 고려사항 (v2 미리보기)

### 9.1 수평 확장

```
Current (v1):
  Vercel edge 1개 instance
  
v2 예상 (고성능):
  ├─ Load balancer
  ├─ /api/llm-proxy instances × 3 (parallel request handling)
  └─ Redis cache (optional, for result deduplication)
```

### 9.2 결과 저장소 (v2)

```
선택사항:
  (a) AWS S3 + pre-signed URLs (external cloud)
  (b) 사내 minio (on-prem)
  (c) PostgreSQL (상태 관리 필요 ↔ 정책)
  
기준:
  - 기밀 보호 (encryption at rest)
  - 감사 로그 (who accessed when)
  - 장기 보존 (장기 분석용)
```

---

## 10. 문서 참조

- **01-prd.md**: 기술 제약 및 가정 섹션
- **04-data-model.md**: 스키마 상세 (Zod)
- **05-features.md**: 알고리즘 공식
- **07-tech-stack.md**: 라이브러리 선택 근거
