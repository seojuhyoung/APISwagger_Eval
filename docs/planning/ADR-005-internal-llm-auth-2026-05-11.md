# ADR-005: 사내 LLM 지원 — http endpoint + 비표준 Authorization 헤더

**상태**: Accepted
**일자**: 2026-05-11 (KST)
**관련**: ADR-001~004, `lib/llmClient.ts`, `app/api/llm-proxy/route.ts`, `types/index.ts` (ProviderPreset 확장)
**요약**: ADR-002~004까지는 OpenAI 호환 모드 + Bearer 인증을 전제했으나, 실제 사내 LLM 게이트웨이는 **http endpoint**와 **비표준 Authorization 헤더 형식**(예: `credetial:TICKET-...`)을 사용한다는 사실이 확인되어 이를 반영.

---

## 1. Context (배경)

ADR-004 시점에 Provider 3-옵션을 도입했지만, 다음 두 전제는 모든 provider에 동일 적용:
- endpoint URL은 `https://`만 허용 (Zod refine + proxy validation)
- Authorization 헤더는 `Bearer ${apiKey}` 형식 (`lib/llmClient.ts`)

사용자가 실제 사내 LLM 게이트웨이를 연결하려고 시도한 결과:
- endpoint가 `http://internal-llm.company.local/...` 같은 **사내망 http**
- 인증이 `Bearer ...`가 아닌 `credetial:TICKET-xxxxxx` 같은 **사내 자체 헤더 형식**

이전 코드로는 둘 다 차단됨. 사내 LLM은 본 도구의 **Primary 사용 케이스** (ADR-001부터 정의된 사내 도구 정체성)이므로 반드시 지원 필요.

## 2. Decision

### 2.1 ProviderPreset 인터페이스 확장
```ts
export interface ProviderPreset {
  label: string;
  description: string;
  defaultEndpoint: string;
  suggestedModels: string[];
  modelInputHint?: string;
  // 신규 3개 필드
  authPrefix: string;                      // Authorization 헤더 prefix
  apiKeyHint: string;                      // 입력란 placeholder + 안내
  allowedProtocols: ("https:" | "http:")[]; // endpoint URL 검증
}
```

### 2.2 provider별 정책

| provider | authPrefix | allowedProtocols | apiKeyHint |
|----------|-----------|------------------|------------|
| `openai` | `"Bearer "` | `["https:"]` | `sk-...` |
| `gemini` | `"Bearer "` | `["https:"]` | `AIzaSy...` |
| `internal` | `""` (prefix 없음) | `["https:", "http:"]` | `credetial:TICKET-... 또는 Bearer xxx 등 사내 게이트웨이가 요구하는 헤더 값 전체` |

`internal`의 `authPrefix = ""`는 **사용자가 입력한 키 문자열 전체를 Authorization 헤더 값으로 그대로 사용**한다는 의미. Bearer 자동 추가 없음.

### 2.3 코드 변경 위치
- **`types/index.ts`** — ProviderPreset 확장 + PROVIDER_PRESETS 3개 모두에 신규 필드 채움
- **`types/index.ts`** — `EvaluationConfigSchema.gatewayEndpoint`의 refine을 `https://` only에서 `https://` 또는 `http://`로 완화 (provider별 추가 검증은 UI에서)
- **`lib/llmClient.ts`** — `callLLM` / `callLLMOnce`의 `cfg` 시그니처에 `provider` 추가. Authorization 헤더 생성을 `${preset.authPrefix}${cfg.apiKey}`로 변경
- **`app/api/llm-proxy/route.ts`** — `validateTarget` 완화:
  - `https://` 항상 허용
  - `http://`는 **사내 사설 호스트** (10.x / 192.168.x / 172.16-31.x / localhost / `*.local` / `*.internal` / `*.corp` / `*.intra` / `*.lan`) 또는 `ALLOW_PRIVATE` 환경변수 활성 시만 허용
  - 그 외 `http://` (공인 IP·도메인) 차단 — SSRF 완화
- **`components/wizard/ConfigSection.tsx`**:
  - `validateEndpoint` — provider의 `allowedProtocols` 기반 검증
  - `canProceed` — `https://` only 체크 → `https?://` 통과
  - API 키 입력 영역:
    - Label이 `internal`일 때 `"Authorization 헤더 값"`으로 변경
    - placeholder = `PROVIDER_PRESETS[provider].apiKeyHint`
    - 입력란 폰트를 mono로 (token 가독성)
    - `internal` 선택 시 노란 경고 배너: *"⚠️ 사내 LLM은 Authorization 헤더 값 전체를 입력하세요 (Bearer prefix 자동으로 안 붙음). 예: `credetial:TICKET-xxxxxx`"*

## 3. Consequences

### 긍정
- (+) 사내 LLM이 본 도구의 Primary 사용 케이스이므로 **사용성 회복**
- (+) provider별로 정책이 명시되어 OpenAI·Gemini는 보안 강한 정책(https-only + Bearer) 유지
- (+) Authorization 헤더 형식이 자유로워져, 향후 다른 비표준 인증(`X-Internal-Token`, JWT direct, basic auth 등)도 사용자가 입력 그대로 사용 가능
- (+) proxy의 SSRF 완화 — http는 사내 사설 호스트로 한정. 공인 인터넷의 http는 여전히 차단

### 부정
- (−) `authPrefix = ""` 정책은 사용자에게 **올바른 헤더 값 전체를 입력하라는 부담**. 잘못 입력 시 401/403 받음. UI 경고로 완화하지만 학습 곡선 존재
- (−) provider 검증을 클라이언트 UI(`ConfigSection`)와 서버 proxy(`route.ts`) 두 곳에서 중복 — 일관성 유지 필요. 향후 공통 유틸로 추출 검토
- (−) ADR-001의 "https only" 원칙이 internal에 한해 완화됨. 사내 폐쇄망이라는 ADR-001 전제와 일관되지만, 명시적 예외 기록 필요

### 보안 영향 (변동 없음)
- API 키 sessionStorage 정책 유지
- proxy 로깅 0 유지
- 사내 도메인 외 http 차단 유지

## 4. Alternatives Considered

| 대안 | 채택 안 한 이유 |
|------|----------------|
| A. 모든 provider에 http 허용 | OpenAI/Gemini는 항상 https라 완화 필요 없고, 외부 사용 시 보안 약화 |
| B. authPrefix 대신 사용자가 매번 "Bearer "를 직접 타이핑 | UX 나쁨. OpenAI/Gemini는 흔한 케이스라 자동이 합리적 |
| C. 사내 LLM 전용 별도 provider id (internal_legacy 등) | provider 옵션 폭증. 단일 internal로 흡수 + apiKeyHint로 유연성 확보 |
| D. CORS 우회 없이 클라이언트 직접 fetch | 사내 http endpoint는 mixed content 차단 (브라우저는 https 페이지에서 http fetch 차단). proxy 필요 |
| E. proxy에서 Authorization 자동 변환 (사내 형식 감지 → Bearer로) | 사내 형식이 다양하고 표준 부재. 사용자 명시 입력이 가장 안전 |

## 5. 가정 (Assumptions)

- 사내 LLM 게이트웨이는 **OpenAI Chat Completions 호환 body 형식**을 받는다 (Authorization 헤더 형식만 다름)
- 사내 LLM endpoint는 **사내 사설 IP 또는 사내 도메인**(`.local` 등) — 공인 호스트 아님
- 사내 LLM 응답도 OpenAI 호환 (choices[].message.tool_calls)

이 가정 중 하나라도 깨지면 별도 어댑터 필요. 현재 단계에서는 검증 없이 신뢰.

## 6. 재평가 조건

- 사내 LLM 응답 형식이 OpenAI 호환이 아니라는 보고가 들어오면 → 별도 어댑터 (Anthropic Messages API 같은 분리)
- 사내 LLM 인증이 헤더가 아닌 다른 방법(쿼리 파라미터, 쿠키)을 요구하면 → 인증 정책 객체화
- 두 군데(UI + proxy)의 protocol/host 검증 중복이 부담스러워지면 → 공통 유틸로 추출

## 7. 일관성 검증 (ADR-001~005)

| 항목 | 001 | 002 | 003 | 004 | 005 |
|------|-----|-----|-----|-----|-----|
| 데이터 저장 0 | ✓ | ✓ | ✓ | ✓ | ✓ |
| API 키 sessionStorage | ✓ | ✓ | ✓ | ✓ | ✓ |
| Provider 옵션 | 1 (사내) | 2 | 3 | 3 | 3 |
| endpoint 프로토콜 | https | https | https | https | **provider별** |
| Authorization 형식 | Bearer | Bearer | Bearer | Bearer | **provider별** |
| proxy SSRF 정책 | private 차단 (production) | 동일 | 동일 | 동일 | **http는 사내 호스트만** |

ADR-001의 보안 핵심 원칙(저장 0, 로깅 0, 키 영속 X)은 그대로. 프로토콜과 인증 정책만 provider별로 분리.

---

## 8. 관련 코드 위치

| 파일 | 변경 |
|------|------|
| `types/index.ts` | `ProviderPreset` 확장 (authPrefix/apiKeyHint/allowedProtocols), `EvaluationConfigSchema.gatewayEndpoint` refine 완화 |
| `lib/llmClient.ts` | `callLLM` / `callLLMOnce` 시그니처에 `provider` 추가, Authorization 헤더를 provider 기반으로 생성 |
| `app/api/llm-proxy/route.ts` | `validateTarget` 완화 (http는 사내 사설 호스트만), `PRIVATE_HOST_PATTERNS`에 사내 도메인 패턴 추가 |
| `components/wizard/ConfigSection.tsx` | `validateEndpoint` provider 기반, API 키 라벨/placeholder/경고 배너 |
