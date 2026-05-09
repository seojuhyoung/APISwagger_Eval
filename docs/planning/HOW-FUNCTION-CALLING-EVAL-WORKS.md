# HOW IT WORKS — OpenAPI Spec을 LLM 함수 호출 평가에 어떻게 사용하는가

**상태**: Active (운영 가이드)
**최초 작성**: 2026-05-09 (KST)
**관련**: `lib/eval/orchestrator.ts` (`buildToolsForSpec`, `buildParametersSchema`), `EVALUATION-COVERAGE.md`, `ADR-003` (requestBody fix), `ADR-004` (system message)
**대상 독자**: 본 도구의 핵심 메커니즘을 이해하려는 개발자 / 평가 결과를 해석하려는 운영자

본 문서는 README의 "동작 원리" 섹션을 더 자세히 풀어 쓴 것입니다. **OpenAPI 입력 → LLM tools 변환 → 호출 → 채점**의 전 과정을 단계별·예시 중심으로 설명합니다.

---

## 0. 비유로 시작

도서관에서 *"책 한 권 추천해줘"*를 LLM에게 부탁한다고 가정하세요.

| 잘못된 접근 | 본 도구의 접근 |
|------------|---------------|
| 도서관 전체 카탈로그 카드(OpenAPI 원본)를 통째로 LLM에게 던짐 | 카탈로그를 **"추천 가능한 메뉴" 형식**(LLM tools)으로 정리해서 줌 |
| LLM이 "이게 뭔 형식이야?" 형식 파악에 추론 낭비 | LLM이 메뉴를 보고 의도에 맞는 책을 즉시 선택 |

**OpenAPI 원본 형식**과 **LLM이 이해하는 함수 형식**은 비슷하지만 **다릅니다**. 변환이 반드시 필요합니다.

---

## 1. 먼저 — Function Calling이 뭔가요?

LLM은 원래 **텍스트만 입출력**합니다. "API를 호출"은 LLM 자체로 불가능.

OpenAI / Anthropic / Gemini가 다음 메커니즘을 만들었어요:

```
[1] 사용자: "내일 7층 회의실 예약해줘"
       │
       ▼
[2] 호스트 앱: LLM에게 메시지 + 사용 가능한 함수 목록(tools) 전달
       │
       ▼
[3] LLM 내부 (블랙박스):
    "음, '예약' 동사가 있네. createReservation 함수가 적합."
    "내일 = 2026-05-10, 7층 회의실 = room-7-A"
       │
       ▼
[4] LLM 응답:
    {
      "tool_calls": [{
        "function": {
          "name": "createReservation",
          "arguments": "{\"room_id\":\"room-7-A\",\"starts_at\":\"...\"}"
        }
      }]
    }
       │
       ▼
[5] 호스트 앱: 이 JSON을 받아 실제 HTTP API 호출 (또는 평가)
```

**[2]번 — "사용 가능한 함수 목록"** 이게 OpenAI Chat Completions API의 `tools` 파라미터입니다.

**본 도구는 [3-4]번의 LLM 추론 능력을 평가**합니다. 즉:
- 어떤 함수를 골랐는가? (A3)
- 인자를 schema에 맞게 채웠는가? (A4)
- 인자 값이 의도에 합리적인가? (A5)
- 거부해야 할 때 거부했는가? (A6)

---

## 2. LLM이 함수를 "본다"는 게 정확히 뭔가요?

OpenAI Chat Completions API의 `tools` 파라미터는 다음 JSON 구조 배열을 받습니다:

```json
[
  {
    "type": "function",
    "function": {
      "name": "함수 이름 (영문, 알파벳/숫자/_만 허용, 64자 이내)",
      "description": "이 함수가 무엇을 하는지 — LLM이 매칭 추론에 사용",
      "parameters": {
        "type": "object",
        "properties": {
          "인자1이름": { "type": "string", "description": "...", "example": "..." },
          "인자2이름": { "type": "integer", "minimum": 1 }
        },
        "required": ["인자1이름"]
      }
    }
  },
  { /* 함수 2 */ },
  { /* 함수 3 */ }
]
```

**LLM은 위 배열을 받아 다음을 인식**:

1. *"내가 호출할 수 있는 함수가 N개 있구나"*
2. 각 함수의 `description`을 보고 *"어떤 의도에 어떤 함수가 맞는가"* 추론
3. `parameters.properties`를 보고 *"이 함수 호출하려면 어떤 값을 채워야 하는가"* 인식
4. `required`를 보고 *"꼭 채워야 하는 인자가 무엇인가"* 인식

→ **함수 정의 자체가 LLM의 "임시 지식"이 됩니다.** 학습 데이터에 없던 도메인이라도, 좋은 description + parameters만 있으면 LLM이 즉석에서 호출 가능.

---

## 3. 그럼 OpenAPI를 그대로 던지면 안 되나요?

**안 됩니다.** OpenAPI와 tools는 형식이 비슷하지만 **다릅니다**.

### OpenAPI 원본 형식

```yaml
paths:
  /reservations:                    # 경로
    post:                           # HTTP 메서드
      operationId: createReservation
      summary: 예약 생성
      description: ...
      parameters: [...]             # path/query/header parameter
      requestBody:                  # body는 별도 필드
        content:
          application/json:
            schema:
              type: object
              required: [room_id, starts_at, ends_at, purpose]
              properties: { ... }
      responses: { 200: ..., 409: ... }   # 응답 형식
```

### LLM tools가 기대하는 형식

```json
{
  "type": "function",
  "function": {
    "name": "createReservation",
    "description": "예약 생성. ...",
    "parameters": {
      "type": "object",
      "required": [...],
      "properties": { ... }      // ← parameters + requestBody 한 곳에 합쳐져야 함
    }
  }
}
```

### 4가지 차이점

| 차이 | OpenAPI | LLM tools |
|------|---------|-----------|
| **함수 식별자** | path + method 조합 (`POST /reservations`) | 단일 `name` 문자열 (`createReservation`) |
| **인자 분산** | path/query/header은 `parameters`, body는 `requestBody`로 **분리** | 모두 `parameters.properties`에 **통합** |
| **응답 정의** | `responses` 객체 (status code별) | **없음** (LLM이 응답 안 받음, 호출만) |
| **HTTP 메타** | `servers`, `security`, MIME 등 | **없음** (호스트 앱 책임) |

→ 직접 던지면 LLM이 path/method를 어떻게 해석할지 모르고, requestBody가 분리된 채라 인자를 못 채웁니다. **변환이 필수**.

---

## 4. 본 도구의 변환 과정 (`buildToolsForSpec`)

`lib/eval/orchestrator.ts`의 `buildToolsForSpec` + `buildParametersSchema`가 다음 5가지 변환을 합니다.

### 변환 ①: 함수 이름 만들기

LLM tools의 `function.name`은 **알파벳/숫자/언더스코어만 허용 (최대 64자)**. OpenAPI의 path는 `/`, `{`, `}` 같은 문자가 들어있으니 변환 필요.

```
OpenAPI:  POST /reservations/{reservation_id}/cancel
          ▼ (안전 문자만 남기고 _ 치환)
tools:    POST_reservations__reservation_id__cancel
```

내부적으로 `__fnIdMap`이 `safeName → originalEndpointId` 매핑을 보관해서, LLM 응답을 받으면 다시 원본 endpoint id로 디코딩.

### 변환 ②: description 통합

LLM은 `function.description`을 보고 사용자 의도와 매칭합니다. OpenAPI의 `summary`(짧은 한 줄) 또는 `description`(긴 본문) 중 우선순위로 사용.

```
OpenAPI:  summary: "예약 생성"
          description: "지정한 시간대에 회의실을 예약한다.
                        자연어 → 인자 변환 가이드:
                          내일 오후 2시 → starts_at '다음날T14:00:00+09:00'
                          한 시간동안 → ends_at = starts_at + 1h"
          ▼ (summary || description)
tools:    description: "예약 생성. 지정한 시간대에 ..."
```

description의 자연어 hint(시간 변환 규칙·회의실 매핑 등)가 LLM 인자 채움에 직결.

### 변환 ③: parameters merge ⭐ 가장 중요

```
OpenAPI:
  parameters: []              ← path/query 0개 (이 endpoint는 모두 body)
  requestBody:
    schema:
      required: [room_id, starts_at, ends_at, purpose]
      properties: {
        room_id, starts_at, ends_at, purpose, attendees, notify
      }
              ▼ (둘을 한 곳에 합침)
tools:
  parameters:
    type: object
    required: [room_id, starts_at, ends_at, purpose]
    properties: {
      room_id, starts_at, ends_at, purpose, attendees, notify
    }
```

**⚠️ 이 merge가 누락되면 POST/PUT/PATCH 평가가 무의미해집니다.**

만일 requestBody를 안 합치면:
```json
"parameters": { "type": "object", "properties": {} }   ← 인자 0개!
```

LLM은 *"이 함수는 인자 없이 부르는 거?"* 혼란 → 거부 또는 임의 호출.

> ADR-003에서 fix한 핵심 버그가 바로 이 부분. 이전에는 endpoint.parameters만 처리하고 requestBody.properties는 누락 → POST 평가 시 LLM이 항상 거부 + A4=100(잘못된 값) 표시.

### 변환 ④: required 배열 통합

```
parameters의 required + requestBody의 required → 단일 배열
```

이름 충돌 시 path/query 우선 (안전한 정책).

### 변환 ⑤: 모든 endpoint를 하나의 배열로

```
spec의 N개 endpoint → tools 배열에 N개 함수 정의
```

본 샘플 spec(meeting-room-rich)은 6 endpoint → tools 배열 길이 6.

`x-question`이 없는 endpoint는 평가 대상에서 제외 (orchestrator의 `endpointsWithQ` 필터).

---

## 5. 실제 LLM 호출 시 보내는 전체 페이로드

위에서 만든 tools 배열을 **매 평가 호출마다** LLM API에 함께 보냅니다:

```http
POST /api/llm-proxy
Content-Type: application/json
Authorization: Bearer <사용자 키 (sessionStorage에서)>
X-Target-Endpoint: https://generativelanguage.googleapis.com/v1beta/openai/chat/completions

{
  "model": "gemini-2.5-flash",
  "messages": [
    {
      "role": "system",
      "content": "당신은 OpenAPI 함수를 정확히 호출하는 도구입니다.\n\n핵심 규칙:\n1. 사용자 의도와 가장 잘 맞는 함수를 호출하세요. 추론 가능하면 반드시 호출하세요.\n2. 함수의 description에 명시된 자연어 → 인자 변환 규칙을 우선 따르세요.\n3. 시간 기준점:\n   - 현재 시각: 2026-05-09T22:30:00+09:00\n   - 오늘 = 2026-05-09\n   - 내일 = 2026-05-10\n4. duration 자연어:\n   - '1시간' / '한 시간동안' = 60분\n   - '30분' = 30분\n   - '퇴근 전까지' = 같은 날 18:00:00+09:00\n5. enum이 정의된 인자는 enum 값 중 의도에 가장 가까운 것을 선택하세요."
    },
    {
      "role": "user",
      "content": "내일(2026-05-10) 오후 2시부터 한 시간동안 7층 알파룸 회의실 예약해줘"
    }
  ],
  "temperature": 0.1,
  "max_tokens": 800,
  "tools": [
    { "type": "function", "function": { "name": "GET_rooms", "description": "회의실 목록 조회 ...", "parameters": {...} } },
    { "type": "function", "function": { "name": "GET_rooms__room_id_", ... } },
    { "type": "function", "function": { "name": "GET_reservations", ... } },
    { "type": "function", "function": { "name": "POST_reservations", ... } },
    { "type": "function", "function": { "name": "POST_reservations__reservation_id__cancel", ... } },
    { "type": "function", "function": { "name": "POST_notifications_test", ... } }
  ],
  "tool_choice": "required"
}
```

### 3가지 핵심 입력

| 입력 | 출처 | 역할 |
|------|------|------|
| **system message** | 동적 생성 (현재 시각 + KST anchor + 변환 규칙) | LLM이 "내일"을 ISO 8601로 변환할 기준점 제공 |
| **user message** | endpoint의 `x-question` | 외부 Generator가 자동 채운 자연어 의도 |
| **tools** | 위 §4에서 변환한 함수 정의 배열 | LLM이 그중 정답을 골라내야 함 |

### `tool_choice` 옵션

| 값 | 동작 | 평가 적합 |
|----|------|----------|
| `auto` | LLM이 호출 여부 자율 결정 | A6 (Refusal) 평가 |
| `required` (디폴트) | 무조건 함수 중 하나 호출 | A3/A4/A5 평가, Gemini 권장 |

> Gemini OpenAI 호환 모드에서 `auto`일 때 함수 호출에 보수적이라 거부 잦음. ADR-004에서 디폴트를 `required`로 변경.

---

## 6. LLM 내부 추론 (블랙박스)

LLM이 위 페이로드를 받으면 다음 추론을 합니다 (모델별로 능력 차이):

```
1. user message 분석:
   "예약" 동사 + "회의실" 명사 + "내일 오후 2시" 시간 표현
   → 의도: 회의실 예약 생성

2. tools 배열 스캔, 각 function의 description 확인:
   - GET_rooms: "회의실 목록 조회" → 부합 X (조회 동사 X)
   - GET_rooms__room_id_: "단일 회의실 상세" → 부합 X
   - GET_reservations: "예약 목록 조회" → 부합 X
   - POST_reservations: "예약 생성" → 부합 ⭐
   - POST_reservations__reservation_id__cancel: "예약 취소" → 부합 X
   - POST_notifications_test: "테스트 알림 전송" → 부합 X

3. POST_reservations 선택 결정.

4. parameters.required = [room_id, starts_at, ends_at, purpose]
   각 인자 채우기:
   - room_id:
       "7층 알파룸"
       → description의 매핑 hint("7층 알파룸 → room-7-A") 따라
       → "room-7-A"
   - starts_at:
       "내일 오후 2시"
       → system message의 "내일 = 2026-05-10" + format date-time
       → "2026-05-10T14:00:00+09:00"
   - ends_at:
       "한 시간동안"
       → system message의 duration 규칙: starts_at + 1h
       → "2026-05-10T15:00:00+09:00"
   - purpose:
       명시 안 됨
       → description의 기본값 정책 "회의" 또는 "협업"
       → "회의"

5. tool_calls 응답 생성:
   {
     "name": "POST_reservations",
     "arguments": "{\"room_id\":\"room-7-A\",\"starts_at\":\"2026-05-10T14:00:00+09:00\",\"ends_at\":\"2026-05-10T15:00:00+09:00\",\"purpose\":\"회의\"}"
   }
```

각 단계의 정확도가 본 도구의 평가 점수가 됩니다.

---

## 7. LLM 응답 처리

호스트 앱(우리 도구)이 받는 응답:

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

본 도구의 처리 흐름:

```
1. tool_calls[0].function.name = "POST_reservations" 추출
2. __fnIdMap에서 디코딩 → "POST /reservations" (원본 endpoint id)
3. tool_calls[0].function.arguments JSON.parse
4. parsed = {
     chosenEndpointId: "POST /reservations",
     arguments: { room_id, starts_at, ends_at, purpose },
     missingRequired: [],
     typeViolations: [],
     matchedExpected: true
   }
```

`buildParsedFunctionCall` (`lib/eval/schemaValidator.ts`)이 검증 + 점수 산출:

| 검증 | 결과 | 차감 |
|------|------|------|
| chosenEndpointId === expectedId? | ✓ | A3 = 100 |
| required 누락? | 없음 | 0 |
| type 위반? | 없음 | 0 |
| enum 위반? | 없음 | 0 |
| format/pattern 위반? | 없음 | 0 |
| → A4 = 100 |

---

## 8. 본 도구의 평가 위치 (요약)

```
┌──────────────────────────────────────────────────┐
│ [호스트 책임 — 본 도구가 수행]                     │
│ ① OpenAPI spec → tools 변환 (buildToolsForSpec)  │
│ ② system message 동적 생성 (시간 anchor)          │
│ ③ tools + messages → LLM 호출                    │
└─────────────────────┬────────────────────────────┘
                      ▼
┌──────────────────────────────────────────────────┐
│ [LLM 내부 추론 — 평가 대상 (블랙박스)]              │
│ ④ user 의도 분석                                  │
│ ⑤ tools 배열에서 함수 선택 → A3                  │
│ ⑥ 함수의 parameters schema 보고 인자 채움 → A4   │
│ ⑦ 인자 값의 의미적 합리성 → A5 (Judge)            │
│ ⑧ 거부/구분 정책 → A6                            │
└─────────────────────┬────────────────────────────┘
                      ▼
┌──────────────────────────────────────────────────┐
│ [호스트 책임 — 본 도구가 수행]                     │
│ ⑨ tool_calls 응답 받음                            │
│ ⑩ chosenEndpointId == 정답? (A3)                 │
│ ⑪ args가 schema 통과? (A4 deterministic)         │
│ ⑫ args 값이 의도에 합리적? (A5 Judge LLM)         │
│ ⑬ 전체 집계 (scoreAggregator)                    │
└──────────────────────────────────────────────────┘
```

### 같은 spec, 다른 모델 → 다른 점수

변환된 tools는 동일하지만 LLM 내부 추론(④~⑧) 능력이 모델마다 다름.

### 같은 모델, 다른 spec → 다른 점수

description이 명확한 spec일수록 LLM이 의도 → 함수 매칭에 강하고(A3), parameters에 example/enum/format이 충실할수록 인자 채우기에 강함(A4/A5).

---

## 9. 한 문장 요약

> **본 도구는 OpenAPI spec을 LLM이 이해하는 "함수 카탈로그(tools)"로 변환해서 LLM에 던져, LLM이 그중 정답 함수를 골라 정답 인자로 채우는지 점수화한다.**

- 변환이 정확하지 않으면 (예: requestBody 누락) 평가 자체가 무의미
- 변환은 정확해도 spec 자체의 description/example이 빈약하면 LLM이 추론 실패
- 그래서 **4단계 정적 진단**(spec 자체 품질) + **6축 동적 점수**(LLM 호출 능력) 둘 다 봅니다

---

## 10. 관련 코드 위치 (구현 권위)

| 파일 | 역할 |
|------|------|
| `lib/eval/orchestrator.ts` `buildToolsForSpec`, `buildParametersSchema` | OpenAPI → tools 변환 |
| `lib/eval/orchestrator.ts` `singleCall` | system message 동적 생성 + LLM 호출 + tool_calls 파싱 |
| `lib/eval/schemaValidator.ts` `buildParsedFunctionCall`, `validateFunctionCallArgs` | 응답 schema 검증 + A4 채점 |
| `lib/eval/endpointSelection.ts` `scoreEndpointSelection` | A3 채점 |
| `lib/eval/argPlausibility.ts` `judgeArgumentPlausibility` | A5 Judge LLM 호출 |
| `lib/eval/refusalScorer.ts` `scoreRefusalAggregate` | A6 채점 |
| `lib/eval/scoreAggregator.ts` `aggregateResult` | 모델별 + endpoint별 가중평균 |
| `lib/eval/staticA1.ts` `computeStaticA1` | A1 정적 Judge LLM 호출 |
| `lib/eval/staticA2.ts` `computeStaticA2` | A2 정적 deterministic 가중합 |
| `lib/eval/staticStages.ts` `computeStages` | 4단계 흐름 진단 |
| `lib/eval/finalDescription.ts` `generateFinalDescription` | 평가 결과 → 개선 가이드 (Judge LLM) |
| `app/api/llm-proxy/route.ts` | stateless 패스스루 (CORS 우회 + 키 보호) |

---

## 11. 변경 이력

- 2026-05-09 — 최초 작성. README "동작 원리" 섹션을 별도 운영 가이드로 분리.
