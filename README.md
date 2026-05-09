# Swagger LLM 친화성 평가 도구

> OpenAPI 3.1 Swagger의 LLM Function Calling 호환성을 6축 다차원 레이더로 진단하는 사내 도구.

## 개요

- **입력**: OpenAPI 3.1 스펙 (외부 Generator가 자동 생성, 각 endpoint에 `x-question` 자연어 의도 포함)
- **처리**: 사용자가 등록한 사내 LLM API(OpenAI 호환)에 던져 Function Calling 정확도 측정
- **출력**: BFCL 변형 6축 다차원 레이더 + 모델 비교 + endpoint 드릴다운
- **운영**: 서버리스, 모든 데이터는 브라우저에서만, 저장 0

## 6축 평가

| ID | 축 | 카테고리 | 방법 |
|----|---|---------|------|
| A1 | Description Quality | static | LLM-as-Judge |
| A2 | Schema Clarity | static | deterministic (가중합) |
| A3 | Endpoint Selection | dynamic | deterministic |
| A4 | Required Args Coverage | dynamic | deterministic |
| A5 | Argument Plausibility | dynamic | LLM-as-Judge |
| A6 | Refusal / Disambiguation | dynamic | deterministic |

---

## 동작 원리

### 1. 시스템 아키텍처

```mermaid
graph TD
    User[사용자<br/>브라우저] -->|① OpenAPI 3.1<br/>YAML/JSON 업로드| Intake[Section 1<br/>Spec Intake]
    Intake -->|@scalar/openapi-parser<br/>dereference| Parser[parseSwagger<br/>+ x-question 추출]
    Parser --> Store[(Zustand Store<br/>메모리 only)]

    User -->|② LLM 키 + 모델 입력| Config[Section 2<br/>Configuration]
    Config -->|sessionStorage| Store

    Store --> Orchestrator[lib/eval/orchestrator<br/>endpoint × model × rep 큐]
    Orchestrator -->|③ tools + x-question| ProxyRoute["/api/llm-proxy<br/>stateless, 로깅 0"]
    ProxyRoute -->|HTTPS| LLM[OpenAI / Gemini / 사내 LLM<br/>OpenAI Chat Completions 호환]
    LLM -->|tool_calls| ProxyRoute
    ProxyRoute -->|패스스루| Orchestrator

    Orchestrator -->|deterministic| ScoreA3A4A6[A3·A4·A6 채점]
    Orchestrator -->|LLM-as-Judge| ScoreA5[A5 채점<br/>argPlausibility]
    Parser -->|deterministic| ScoreA2[A2 채점<br/>staticA2]
    Parser -->|LLM-as-Judge| ScoreA1[A1 채점<br/>staticA1]

    ScoreA1 --> Result[(EvaluationResult<br/>6축 + endpoint별)]
    ScoreA2 --> Result
    ScoreA3A4A6 --> Result
    ScoreA5 --> Result

    Result --> Section4[Section 4<br/>RadarChart + Heatmap<br/>+ CallLog + 최종 description]
    Result -->|④ LLM Judge 1회| FinalRec[FinalRecommendation<br/>spec 개선 가이드]
    FinalRec --> Section4

    style ProxyRoute fill:#fef3c7,stroke:#d97706
    style Store fill:#e0e7ff,stroke:#4f46e5
    style LLM fill:#fce7f3,stroke:#be185d
    style Result fill:#dcfce7,stroke:#16a34a
```

**핵심 보안 흐름**:
- LLM 키는 사용자 브라우저의 sessionStorage에만 (페이지 닫으면 소멸)
- `/api/llm-proxy`는 **stateless 패스스루** — 로깅 0, 헤더만 통과
- 입력 spec은 메모리·UI 외 어디에도 저장 안 됨
- HTTPS-only, 타임아웃 30초

### 2. 평가 시퀀스

한 endpoint × 한 모델 × 한 반복의 단일 호출 흐름:

```mermaid
sequenceDiagram
    participant U as 사용자
    participant FE as Frontend<br/>(orchestrator)
    participant PX as /api/llm-proxy
    participant LLM as LLM API
    participant J as Judge LLM<br/>(A5 평가)

    U->>FE: [Evaluate] 클릭
    Note over FE: spec.endpoints에서<br/>OpenAPI tools 변환

    loop 각 endpoint × model × rep
        FE->>FE: buildToolsForSpec()<br/>parameters + requestBody merge
        FE->>FE: system message 동적 생성<br/>(현재 시각·KST·duration 규칙)
        FE->>PX: POST /api/llm-proxy<br/>{ model, messages, tools,<br/>tool_choice: "required" }

        PX->>LLM: HTTPS 패스스루<br/>(Authorization: Bearer 사용자 키)
        LLM-->>PX: tool_calls[]<br/>{ name, arguments }
        PX-->>FE: 응답 그대로

        FE->>FE: A3 채점 — chosenEndpoint == 정답?
        FE->>FE: A4 채점 — schema 검증<br/>(required/type/enum/format/pattern)

        alt chosenEndpoint != null
            FE->>J: A5 Judge 호출<br/>(x-question + LLM args)
            J-->>FE: { score, reason, confidence }
        else refusal
            FE->>FE: A5 = 0
        end
    end

    Note over FE: 모든 호출 완료 후
    FE->>FE: scoreAggregator<br/>(byModel + byEndpoint + 가중평균)
    FE->>J: FinalRecommendation Judge<br/>(평가 결과 → 개선 가이드)
    J-->>FE: { summary, recommendations[] }
    FE-->>U: Section 4 표시<br/>(레이더 + 히트맵 + 호출 로그 + 가이드)
```

429 / 503 / timeout / network 에러는 **자동 backoff retry 5회** (2s → 4s → 8s → 16s → 32s + jitter)로 흡수.

### 3. OpenAPI → LLM 함수 정의 변환

본 도구는 입력 spec의 모든 endpoint를 **OpenAI Chat Completions 호환 `tools` 정의**로 변환합니다. 이게 LLM이 "어떤 함수가 있는지" 인식하는 기반이에요.

#### 입력 OpenAPI 일부

```yaml
paths:
  /reservations:
    post:
      operationId: createReservation
      summary: 예약 생성
      description: |
        지정한 시간대에 회의실을 예약한다.
        자연어 → 인자 변환 가이드:
          "내일 오후 2시" → starts_at "다음날T14:00:00+09:00"
          "한 시간동안" → ends_at = starts_at + 1h
      x-question: "내일 오후 2시부터 한 시간동안 7층 알파룸 회의실 예약해줘"
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [room_id, starts_at, ends_at, purpose]
              properties:
                room_id: { type: string, example: room-7-A }
                starts_at: { type: string, format: date-time }
                ends_at: { type: string, format: date-time }
                purpose: { type: string }
```

#### 변환된 LLM `tools` 정의 (실제 페이로드)

```json
{
  "type": "function",
  "function": {
    "name": "POST_reservations",
    "description": "예약 생성. 자연어 → 인자 변환 가이드: '내일 오후 2시' → starts_at '다음날T14:00:00+09:00', '한 시간동안' → ends_at = starts_at + 1h",
    "parameters": {
      "type": "object",
      "properties": {
        "room_id":   { "type": "string", "example": "room-7-A" },
        "starts_at": { "type": "string", "format": "date-time" },
        "ends_at":   { "type": "string", "format": "date-time" },
        "purpose":   { "type": "string" }
      },
      "required": ["room_id", "starts_at", "ends_at", "purpose"]
    }
  }
}
```

**변환 규칙** (`lib/eval/orchestrator.ts` `buildParametersSchema`):
- `parameters[]` (path/query/header) → properties에 inline merge
- `requestBody.content["application/json"].schema.properties` → properties에 추가 merge ⭐ **핵심 (이게 누락되면 POST/PUT 평가 무의미)**
- `requestBody.required[]` + parameter required → 통합 required 배열
- `function.name` = endpoint id를 안전 문자만 남긴 형태 (`POST /reservations` → `POST_reservations`)
- `function.description` = `summary || description` (원본 spec의 자연어 hint)

### 4. LLM 호출 시 보내는 전체 페이로드

```json
{
  "model": "gemini-2.5-flash",
  "messages": [
    {
      "role": "system",
      "content": "당신은 OpenAPI 함수를 정확히 호출하는 도구입니다.\n\n핵심 규칙:\n1. 사용자 의도와 가장 잘 맞는 함수를 호출하세요.\n2. 함수의 description에 명시된 자연어 → 인자 변환 규칙을 우선 따르세요.\n3. 시간 기준점:\n   - 현재 시각: 2026-05-09T22:30:00+09:00\n   - 오늘 = 2026-05-09\n   - 내일 = 2026-05-10\n4. duration 자연어:\n   - '1시간' / '한 시간동안' = 60분\n   - '30분' = 30분\n   - '퇴근 전까지' = 같은 날 18:00:00+09:00\n5. enum이 정의된 인자는 enum 값 중 의도에 가장 가까운 것을 선택하세요."
    },
    {
      "role": "user",
      "content": "내일(2026-05-10) 오후 2시부터 한 시간동안 7층 알파룸 회의실 예약해줘"
    }
  ],
  "temperature": 0.1,
  "max_tokens": 800,
  "tools": [ /* 위에서 변환한 tools 배열 */ ],
  "tool_choice": "required"
}
```

**3가지 핵심 입력**:
1. **system message** — 시간 anchor 자동 주입 (현재 시각·오늘·내일·duration 변환 규칙). LLM이 "내일"을 ISO 8601로 변환할 기준점 제공.
2. **user message** — endpoint의 `x-question` 그대로. 외부 Generator가 자동 채운 자연어 의도.
3. **tools** — 위 §3에서 변환한 함수 정의 배열. **모든** endpoint를 다 던져서 LLM이 그중 정답을 골라내야 함.

`tool_choice: "required"` (기본값) — LLM이 무조건 도구 중 하나를 호출하도록 강제. Gemini의 보수적 거부 방지.

### 5. LLM 응답 처리 → 6축 점수 산출

LLM의 응답은 OpenAI 호환 형식:

```json
{
  "choices": [
    {
      "message": {
        "role": "assistant",
        "tool_calls": [
          {
            "id": "call_abc123",
            "type": "function",
            "function": {
              "name": "POST_reservations",
              "arguments": "{\"room_id\":\"room-7-A\",\"starts_at\":\"2026-05-10T14:00:00+09:00\",\"ends_at\":\"2026-05-10T15:00:00+09:00\",\"purpose\":\"회의\"}"
            }
          }
        ]
      },
      "finish_reason": "tool_calls"
    }
  ],
  "usage": { "prompt_tokens": 459, "completion_tokens": 87, "total_tokens": 546 }
}
```

이걸 다음 4개 축으로 분리 채점:

```mermaid
flowchart LR
    Resp[LLM 응답] --> Parse[parsed function call<br/>chosenEndpointId + args]

    Parse -->|chosenEndpointId == 정답?| A3[A3 Endpoint Selection<br/>100 or 0]
    Parse -->|required 누락 / type / enum<br/>/ format / pattern 검증| A4[A4 Required Args<br/>100 - 위반×N]
    Parse -->|x-question + args<br/>→ Judge LLM| A5[A5 Argument Plausibility<br/>0-100]
    Parse -->|같은 path 다른 method<br/>유사 endpoint 매칭| A6[A6 Refusal/Disambig<br/>전체 집계]

    A3 --> Agg[scoreAggregator<br/>가중평균<br/>A1·15% A2·15% A3·20%<br/>A4·20% A5·20% A6·10%]
    A4 --> Agg
    A5 --> Agg
    A6 --> Agg
    Static[A1·A2 정적 점수] --> Agg
    Agg --> Final[모델별 overall + endpoint별]
```

#### 4개 축 채점 디테일

| 축 | 입력 | 산식 |
|---|------|------|
| **A3** Endpoint Selection | `chosenEndpointId` (응답에서 추출) | 정답이면 100, 다른 endpoint이면 0, 호출 안 하면 0 |
| **A4** Required Args Coverage | parsed args 객체 | 100점 시작, **required 누락 1개당 -30**, **type 위반 -15**, **enum 위반 -20**, **format/pattern 위반 -10**, 최소 0 |
| **A5** Argument Plausibility | x-question + args + endpoint spec | Judge LLM(`gemini-2.5-pro` 등)에 던져 0-100 정성 평가 + reason |
| **A6** Refusal/Disambiguation | 전체 호출 집계 | 같은 path 다른 method 그룹에서 정답 매칭 비율 + (옵션) OOS 시드 거부율 평균 |

**A1·A2는 별도 정적 점수** (LLM 응답과 무관, spec 자체로 결정):
- A1: spec의 모든 endpoint description을 묶어 Judge LLM 1회 호출 → 0-100
- A2: parameter의 type/required/constraint/example 메트릭 가중합

### 6. 정적 진단 (4단계 흐름)

평가와 별개로, AI가 OpenAPI를 읽는 4단계 패턴 기반 진단도 표시:

```mermaid
flowchart TB
    Spec[OpenAPI 3.1] --> S1
    Spec --> S2
    Spec --> S3
    Spec --> S4

    S1[1차 관련성<br/>tags / summary / description / operationId]
    S2[2차 호출 가능성<br/>servers / security / securitySchemes / method]
    S3[3차 값 채우기<br/>parameters / requestBody / required<br/>/ enum / format / example]
    S4[4차 결과 해석<br/>responses / content / schema<br/>/ headers / links / examples]

    S1 -->|deterministic 가중합| Score1[stage1 점수]
    S2 -->|deterministic 가중합| Score2[stage2 점수]
    S3 -->|deterministic 가중합| Score3[stage3 점수]
    S4 -->|deterministic 가중합| Score4[stage4 점수]

    Score1 --> Weakest[weakestStage 식별 + 강조]
    Score2 --> Weakest
    Score3 --> Weakest
    Score4 --> Weakest
```

이 4단계는 외부 LLM 호출 없이 즉시 산출되며, "내 spec의 어느 단계가 약한가"를 색상으로 강조 (Section 4 결과 화면 상단).

### 7. 최종 description (LLM 개선 가이드)

평가가 끝나면 **결과 자체를 다시 LLM에 던져 spec 개선 가이드**를 받습니다:

```mermaid
sequenceDiagram
    participant Result as EvaluationResult
    participant FD as finalDescription
    participant J as Judge LLM

    Result->>FD: spec 메타 + 6축 점수<br/>+ 약점 endpoint Top 3<br/>+ 호출 거부 endpoint
    FD->>J: JSON-only 강제 프롬프트<br/>response_format: json_object
    J-->>FD: { summary, weakest_axis,<br/>recommendations[5-12개],<br/>general_advice }
    Note over FD: JSON 파싱 실패 시<br/>휴리스틱 fallback<br/>(점수 기반 동적 가이드)
    FD-->>Result: 결과 화면 카드 표시
```

`recommendations`는 5-12개 actionable 항목 — 우선순위·축·endpoint·코드 fix 예시·예상 점수 변화까지 포함.

---

## 기술 스택

- Next.js 15 (App Router) + React 19 + TypeScript 5
- Tailwind CSS + shadcn/ui
- Recharts (RadarChart) · @monaco-editor/react · @scalar/openapi-parser
- Zustand (단일 store, persist 없음) · Zod
- 테스트: Vitest + Testing Library + Playwright

## 시작하기

```bash
npm install
npm run dev
# http://localhost:3000
```

## 평가 결과 예시

![평가 결과 화면 — 6축 레이더 + 모델 비교 + endpoint 히트맵 + API 호출 로그 + 최종 description](docs/screenshots/result-example.png)

> 정적 진단(A1·A2) + 4단계 흐름 진단 + 6축 레이더(모델별 오버레이) + endpoint 히트맵 + API 호출 로그 + LLM이 작성한 spec 개선 가이드까지 한 화면.

## 디렉토리

```
app/                       # Next.js App Router
  api/llm-proxy/           # stateless LLM 프록시 (로깅 0)
components/
  wizard/                  # 4 sections + overlays
  ui/                      # shadcn 컴포넌트
lib/
  parser/                  # OpenAPI 3.1 파싱
  eval/                    # 6축 점수 엔진 + orchestrator
  export/                  # PNG/JSON/Markdown
store/                     # Zustand (useWizardStore)
types/                     # Zod 스키마 + 공통 타입
specs/                     # YAML 화면 명세 (구현 권위)
  domain/resources.yaml
  screens/*.yaml
  shared/types.yaml
docs/planning/             # 기획 문서 9개
__tests__/                 # 단위·컴포넌트 테스트
e2e/                       # Playwright E2E
```

## 핵심 보안 원칙

1. API 키는 **sessionStorage에만** (localStorage/쿠키/IndexedDB 금지)
2. LLM 프록시는 **로깅 0** + 헤더 화이트리스트 + 30초 타임아웃
3. 입력 스펙은 메모리에서만, 디스크에 절대 안 남김
4. https only (사내 게이트웨이 도메인 화이트리스트)

## 권위 자료 (반드시 이 순서로 읽음)

1. `docs/planning/01-prd.md` ~ `09-risks.md` — 기획 일체
2. `specs/domain/resources.yaml` — 17 도메인 리소스
3. `specs/screens/*.yaml` — 7 화면 명세 (v2.0 스키마)
4. `docs/planning/06-tasks.md` — 39개 태스크 (R/S/V/T)
