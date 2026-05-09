# EVALUATION COVERAGE — 평가 시스템이 검사하는/안 하는 OpenAPI 필드

**상태**: Active
**최초 작성**: 2026-05-09 (KST)
**관련**: ADR-001~004, `lib/eval/staticA2.ts`, `lib/eval/staticStages.ts`, `lib/eval/orchestrator.ts`, `lib/eval/argPlausibility.ts`, `lib/parser/parseSwagger.ts`
**목적**: 외부 OpenAPI spec을 본 도구로 평가할 때, 어떤 필드가 점수에 영향을 주고 어떤 필드가 무관한지 명세. spec 단순화 또는 보강 우선순위 결정에 사용.

---

## 1. 검사 범위 한눈에

```
┌─────────────────────────────────────────────────────┐
│ A1 Description Quality (LLM-Judge)                  │
│  └─ endpoint summary + description + parameters의   │
│     description을 묶어 LLM에 던짐                    │
│                                                     │
│ A2 Schema Clarity (deterministic)                   │
│  └─ ParameterDescriptor의 type/required/enum/       │
│     pattern/format/example/$ref 메트릭 가중합       │
│                                                     │
│ A3 Endpoint Selection (deterministic)               │
│  └─ LLM의 chosenEndpointId == 정답                  │
│                                                     │
│ A4 Required Args Coverage (deterministic)           │
│  └─ ParameterDescriptor + requestBody.required의    │
│     누락/타입/enum/format/pattern 위반 검사         │
│                                                     │
│ A5 Argument Plausibility (LLM-Judge)                │
│  └─ endpoint spec + xQuestion + LLM args를          │
│     Judge에 던져 0-100 점수                         │
│                                                     │
│ A6 Refusal/Disambiguation (deterministic)           │
│  └─ similar endpoint group(같은 path 다른 method) +│
│     OOS 시드 (v1 미수집)                            │
│                                                     │
│ Stage 1~4 (deterministic, 4단계 흐름 진단)           │
│  └─ tags/summary/description/operationId,           │
│     servers/security/securitySchemes,               │
│     parameters/requestBody required·schema,         │
│     responses 2xx/content/examples/headers/links    │
└─────────────────────────────────────────────────────┘
```

---

## 2. 점수에 영향 있는 필드 (제거하면 점수 ↓)

### 2.1 Info object
| 필드 | 영향 받는 평가 |
|------|-------------|
| `info.title`, `info.version` | (간접) — UI에 표시만, 평가 미반영 |
| `info.description` | LLM Judge 입력 미사용. **사실 직접 영향 없음** (아래 §3 참조) |

> **주의**: `info` 자체는 거의 미평가. spec validation(OpenAPI 3.1)을 통과시키는 정도만.

### 2.2 Endpoint metadata
| 필드 | 영향 |
|------|------|
| `tags` | Stage1 (1/4 가중치) — endpoint별 tag 정의 비율 |
| `summary` | Stage1 + A1 LLM Judge 입력 + A3/A5 LLM 추론 hint |
| `description` | Stage1 + A1 LLM Judge 입력 + A3/A5 LLM 추론 hint |
| `operationId` | Stage1 (1/4 가중치) |
| `x-question` | **모든 동적 평가 입력** (A3/A4/A5) |

### 2.3 Server & security
| 필드 | 영향 |
|------|------|
| `servers[]` 배열 길이 > 0 | Stage2 (30% 가중) |
| `components.securitySchemes` 정의 | Stage2 (20% 가중) |
| `security[]` (global) 또는 operation별 `security` | Stage2 (30% 가중 — 적용 비율) |

### 2.4 Path & method
| 필드 | 영향 |
|------|------|
| `paths.{path}.{method}` 명시 | Stage2 (20% 가중 — 모든 endpoint가 method 명시 = 1.0) |
| HTTP method 종류 (GET/POST/PUT/...) | endpoint id 구성 — A3 매칭에 직결 |

### 2.5 Parameters (path/query/header/cookie + body 펼침)
| 필드 | 영향 |
|------|------|
| `parameters[].name` | A4 검증 + LLM 도구 정의 |
| `parameters[].in` | A4 검증 분류 (path/query/header/body) |
| `parameters[].required` | A2 (30% 가중), A4 (필수 누락 체크), Stage3 |
| `parameters[].schema.type` | A2 (30% 가중), A4 type 검증, LLM 도구 정의 |
| `parameters[].schema.format` | A2 (constraint 일부), A4 format 검증, LLM hint |
| `parameters[].schema.enum` | A2 (constraint), A4 enum 검증, LLM 도구 정의 |
| `parameters[].schema.pattern` | A4 pattern 검증, A2 |
| `parameters[].schema.example` | A2 (10% 가중), LLM 추론 hint |
| `parameters[].description` | Stage3, A1 Judge 입력, A5 Judge 입력 |

### 2.6 RequestBody (POST/PUT/PATCH)
| 필드 | 영향 |
|------|------|
| `requestBody.content.{mime}.schema.properties` | LLM 도구 정의(`buildParametersSchema` merge), A4 검증 |
| `requestBody.content.{mime}.schema.required[]` | A4 필수 누락 체크, LLM 도구 정의 required |
| `requestBody.required` (boolean) | 정보성 — Stage3 점수에 직접 가중치 없음 |

> **참고**: `application/json` 외 MIME(multipart, form-urlencoded 등)은 무시. JSON spec만.

### 2.7 Responses
| 필드 | 영향 |
|------|------|
| `responses["2xx"]` 또는 `"default"` 정의 | Stage4 (40% 가중) |
| `responses[].content.{mime}.schema` | Stage4 (35% 가중 — schema 정의 비율) |
| `responses[].content.{mime}.example` 또는 `examples` | Stage4 (15% 가중) |
| `responses[].headers` 또는 `links` | Stage4 (10% 가중) |
| `responses[].description` (텍스트) | **본문은 미사용** — 존재 여부만 |

### 2.8 Components
| 필드 | 영향 |
|------|------|
| `components.schemas` ($ref 대상) | dereferenced 후 사용 — 각 properties 단위로 평가 |
| `components.responses` ($ref 대상) | dereferenced 후 응답 구조 평가 |
| `components.parameters` ($ref 대상) | dereferenced 후 parameter 단위로 평가 |
| `components.securitySchemes` | Stage2 |

---

## 3. 점수에 영향 0인 필드 (제거 가능 / 단순화 후보)

### 3.1 평가 시스템이 아예 읽지 않음

| 필드 | 위치 | 권장 |
|------|------|------|
| `info.contact` | root | **제거 가능** (운영 환경에선 유지가 표준) |
| `info.license` | root | **제거 가능** (운영 환경 정책에 따라 유지) |
| `info.termsOfService` | root | **제거 가능** |
| `info.summary` (3.1 신규) | root | **제거 가능** |
| `externalDocs` | root / tag / operation 단위 | **제거 가능** |
| `webhooks` (3.1 신규) | root | 미평가 (v1) |
| `callbacks` | operation | 미평가 |
| `tags[].description` | components.tags | Stage1은 endpoint.tags 배열의 **길이**만 봄 |
| `tags[].externalDocs` | components.tags | 안 읽음 |
| `servers[].description` | servers | Stage2는 servers 배열 **길이 > 0**만 |
| `servers[].variables` | servers | 안 읽음 |
| `securitySchemes[].description` | components | Stage2는 securitySchemes 정의 **여부**만 |
| `securitySchemes[].bearerFormat` | components | 안 읽음 (정성적 표준이라 유지 권장) |
| `securitySchemes[].flows` | components (oauth2) | 안 읽음 |
| `responses[].description` (본문 텍스트) | path | Stage4는 2xx 코드 + content + headers/links **존재 여부**만 |
| `link.parameters`, `link.requestBody` 본문 | components.links | Stage4는 links **존재 여부**만 |

### 3.2 정의는 읽지만 우리 산식 가중치 0

| 필드 | 의미 |
|------|------|
| `operationId` | Stage1 (1/4 가중치). **6축 점수에는 영향 없음** — encodeFunctionName이 endpoint id 변환 |
| `parameter.style`, `parameter.explode` | 직렬화 옵션 — 검사 안 함 |
| `parameter.allowEmptyValue`, `parameter.allowReserved` | 검사 안 함 |
| `parameter.deprecated`, `operation.deprecated` | 검사 안 함 |
| `schema.xml`, `schema.discriminator` | 검사 안 함 |
| `schema.readOnly`, `schema.writeOnly`, `schema.nullable` | 검사 안 함 |
| `schema.title` (메타 라벨) | 검사 안 함 |
| `requestBody.description` | 정보성 |
| `requestBody.content.{mime !== application/json}` | 무시 (multipart 등) |
| `requestBody.encoding` | 검사 안 함 |
| `responses[].content.{mime !== application/json}` | 무시 |

### 3.3 동적 평가에 들어가지만 효과 미미

| 필드 | 비고 |
|------|------|
| `info.title`, `info.version` | LLM 도구 정의에 미포함 (도구는 endpoint 단위) |
| `info.description` | LLM Judge 입력 미사용 (staticA1은 endpoint description만 묶음) |
| `info.summary` (3.1) | 동일 |

---

## 4. 외부 spec 평가 전 체크리스트

### 4.1 점수가 너무 낮을 때 — 우선 보강 영역

| 약한 축 | 보강할 필드 |
|---------|------------|
| A1 낮음 | endpoint `summary`/`description` 분량 ↑ + 자연어 → 인자 변환 hint 추가 |
| A2 낮음 | parameter/schema property에 `example`, `enum`, `format`, `pattern`, `$ref` 활용 ↑ |
| A3 낮음 | endpoint `summary`/`description` 명료화, tag로 분류 |
| A4 낮음 | parameter/requestBody의 `required` 정확히 표시 + `type`/`enum` 명시 |
| A5 낮음 | parameter `description`에 의미 제약(단위·범위·기본값) 명시 |
| A6 낮음 | similar endpoint(같은 path 다른 method)의 description 차별화 |
| Stage2 낮음 | `servers`, `securitySchemes`, `security` 정의 |
| Stage4 낮음 | `responses` 2xx + content schema + example + headers/links |

### 4.2 단순화 가능한 영역 (제거 후에도 점수 동일)

```
info:
  title: ...
  version: ...
  description: ...
  # 다음 4개는 제거해도 평가 영향 없음
  ❌ contact: { ... }
  ❌ license: { ... }
  ❌ termsOfService: ...
  ❌ summary: ...   # 3.1 신규

❌ externalDocs: { ... }   # root, tags[], operation 단위 모두

paths:
  /x:
    get:
      operationId: getX
      summary: ...
      description: ...
      ❌ deprecated: false
      tags: [...]
      parameters:
        - name: foo
          in: query
          required: true
          schema: { type: string }
          ❌ style: form
          ❌ explode: true
          ❌ allowEmptyValue: false
          ❌ deprecated: false
      responses:
        "200":
          description: ok
          ❌ headers의 description 본문   # 존재 여부만 봄
          content:
            application/json:
              schema: { ... }
              ❌ encoding: { ... }   # 검사 안 함

components:
  schemas:
    Foo:
      type: object
      properties:
        bar:
          type: string
          ❌ readOnly: true
          ❌ writeOnly: true
          ❌ nullable: false
          ❌ xml: { ... }
          ❌ discriminator: { ... }
      ❌ title: "Foo Schema Title"

tags:
  - name: rooms
    description: ...
    ❌ externalDocs: { url: "...", description: "..." }
```

### 4.3 보존 권장 (평가 영향 0이지만 정성적 가치)

| 필드 | 사유 |
|------|------|
| `info.contact` (운영) | 운영팀 연락처 — 운영 환경 표준 |
| `info.license` (운영) | 법무 측면 |
| `bearerFormat: "JWT"` | OpenAPI 표준 권장 |
| `parameter.deprecated`, `operation.deprecated` | API 라이프사이클 관리 |
| `schema.title`, `schema.description` (메타) | 사람이 읽는 가독성 |
| `responses[].description` 본문 | spec 자체의 가독성 |

---

## 5. 향후 확장 (v2 검토)

다음 항목은 현재 **미평가**이지만 향후 평가 차원에 추가 검토:

| 항목 | 검토 사유 |
|------|----------|
| `webhooks` (3.1) | 비동기 API 평가 |
| `callbacks` | 콜백 패턴의 LLM 친화도 |
| OOS(Out-Of-Spec) 시드 자동 수집 | A6 Refusal 의미 강화 |
| `links` 본문 검증 | LLM이 multi-step 호출 시 link 활용도 |
| `examples` 다양성 | 단순 존재 여부 → 시나리오 다양성 측정 |
| `securitySchemes.flows` 검증 | OAuth 흐름 명확성 |
| `xml`, `discriminator` | XML/polymorphic spec 평가 |

---

## 6. 변경 이력

- 2026-05-09 — 최초 작성. ADR-004 직후 사용자 요청 ("영향 없는 필드 정리")으로 명세화.
