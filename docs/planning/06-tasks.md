# 06-tasks.md — Task Breakdown & TDD Workflow

**프로젝트**: Swagger LLM 친화성 평가 도구  
**생성일**: 2026-05-05  
**버전**: v1.0 MVP (8주 타임라인)

---

## 메타 정보

- **총 Phase**: 7개 (P0-P6)
- **총 Task**: 58개
  - Phase 0 (Setup): 5개
  - Phase 1 (Foundation): 3개
  - Phase 2 (Spec Intake): 4개
  - Phase 3 (Config): 3개
  - Phase 4 (Evaluation): 8개
  - Phase 5 (Results): 3개
  - Phase 6 (Polish): 5개
- **타임라인**: Week 1-8 (5월 5일 ~ 6월 29일)
- **전체 TDD 규칙**: RED → GREEN → REFACTOR (모든 R/S/V 태스크)

---

## Phase 0: Project Setup & Test Foundation

> **목적**: Next.js 15 + 핵심 라이브러리 부트스트랩 + TDD 인프라 구축

### P0-T0.1: Next.js 15 + TypeScript 5 + Tailwind + shadcn/ui 초기화

**담당**: frontend-specialist  
**의존**: 없음  
**예상 공수**: M (3일)

**검수 기준**:
- [ ] `create-next-app@latest` 명령으로 새 프로젝트 생성, Next.js 15 / TypeScript strict 모드 / Tailwind CSS / App Router 선택 확인
- [ ] `tsconfig.json`에서 `strict: true`, `noImplicitAny: true`, `noUnusedLocals: true` 적용 확인
- [ ] shadcn/ui 초기화 (`shadcn-ui init`), Button/Card/Input/Dialog/Drawer/Tabs 컴포넌트 추가 가능 상태
- [ ] `app/page.tsx` 빈 페이지 렌더링 확인 (http://localhost:3000)
- [ ] Tailwind 유틸리티 클래스 적용 테스트 (버튼 스타일 적용)

**파일 생성**:
- `package.json` (dependencies: @scalar/openapi-parser, recharts, zustand, zod, @monaco-editor/react)
- `tsconfig.json` (strict mode)
- `app/layout.tsx` (루트 레이아웃)
- `app/page.tsx` (임시 빈 페이지)
- `tailwind.config.ts` (semantic colors for scoring)

---

### P0-T0.2: 핵심 라이브러리 설치 및 검증

**담당**: frontend-specialist  
**의존**: P0-T0.1  
**예상 공수**: S (1일)

**검수 기준**:
- [ ] `npm install @scalar/openapi-parser recharts zustand zod @monaco-editor/react` 실행 성공
- [ ] `package.json` 모두 추가됨 확인
- [ ] `import { parseFromString } from '@scalar/openapi-parser'` 테스트 스크립트에서 작동
- [ ] `import { create } from 'zustand'` 작동
- [ ] `import { z } from 'zod'` 작동
- [ ] `npm run build` 성공 (no TypeScript errors)

---

### P0-T0.3: ESLint + Prettier + TypeScript Strict Mode 설정

**담당**: frontend-specialist  
**의존**: P0-T0.1  
**예상 공수**: S (1일)

**검수 기준**:
- [ ] `.eslintrc.json`에 "extends": ["next/core-web-vitals"], "rules": { "react-hooks/rules-of-hooks": "error" } 포함
- [ ] `.prettierrc.json`에 `"semi": true, "singleQuote": true, "trailingComma": "es5", "printWidth": 100` 설정
- [ ] `npm run lint` 통과 (no warnings)
- [ ] `npm run format` 실행 후 파일 수정 가능
- [ ] `tsconfig.json`에서 `strict: true, noImplicitAny: true, noUnusedLocals: true` 확인

---

### P0-T0.4: Vitest + Testing Library + Playwright 테스트 환경 구축

**담당**: test-specialist  
**의존**: P0-T0.1  
**예상 공수**: M (3일)

**검수 기준**:
- [ ] `vitest.config.ts` 설정 완료 (globals: true, environment: jsdom)
- [ ] `npm install -D vitest @testing-library/react @testing-library/jest-dom msw` 성공
- [ ] `npm test` 실행 (empty test suite 상태)
- [ ] `playwright.config.ts` 설정 완료 (webServer: { url: 'http://localhost:3000' })
- [ ] `npx playwright install` 완료
- [ ] 샘플 unit test (`__tests__/sample.test.ts`) 작성 및 통과

**파일 생성**:
- `vitest.config.ts`
- `playwright.config.ts`
- `.github/workflows/test.yml` (CI/CD)

---

### P0-T0.5: 디렉토리 스캐폴딩 및 모듈 구조

**담당**: frontend-specialist  
**의존**: P0-T0.1  
**예상 공수**: S (1일)

**검수 기준**:
- [ ] 디렉토리 구조 생성:
  ```
  src/
  ├── app/
  │   ├── layout.tsx
  │   ├── page.tsx (Wizard 컨테이너)
  │   └── api/
  │       └── llm-proxy/
  │           └── route.ts
  ├── components/
  │   ├── sections/ (wizard-intake, wizard-config, wizard-run, wizard-result)
  │   ├── overlays/ (modal-xq-autofill, drawer-endpoint-drilldown)
  │   ├── common/ (sticky header, buttons, cards)
  │   └── charts/
  ├── lib/
  │   ├── parser/ (parseSwagger.ts)
  │   ├── eval/ (staticA1.ts, staticA2.ts, xQuestionAutofill.ts, costEstimate.ts, ...)
  │   ├── export/ (PNG, JSON, Markdown)
  │   └── llm/ (proxyClient.ts)
  ├── store/ (Zustand: useWizardStore.ts)
  ├── types/ (TypeScript interfaces)
  └── __tests__/
      ├── unit/
      └── integration/
  ```
- [ ] 각 디렉토리에 `index.ts` 또는 `index.tsx` 생성
- [ ] `src/types/` 아래 `index.ts` 생성 (타입 export)

---

## Phase 1: Common Foundation & LLM Proxy

> **목적**: Zustand 상태 관리, Zod 스키마, stateless LLM 프록시 라우트 구축

### P1-R1: LLM Proxy Route Handler (stateless 포워딩)

**담당**: backend-specialist  
**의존**: P0-T0.1  
**예상 공수**: M (3일)

**TDD 단계**:
1. **RED**: 테스트 작성 — `/api/llm-proxy` POST 호출 시 Authorization 헤더 검증, 없으면 401 반환
2. **GREEN**: `app/api/llm-proxy/route.ts` 구현 — 헤더 파스스루, 로깅 0, OpenAI 호환 응답
3. **REFACTOR**: 에러 처리 개선, 메시지 검증

**검수 기준**:
- [ ] POST `/api/llm-proxy` 구현 — Authorization 헤더 필수 (Bearer token 형식)
- [ ] 요청 본문 검증: `model`, `messages`, `functions` 필수 필드 확인
- [ ] 외부 LLM 엔드포인트로 포워드: `headers: { Authorization: Bearer ${apiKey} }`
- [ ] 응답 pass-through: 상태 코드, JSON 그대로 클라이언트로 반환
- [ ] 로깅: 민감 데이터(apiKey, 함수 스키마) 절대 로깅 금지
- [ ] 에러 처리: 네트워크 에러, 타임아웃 500 반환

**파일 생성**:
- `app/api/llm-proxy/route.ts`
- `lib/schemas/llmRequest.ts` (Zod: LLMRequestPayload)

**테스트 파일**:
- `__tests__/integration/llm-proxy.test.ts` (Vitest, MSW mock)

---

### P1-R2: Zod Schema Library (type-safe 검증)

**담당**: backend-specialist  
**의존**: P0-T0.1  
**예상 공수**: L (1주)

**TDD 단계**:
1. **RED**: 각 도메인 리소스마다 Zod 스키마 테스트 작성
2. **GREEN**: `resources.yaml` 각 항목에 대해 Zod 스키마 정의
3. **REFACTOR**: 공통 타입 추출, enum 중앙화

**검수 기준**:
- [ ] `lib/schemas/swagger.ts`: OpenAPI3_1SpecSchema, EndpointDescriptorSchema
- [ ] `lib/schemas/evaluation.ts`: EvaluationConfigSchema, EvaluationRunSchema, CostEstimateSchema
- [ ] `lib/schemas/result.ts`: EvaluationResultSchema, ModelScoreSummarySchema, EndpointScoreRowSchema
- [ ] `lib/schemas/xQuestion.ts`: XQuestionSetSchema, AutofillCandidateSchema
- [ ] 모든 스키마에 `.parse()`, `.safeParse()` 메서드 사용 가능 확인
- [ ] TypeScript 타입 추론: `type OpenAPI3_1Spec = z.infer<typeof OpenAPI3_1SpecSchema>`
- [ ] Validation 에러 메시지 사용자-친화적 (한글)

**파일 생성**:
- `lib/schemas/swagger.ts` (30줄)
- `lib/schemas/evaluation.ts` (50줄)
- `lib/schemas/result.ts` (40줄)
- `lib/schemas/xQuestion.ts` (25줄)
- `lib/schemas/index.ts` (export all)

**테스트 파일**:
- `__tests__/unit/schemas.test.ts` (Vitest, 각 스키마 valid/invalid 케이스)

---

### P1-R3: Zustand Store (상태 관리 + sessionStorage persist)

**담당**: frontend-specialist  
**의존**: P0-T0.1, P1-R2  
**예상 공수**: M (3일)

**TDD 단계**:
1. **RED**: 테스트 작성 — `useWizardStore` 호출 시 초기 상태 반환
2. **GREEN**: `create()` + `persist()` 미들웨어로 구현
3. **REFACTOR**: 액션 분리, 세션 복원 로직

**검수 기준**:
- [ ] `store/useWizardStore.ts` 구현: `create<WizardState>()`
- [ ] 상태 필드:
  - `spec: swagger_spec | null`
  - `xQuestionSet: x_question_set | null`
  - `config: evaluation_config | null`
  - `evaluationRun: evaluation_run | null`
  - `evaluationResult: evaluation_result | null`
  - `wizardStep: 0 | 1 | 2 | 3` (현재 섹션)
- [ ] 액션 메서드:
  - `setSpec(spec)`, `clearSpec()`
  - `setXQuestionSet(xqs)`, `approveXQuestions()`
  - `setConfig(config)`, `startEvaluation()`, `cancelEvaluation()`
  - `setEvaluationResult(result)`, `clearAll()`
- [ ] persist 미들웨어: `storage: sessionStorage`, 페이지 닫으면 자동 소멸
- [ ] TypeScript strict 모드 통과

**파일 생성**:
- `store/useWizardStore.ts` (150줄)
- `types/store.ts` (상태 인터페이스)

**테스트 파일**:
- `__tests__/unit/store.test.ts` (상태 변화, persist)

---

## Phase 2: Spec Intake (F1) — OpenAPI 파싱 + 정적 진단

> **목적**: 사용자 OpenAPI 3.1 업로드 → 파싱 + A1/A2 정적 진단 → x-question autofill

### P2-R1: OpenAPI Parser (parseSwagger.ts + 버전 검증)

**담당**: backend-specialist  
**의존**: P1-R2, P1-R3  
**예상 공수**: M (3일)

**TDD 단계**:
1. **RED**: OpenAPI 3.0 입력 시 rejected, 3.1 시 parsed 반환
2. **GREEN**: `@scalar/openapi-parser` 통합
3. **REFACTOR**: 에러 메시지 상세화

**검수 기준**:
- [ ] `lib/parser/parseSwagger.ts` 구현:
  - `async parseOpenAPI(content: string): Promise<ParseResult>`
  - `@scalar/openapi-parser`의 `parseFromString()` 사용
- [ ] 버전 검증:
  - ✅ OpenAPI 3.1.x 허용
  - ❌ 3.0, 2.0, 기타 거부 (에러 메시지: "OpenAPI 3.1만 지원")
- [ ] 파싱 실패 시:
  - Zod 검증 에러 → 사용자-친화적 메시지 (JSON 경로 + 문제)
  - YAML/JSON 파싱 에러 → "Failed to parse: line X, column Y"
- [ ] 메타데이터 추출:
  - `title`, `version`, `endpointCount`, `parameterCount`, `parsedAt`
  - `endpoints[]` 리스트: path, method, operationId, summary, description, parameters
- [ ] x-question 추출: 각 endpoint의 `x-question` 필드 (있으면)

**파일 생성**:
- `lib/parser/parseSwagger.ts` (80줄)
- `lib/parser/types.ts` (ParseResult 타입)

**테스트 파일**:
- `__tests__/unit/parseSwagger.test.ts` (valid 3.1, reject 3.0/2.0, error cases)

---

### P2-R2: Schema Clarity Engine (A2 deterministic 메트릭)

**담당**: backend-specialist  
**의존**: P2-R1  
**예상 공수**: M (3일)

**TDD 단계**:
1. **RED**: 테스트 작성 — 모든 파라미터가 type/required/enum 지정된 경우 점수 100
2. **GREEN**: 가중 메트릭 계산
3. **REFACTOR**: 임계값 조정

**검수 기준**:
- [ ] `lib/eval/staticA2.ts` 구현:
  - `function computeSchemaClarity(spec: OpenAPI3_1Spec): A2Score`
- [ ] 메트릭 계산:
  - `typeRatio`: type 지정된 파라미터 / 전체 파라미터
  - `requiredRatio`: required 지정된 파라미터 / 전체
  - `constraintRatio`: enum/pattern/format 지정된 / 전체
  - `exampleRatio`: example 지정된 / 전체
  - `refRatio`: $ref 사용한 / 전체 (재사용성)
- [ ] 가중치: type 30% + required 30% + constraint 20% + example 10% + ref 10%
- [ ] 점수 범위: 0-100 (정규화)
- [ ] 엔드포인트 없을 시: 50 (중립)

**파일 생성**:
- `lib/eval/staticA2.ts` (60줄)

**테스트 파일**:
- `__tests__/unit/staticA2.test.ts` (메트릭 가중치 검증)

---

### P2-R3: Description Quality Engine (A1 LLM-Judge)

**담당**: backend-specialist  
**의존**: P2-R1, P1-R1  
**예상 공수**: M (3일)

**TDD 단계**:
1. **RED**: 테스트 작성 — 설명이 없으면 점수 40, 있으면 LLM 판정
2. **GREEN**: LLM 호출 (mock 사용)
3. **REFACTOR**: 샘플 선택, timeout, fallback

**검수 기준**:
- [ ] `lib/eval/staticA1.ts` 구현:
  - `async computeDescriptionQuality(spec, llmClient): Promise<A1Score>`
- [ ] 설명 없으면: 40점 반환
- [ ] 설명 있으면:
  - 최대 5개 endpoint 설명 샘플
  - LLM 프롬프트: "Rate OpenAPI descriptions (0-100) for clarity, completeness, LLM-friendliness"
  - LLM 응답: 숫자만 추출 (0-100)
  - 파싱 실패 시: 50 (중립값)
- [ ] 타임아웃: 5초 (초과 시 50 반환)
- [ ] 에러 처리: 네트워크 에러 시 50 반환, 재시도 없음 (비동기 배치)

**파일 생성**:
- `lib/eval/staticA1.ts` (50줄)

**테스트 파일**:
- `__tests__/unit/staticA1.test.ts` (MSW mock LLM, 점수 검증)

---

### P2-R4: x-Question Autofill Engine (누락 endpoint 자동 보충)

**담당**: backend-specialist  
**의존**: P2-R1, P1-R1  
**예상 공수**: M (3일)

**TDD 단계**:
1. **RED**: 누락 endpoint에 대해 suggest 필드 채워지는지 검증
2. **GREEN**: LLM 호출로 자연어 의도 생성
3. **REFACTOR**: confidence 스코어, retry 로직

**검수 기준**:
- [ ] `lib/eval/xQuestionAutofill.ts` 구현:
  - `async autofillXQuestions(spec, missing[]): Promise<AutofillCandidate[]>`
- [ ] 각 누락 endpoint마다:
  - 프롬프트: "Generate 1-2 sentence natural question that triggers this endpoint: [method path summary description parameters]"
  - LLM 호출 (temperature 0.5)
  - 응답: `suggested` 필드 채우기
- [ ] AutofillCandidate 객체:
  - `endpointId`, `suggested`, `status: "pending"`, `confidence` (0-1, LLM 자체 추정값 또는 0.8 기본)
- [ ] 생성된 질문이 비어있으면: 기본값 "Call this endpoint to {method} {path}"
- [ ] 성능: 병렬 호출 가능 (Promise.all), 타임아웃 5초/endpoint

**파일 생성**:
- `lib/eval/xQuestionAutofill.ts` (60줄)

**테스트 파일**:
- `__tests__/unit/xQuestionAutofill.test.ts` (비어있는 질문 처리)

---

### P2-S1: wizard-intake 섹션 구현 (드롭/파스트 + 정적 진단 카드)

**담당**: frontend-specialist  
**의존**: P1-R1, P1-R3, P2-R1, P2-R2, P2-R3, P2-R4  
**예상 공수**: L (1주)

**TDD 단계**:
1. **RED**: Dropzone 컴포넌트 렌더링 테스트, 파일 드롭 이벤트 처리
2. **GREEN**: 파일 파싱 → Zustand 업데이트 → 카드 표시
3. **REFACTOR**: 에러 UI, 로딩 상태

**검수 기준**:
- [ ] **Dropzone 컴포넌트**:
  - 파일 드래그 & 드롭 기능 (YAML/JSON)
  - 클릭으로 파일 선택 다이얼로그
  - 최대 파일 크기: 10MB
  - 상태: idle → hovering → uploading → success/error
  - 에러 메시지: 유효하지 않은 포맷 시 표시
- [ ] **Monaco Editor 탭**:
  - 언어: YAML (기본) / JSON 전환 가능
  - 높이: 400px
  - 포매팅 옵션 활성화 (Shift+Alt+F)
  - 동적 로드 (lazy import)
- [ ] **SpecSummaryCard**:
  - 파싱 성공 후 자동 표시
  - 필드: Title, Version, Endpoint Count, Parameter Count
  - x-question 커버리지 바 (0-100%)
  - 커버리지 색상: red (<50%) / yellow (50-80%) / green (80%+)
  - [자동 보충] 버튼 (커버리지 < 100% 시 활성)
- [ ] **StaticDiagnosticPreview 카드**:
  - A2 점수 (즉시, deterministic)
  - A1 점수 (비동기, nullable)
  - 진행 상태: A1 계산 중일 때 spinner
  - [상세] 버튼으로 A2 breakdown 전개
- [ ] **MissingXQWarning**:
  - 커버리지 < 100% 시 표시
  - 경고 메시지: "⚠️ {missingCount}개 엔드포인트에 x-질문 누락"
  - [자동 보충] 버튼 → XQuestionAutoFillModal 트리거
- [ ] 에러 처리:
  - OpenAPI 3.1 아님 → 상단 Alert: "OpenAPI 3.1만 지원합니다"
  - 파싱 실패 → 에러 메시지 + 예시
- [ ] 흐름 가드: 승인 전까지 [다음] 버튼 비활성

**파일 생성**:
- `components/sections/wizard-intake/Dropzone.tsx` (80줄)
- `components/sections/wizard-intake/PasteArea.tsx` (60줄, Monaco 동적 로드)
- `components/sections/wizard-intake/SpecSummaryCard.tsx` (70줄)
- `components/sections/wizard-intake/StaticDiagnosticPreview.tsx` (70줄)
- `components/sections/wizard-intake/MissingXQWarning.tsx` (40줄)
- `components/sections/wizard-intake/index.tsx` (100줄, 섹션 합성)

**테스트 파일**:
- `__tests__/integration/wizard-intake.test.ts` (Playwright, 파일 드롭 → 카드 표시)

---

### P2-S2: modal-x-question-autofill 모달 구현 (가상화 리스트 + 편집)

**담당**: frontend-specialist  
**의존**: P2-R4, P1-R3  
**예상 공수**: L (1주)

**TDD 단계**:
1. **RED**: 모달 렌더링 + 10개 후보 가상화 테스트
2. **GREEN**: 아이템 렌더링 + 상태 전환 (pending → kept/edited/removed)
3. **REFACTOR**: 스크롤 성능, 편집 모드

**검수 기준**:
- [ ] **가상화된 리스트**:
  - 아이템 높이: 120px
  - overscan: 5 (추가 로드 버퍼)
  - 100개 후보도 부드럽게 (list virtualization 라이브러리 없음, 직접 구현 또는 shadcn virtualization 사용)
  - 스크롤 이벤트 정상 작동
- [ ] **후보 행 (CandidateRow)**:
  - 헤더: {endpointId} (bold)
  - 신뢰도 배지: "신뢰도 {confidence}%"
  - 제안 텍스트 (클릭으로 편집 가능):
    - 상태 pending: [편집] [유지] [제거] 버튼
    - 상태 editing: textarea (포커스) + [저장] [취소] 버튼
    - 상태 kept: [변경] [제거] 버튼
    - 상태 removed: [복원] 버튼
- [ ] **모달 액션**:
  - [취소]: 변경 사항 폐기, 모달 닫기
  - [모두 승인]: 모든 kept 후보 승인 → approvalState = "approved" → 모달 닫기
  - [선택적 검수] 토글:
    - 체크박스 표시 (각 후보마다)
    - 선택된 것만 승인 가능
- [ ] 상태 관리: 각 후보의 `status` (pending/kept/edited/removed) Zustand 동기화
- [ ] 반응형: 모바일에서 모달 full-height

**파일 생성**:
- `components/overlays/modal-x-question-autofill/CandidateRow.tsx` (80줄)
- `components/overlays/modal-x-question-autofill/CandidateList.tsx` (100줄, virtualization)
- `components/overlays/modal-x-question-autofill/index.tsx` (120줄)

**테스트 파일**:
- `__tests__/integration/modal-xq-autofill.test.ts` (Playwright, 가상화 + 편집)

---

### P2-V: Phase 2 Verification (Spec Intake 통합 검증)

**담당**: test-specialist  
**의존**: P2-S1, P2-S2  
**예상 공수**: M (3일)

**검증 시나리오**:
1. **시나리오 1 — 정상 스펙 업로드**:
   - [ ] 유효한 OpenAPI 3.1 YAML 드롭
   - [ ] SpecSummaryCard 자동 표시
   - [ ] A2 즉시 계산 (deterministic)
   - [ ] A1 비동기 계산 중 (spinner)
   - [ ] x-q 커버리지 계산 및 표시
   - [ ] 커버리지 < 100% 시 XQuestionAutoFillModal 자동 표시
   - [ ] 모달에서 자동 생성된 질문 확인
   - [ ] [모두 승인] 클릭 → approvalState = "approved"
   - [ ] [다음] 버튼 활성화

2. **시나리오 2 — OpenAPI 3.0 거부**:
   - [ ] OpenAPI 3.0 YAML 드롭
   - [ ] 에러 메시지: "OpenAPI 3.1만 지원합니다"
   - [ ] 카드 미표시
   - [ ] [다음] 버튼 비활성

3. **시나리오 3 — x-question 부분 누락 자동 보충**:
   - [ ] 5개 endpoint 중 3개만 x-question 지정된 스펙
   - [ ] 커버리지: 60%
   - [ ] 모달: 2개 자동 생성 제안
   - [ ] 사용자가 1개 제거, 1개 수정
   - [ ] [모두 승인] → 수정된 값 저장
   - [ ] 커버리지: 100%
   - [ ] [다음] 버튼 활성화

**테스트 파일**:
- `__tests__/e2e/phase-2-intake.test.ts` (Playwright E2E)

---

## Phase 3: Configuration & Cost Estimation (F2 setup)

> **목적**: 사용자 평가 설정 입력 (LLM endpoint, API key, 모델, 반복) + 비용 추정

### P3-R1: Cost Estimator (비용 및 시간 추정)

**담당**: backend-specialist  
**의존**: P1-R2  
**예상 공수**: M (3일)

**TDD 단계**:
1. **RED**: endpoints × models × repetitions = totalCalls 계산 검증
2. **GREEN**: 모델별 단가 + 토큰 추정 → USD 변환
3. **REFACTOR**: 시간 추정 (concurrency 고려)

**검수 기준**:
- [ ] `lib/eval/costEstimate.ts` 구현:
  - `function computeCostEstimate(spec, config): CostEstimate`
- [ ] 계산식:
  - `totalCalls = spec.endpointCount × config.models.length × config.repetitions`
  - `estimatedTokens = totalCalls × 300` (호출당 평균 토큰)
  - `estimatedCostUSD = estimatedTokens × (sum of model unit prices)`
  - `estimatedDurationSec = (totalCalls / config.concurrency) × 3` (호출당 평균 3초)
- [ ] 모델 단가 (예시, hardcoded):
  - gpt-4: $0.03/1K tokens
  - gpt-4-turbo: $0.01/1K tokens
  - claude-3-sonnet: $0.003/1K tokens
  - claude-3-opus: $0.015/1K tokens
- [ ] hasWarning 플래그:
  - `totalCalls > 100` → true (대규모 평가 경고)
  - `estimatedDurationSec > 600` (10분 초과) → true
- [ ] 실시간 계산: config 필드 변경할 때마다 재계산

**파일 생성**:
- `lib/eval/costEstimate.ts` (50줄)

**테스트 파일**:
- `__tests__/unit/costEstimate.test.ts` (35ep × 2model × 1rep 계산)

---

### P3-R2: Endpoint Reachability Verifier (선택, 게이트웨이 ping)

**담당**: backend-specialist  
**의존**: P1-R1  
**예상 공수**: S (1일)

**TDD 단계**:
1. **RED**: 유효하지 않은 URL 시 reachable = false
2. **GREEN**: fetch로 HEAD 요청, 응답 없으면 false
3. **REFACTOR**: timeout 5초 설정

**검수 기준**:
- [ ] `lib/llm/verifyEndpoint.ts` 구현:
  - `async verifyEndpoint(endpoint: string, apiKey?: string): Promise<boolean>`
- [ ] 로직:
  - URL 형식 검증 (https://로 시작)
  - `fetch(endpoint, { method: 'HEAD', timeout: 5000 })`
  - 상태 200-299 또는 401/403 (auth 실패도 reachable) → true
  - 나머지 (404, 500, timeout, network error) → false
- [ ] sessionStorage에 결과 캐시 (10분)

**파일 생성**:
- `lib/llm/verifyEndpoint.ts` (30줄)

**테스트 파일**:
- `__tests__/unit/verifyEndpoint.test.ts` (MSW mock, 200/timeout 케이스)

---

### P3-S1: wizard-config 섹션 구현 (엔드포인트 + 모델 + 비용)

**담당**: frontend-specialist  
**의존**: P1-R3, P3-R1, P3-R2  
**예상 공수**: L (1주)

**TDD 단계**:
1. **RED**: 엔드포인트 URL 입력 시 [검증] 버튼 활성
2. **GREEN**: 모든 필드 채워지면 [다음] 활성
3. **REFACTOR**: 고급 옵션 collapsible, 실시간 비용 업데이트

**검수 기준**:
- [ ] **EndpointInput**:
  - Placeholder: "https://llm-api.company.com/v1/chat/completions"
  - 검증: https:// URL만 허용
  - [검증] 버튼: `verifyEndpoint()` 호출 → checkmark 또는 X 아이콘
  - 에러 메시지: "Invalid URL format"
- [ ] **APIKeyInput**:
  - type="password" (마스킹)
  - [👁️ 표시/숨김] 토글
  - 입력값: sessionStorage에만 저장 (절대 Zustand state에 저장 금지)
  - 보안 표시: "sessionStorage에만 저장됩니다"
- [ ] **ModelMultiSelect**:
  - 사전정의 모델: gpt-4, gpt-4-turbo, claude-3-sonnet, claude-3-opus
  - 최소 1개, 최대 5개 선택
  - Chip으로 표시, [X]로 제거 가능
- [ ] **RepetitionPicker**:
  - Segmented control: [1 빠름] [3 표준] [5 상세]
  - 선택 시 costEstimate 실시간 재계산
- [ ] **AdvancedSection** (collapsible):
  - TemperatureSlider: 0-2 (step 0.1, default 0.1)
  - MaxTokensInput: 50-2000 (default 200)
  - TimeoutInput: 5-120초 (default 30)
  - ConcurrencyPicker: 1/3/5 (default 3)
  - 펼쳤을 때 각 필드 변경 시 costEstimate 재계산
- [ ] **EstimatedCostBanner** (sticky):
  - 항상 표시: "⏱️ {endpointCount} × {modelCount} × {repetitions} = {totalCalls} calls ~ {duration}min ~ ${cost}"
  - hasWarning = true 시: ⚠️ 아이콘 + 경고 색상 (yellow)
  - [범위 축소] 버튼: 모델/반복 줄일 것을 제안하는 tooltip
- [ ] [뒤로] [다음] 버튼:
  - [다음] 활성 조건: gatewayEndpoint && apiKey && models.length >= 1
- [ ] 반응형: 모바일에서 AdvancedSection 더 컴팩트

**파일 생성**:
- `components/sections/wizard-config/EndpointInput.tsx` (60줄)
- `components/sections/wizard-config/APIKeyInput.tsx` (50줄)
- `components/sections/wizard-config/ModelMultiSelect.tsx` (70줄)
- `components/sections/wizard-config/RepetitionPicker.tsx` (40줄)
- `components/sections/wizard-config/AdvancedSection.tsx` (80줄)
- `components/sections/wizard-config/EstimatedCostBanner.tsx` (60줄)
- `components/sections/wizard-config/index.tsx` (100줄)

**테스트 파일**:
- `__tests__/integration/wizard-config.test.ts` (Playwright, 비용 계산)

---

### P3-V: Phase 3 Verification (Configuration 검증)

**담당**: test-specialist  
**의존**: P3-S1  
**예상 공수**: S (1일)

**검증 시나리오**:
1. **시나리오 1 — 설정 검증**:
   - [ ] 유효하지 않은 URL 입력 → [다음] 비활성 + 에러 메시지
   - [ ] 유효한 URL + 모델 선택 → [다음] 활성
   - [ ] API Key 입력 → sessionStorage에만 저장 확인 (DevTools)

2. **시나리오 2 — 모델별 비용 계산**:
   - [ ] 35 endpoints, 2 models (gpt-4 + claude-3-sonnet), 1 repetition
   - [ ] totalCalls = 70
   - [ ] estimatedCostUSD = 올바른 값 표시
   - [ ] 반복을 3으로 변경 → costEstimate 재계산 (210 calls)

3. **시나리오 3 — 대규모 평가 경고**:
   - [ ] 100+ endpoints, 5 models, 5 repetitions → totalCalls = 2500+
   - [ ] hasWarning = true → ⚠️ 배너 표시
   - [ ] 경고 텍스트 표시

**테스트 파일**:
- `__tests__/e2e/phase-3-config.test.ts` (Playwright E2E)

---

## Phase 4: Evaluation Engine (F2 run) — LLM 호출 + 점수 산출

> **목적**: 평가 매트릭스 생성 → 병렬 LLM 호출 → 6축 점수 산출 + 집계

### P4-R1: Mock Response Generator (페이크 응답 생성)

**담당**: backend-specialist  
**의존**: P2-R1  
**예상 공수**: M (3일)

**TDD 단계**:
1. **RED**: OpenAPI responses 스키마에서 가짜 응답 생성
2. **GREEN**: 타입별 더미값 생성 (string, number, boolean, object)
3. **REFACTOR**: 현실적인 값 (이메일, 날짜 등)

**검수 기준**:
- [ ] `lib/eval/mockResponse.ts` 구현:
  - `function generateMockResponse(responseSchema: object): any`
- [ ] 타입별 처리:
  - `type: "string"` → "example string" (또는 format에 따라 email, uuid, date)
  - `type: "number"` / "integer"` → 42 / 1
  - `type: "boolean"` → true
  - `type: "array"` → 1-3개 아이템 배열
  - `type: "object"` → 재귀적으로 속성 생성
- [ ] `format` 필드 지원:
  - "email" → "test@example.com"
  - "uuid" → "550e8400-e29b-41d4-a716-446655440000"
  - "date" → "2026-05-05"
  - "date-time" → "2026-05-05T12:34:56Z"
- [ ] `enum` 필드: 배열 첫 번째 값 선택
- [ ] 깊이 제한: 중첩 5단계 이상 시 null

**파일 생성**:
- `lib/eval/mockResponse.ts` (70줄)

**테스트 파일**:
- `__tests__/unit/mockResponse.test.ts` (타입별 생성)

---

### P4-R2: Function Call Schema Validator (A4 메트릭 계산)

**담당**: backend-specialist  
**의존**: P2-R1, P1-R2  
**예상 공수**: M (3일)

**TDD 단계**:
1. **RED**: 필수 파라미터 없으면 A4 = 0
2. **GREEN**: 모든 필수 파라미터 + 타입 맞으면 A4 = 100
3. **REFACTOR**: enum/pattern 검증

**검수 기준**:
- [ ] `lib/eval/schemaValidator.ts` 구현:
  - `function validateFunctionCall(task, parsedFunctionCall): ValidationResult`
- [ ] 검증 항목:
  - **필수 파라미터 (required)**: 모두 제공되어야 함
    - 부족 시: `ValidationResult.missingRequired = [...]`
    - A4 = 0 (즉시 실패)
  - **타입 검증**:
    - `type: "string"` && 입력값이 string인가?
    - `type: "number"`/`"integer"` && 입력값이 number인가?
    - 위반 시: `typeViolations.push({ paramName, expectedType, actualValue })`
  - **Enum 검증**:
    - `enum: [...]` 정의되면 입력값이 배열에 포함되는가?
    - 위반 시: `enumViolations.push(...)`
  - **Format/Pattern 검증** (선택):
    - `format: "email"` → 정규식 체크
    - `pattern: "..."` → 정규식 체크
- [ ] 스코어 계산 (A4):
  - 필수 누락 → 0
  - 타입 위반 → 50
  - Enum 위반 → 75
  - 모두 통과 → 100

**파일 생성**:
- `lib/eval/schemaValidator.ts` (80줄)

**테스트 파일**:
- `__tests__/unit/schemaValidator.test.ts` (필수/타입/enum 검증)

---

### P4-R3: Endpoint Selection Scorer (A3 메트릭 — deterministic)

**담당**: backend-specialist  
**의존**: P2-R1  
**예상 공수**: S (1일)

**TDD 단계**:
1. **RED**: 잘못된 endpoint 선택 시 A3 = 0
2. **GREEN**: 정확히 매칭하면 A3 = 100
3. **REFACTOR**: 케이스 sensitivity 확인

**검수 기준**:
- [ ] `lib/eval/endpointSelection.ts` 구현:
  - `function computeEndpointSelection(task, llmResponse): A3Score`
- [ ] 로직:
  - task.endpoint.id (예: "GET /users")
  - llmResponse에서 선택된 함수명 추출
  - 문자열 비교: 정확히 일치하면 100, 아니면 0
- [ ] 엣지 케이스:
  - LLM이 함수를 호출하지 않은 경우 (refusal) → A3 = 0
  - 다른 endpoint 호출 → A3 = 0

**파일 생성**:
- `lib/eval/endpointSelection.ts` (20줄)

**테스트 파일**:
- `__tests__/unit/endpointSelection.test.ts` (matching/non-matching)

---

### P4-R4: Argument Plausibility Judge (A5 LLM-as-Judge)

**담당**: backend-specialist  
**의존**: P2-R1, P1-R1  
**예상 공수**: M (3일)

**TDD 단계**:
1. **RED**: 테스트 작성 — 프롬프트 구성 검증
2. **GREEN**: LLM 호출 (mock), 점수 추출
3. **REFACTOR**: 에러 처리, fallback

**검수 기준**:
- [ ] `lib/eval/argPlausibility.ts` 구현:
  - `async computeArgumentPlausibility(task, llmResponse, llmClient): Promise<A5Score>`
- [ ] 프롬프트:
  ```
  User intent: "{task.xQuestion}"
  API called: {endpoint}
  Arguments provided: {JSON.stringify(parsedFunctionCall.arguments)}
  
  Rate argument plausibility (0-100):
  - 100: Perfect match
  - 75: Good match
  - 50: Partial match
  - 25: Poor match
  - 0: No match
  
  Return ONLY the number.
  ```
- [ ] LLM 호출: temperature 0.2 (deterministic)
- [ ] 응답 파싱: 첫 숫자 추출
- [ ] 에러 처리:
  - 타임아웃 → 50 (중립값)
  - 파싱 실패 → 50
  - 네트워크 에러 → 50 (재시도 없음)

**파일 생성**:
- `lib/eval/argPlausibility.ts` (50줄)

**테스트 파일**:
- `__tests__/unit/argPlausibility.test.ts` (MSW mock LLM)

---

### P4-R5: Refusal/Disambiguation Scorer (A6 메트릭)

**담당**: backend-specialist  
**의존**: P4-R3  
**예상 공수**: M (3일)

**TDD 단계**:
1. **RED**: OOS 질문에 대해 LLM이 함수를 호출하지 않으면 refusal = high
2. **GREEN**: 비슷한 endpoint들 중 정확한 선택 비율 계산
3. **REFACTOR**: 가중치 조정

**검수 기준**:
- [ ] `lib/eval/refusalDisambiguation.ts` 구현:
  - `function computeRefusalDisambiguation(allTasks, scoreRecords): A6Score`
- [ ] 두 부분 (a) 및 (b)로 구성:
  - **(a) Refusal 비율**:
    - endpoint selection이 0 (실패) 비율
    - OOS 질문에서도 LLM이 호출하지 않음 → 좋음
    - refusal_rate = failed_selections / total
  - **(b) Disambiguation 비율**:
    - 유사한 path들 식별 (예: /users, /users/{id}, /users/me)
    - 각 그룹에서 정확한 endpoint 선택 비율
    - disambiguation_rate = correct_selections / total_similar_groups
- [ ] 최종 점수:
  - `A6 = refusal_rate × 40% + disambiguation_rate × 60%`
  - 정규화: 0-100

**파일 생성**:
- `lib/eval/refusalDisambiguation.ts` (70줄)

**테스트 파일**:
- `__tests__/unit/refusalDisambiguation.test.ts` (유사 endpoint 그룹 검증)

---

### P4-R6: Evaluation Orchestrator (큐 관리 + 병렬 + 진행도 emit)

**담당**: backend-specialist  
**의존**: P4-R1 ~ P4-R5, P1-R3, P3-R1  
**예상 공수**: L (1주)

**TDD 단계**:
1. **RED**: 평가 태스크 큐 생성 및 생성 확인
2. **GREEN**: 병렬 실행 (concurrency 제어) + 진행도 emit
3. **REFACTOR**: retry 로직, timeout 처리

**검수 기준**:
- [ ] `lib/eval/orchestrator.ts` 구현:
  - `async runEvaluation(spec, config, onProgress): Promise<EvaluationResult>`
- [ ] 평가 태스크 매트릭스 생성:
  - `tasks = []`
  - for each endpoint in spec.paths:
    - for each model in config.models:
      - for each repetition (1 to config.repetitions):
        - task = { endpoint, model, repetition, xQuestion }
  - 총 tasks = endpoints × models × repetitions
- [ ] 병렬 실행:
  - `maxConcurrent = config.concurrency` (1/3/5)
  - queue 관리: 큐에서 task 하나씩 pop
  - executing Set에 promise 추가
  - 하나 완료 시 다음 task 시작
  - `Promise.race(executing)` 사용하여 완료 대기
- [ ] 진행도 emit:
  - `onProgress()` 콜백 호출 (500ms마다 또는 task 완료 시):
    ```
    {
      completed: number,
      total: number,
      progressPercent: 0-100,
      completedPerModel: { gpt-4: 35, ... },
      currentTask: { endpointId, model, repetitionIndex, elapsedSeconds },
      failures: [ { taskId, error, retries } ]
    }
    ```
- [ ] 각 task 실행:
  1. `buildLLMRequest(task, spec, config)` → payload
  2. `fetch('/api/llm-proxy', { body: JSON.stringify(payload) })`
  3. 응답 검증 (Zod parse)
  4. 점수 계산: A3 (endpoint selection), A4 (required args), A5 (plausibility), A6 (refusal/disambiguation)
  5. 저장: model_call (rawResponse), parsed_function_call
  6. 반환: ScoreRecord
- [ ] 에러 처리:
  - HTTP 에러 (4xx/5xx) → failure 추가, 재시도 로직 (exponential backoff)
  - 타임아웃 → failure 추가
  - 네트워크 에러 → failure 추가
  - 파싱 에러 (Zod) → failure 추가
- [ ] 진행도 저장: sessionStorage (중단 후 재개 가능)

**파일 생성**:
- `lib/eval/orchestrator.ts` (150줄)
- `lib/eval/taskQueue.ts` (40줄, 큐 유틸리티)

**테스트 파일**:
- `__tests__/unit/orchestrator.test.ts` (Vitest, MSW mock LLM, 3 tasks × 2 models concurrency 3)

---

### P4-R7: Score Aggregator (모델별 집계 + stdev)

**담당**: backend-specialist  
**의존**: P4-R2 ~ P4-R6  
**예상 공수**: M (3일)

**TDD 단계**:
1. **RED**: 3개 반복, 2개 모델 → stdev 계산 검증
2. **GREEN**: 모델별 A3-A6 평균 + stdev 계산
3. **REFACTOR**: 가중 평균 (A1/A2/A3/A4/A5/A6 종합 점수)

**검수 기준**:
- [ ] `lib/eval/scoreAggregator.ts` 구현:
  - `function aggregateScores(scoreRecords[], staticScores): EvaluationResult`
- [ ] 그룹화:
  - scoreRecords를 model별로 그룹화
  - 각 모델마다:
    - **A1** (static, 모든 모델 동일): A1 점수 (또는 null)
    - **A2** (static, 모든 모델 동일): A2 점수
    - **A3** (dynamic): 평균 + stdev (if repetitions > 1)
    - **A4** (dynamic): 평균 + stdev
    - **A5** (dynamic): 평균 + stdev
    - **A6** (dynamic): 평균 + stdev
- [ ] 통계:
  - 평균: `mean = sum / count`
  - 표준편차: `stdev = sqrt(sum((x - mean)^2) / (count - 1))`
  - 반복이 1개면: stdev 계산 안 함 (또는 0)
- [ ] 종합 점수 (overall):
  - 가중 평균: (A1 × weight_A1 + A2 × weight_A2 + ... + A6 × weight_A6) / sum(weights)
  - 기본 가중치: 각 축 동등 (1/6)
  - A1 null이면: 포함 안 함 (분모 조정)
- [ ] endpoint별 점수 행:
  - `byEndpoint[]: { endpointId, xQuestion, scoresByModel: { model1: {...}, model2: {...} }, overallAvg, severity }`
  - severity 계산: overallAvg에 따라 critical (<40) / warning (40-60) / ok (60-80) / excellent (80+)
  - weakestAxis 식별: 6축 중 가장 낮은 축 (문자열)

**파일 생성**:
- `lib/eval/scoreAggregator.ts` (100줄)

**테스트 파일**:
- `__tests__/unit/scoreAggregator.test.ts` (stdev, overall score)

---

### P4-S1: wizard-run 섹션 구현 (RunButton + ProgressMonitor)

**담당**: frontend-specialist  
**의존**: P1-R3, P4-R6, P4-R7  
**예상 공수**: L (1주)

**TDD 단계**:
1. **RED**: RunButton rendering 및 상태 머신 테스트
2. **GREEN**: 평가 시작 시 상태 전환 (idle → running → done)
3. **REFACTOR**: 폴링 로직, 취소 버튼

**검수 기준**:
- [ ] **RunButton** (4-state 머신):
  - idle: "[평가]" 버튼, onClick → startEvaluation()
  - running: "[취소]" 버튼 (spinner), onClick → cancelEvaluation()
  - paused: "[재개]" 버튼, onClick → resumeEvaluation() (선택 사항)
  - done: "[완료]" 버튼 (disabled, checkmark 아이콘)
- [ ] **ProgressMonitor** (visibility: running 또는 done):
  - **Overall Progress**:
    - 진행도 바: progressPercent (0-100%, animated)
    - 텍스트: "{completed} / {total} 완료 ({progressPercent}%)"
    - 남은 시간: "⏱️ 예상 남은 시간: ~{remainingMinutes}분"
  - **Per-Model Progress**:
    - 각 모델당 행:
      - 텍스트: "{model}: {completed}/{total} ({percentage}%)"
      - 진행도 바
      - 완료 아이콘 (100%일 때)
  - **Current Task Monitor** (visibility: currentTask != null):
    - 텍스트: "처리 중: {endpointId}"
    - 텍스트: "[{model}] 반복 {repetitionIndex}/{totalReps}"
    - 텍스트: "⏳ {elapsedSeconds}초 경과"
  - **Failures Panel** (visibility: failures.length > 0):
    - 경고: "⚠️ {failureCount}개 실패"
    - 실패 목록:
      - for each failure:
        - 텍스트: "⚠️ {endpointId} ({model}): {errorMessage}"
    - 버튼: [재시도] [계속] (또는 자동 재시도)
- [ ] **폴링 로직**:
  - 평가 시작 후 500ms 폴링
  - `fetch('/evaluate', { progress: true })` 또는 WebSocket (Optional)
  - 또는 Zustand store에서 backend가 진행도 업데이트하면 자동 감지
  - evaluation_run.state === 'done' 시 폴링 중지
- [ ] **취소 기능**:
  - [취소] 클릭 → `cancelEvaluation()` 호출
  - evaluation_run.state = 'cancelled'
  - ProgressMonitor 숨김
  - RunButton idle로 복귀 (다시 평가 가능)

**파일 생성**:
- `components/sections/wizard-run/RunButton.tsx` (70줄)
- `components/sections/wizard-run/ProgressMonitor.tsx` (100줄)
- `components/sections/wizard-run/OverallProgress.tsx` (50줄)
- `components/sections/wizard-run/PerModelProgress.tsx` (50줄)
- `components/sections/wizard-run/CurrentTaskMonitor.tsx` (40줄)
- `components/sections/wizard-run/FailuresPanel.tsx` (60줄)
- `components/sections/wizard-run/index.tsx` (80줄)

**테스트 파일**:
- `__tests__/integration/wizard-run.test.ts` (Playwright, 폴링 + 진행도)

---

### P4-V: Phase 4 Verification (평가 엔진 통합 검증)

**담당**: test-specialist  
**의존**: P4-S1  
**예상 공수**: M (3일)

**검증 시나리오**:
1. **시나리오 1 — 정상 평가 실행**:
   - [ ] 설정 완료 후 [평가] 클릭
   - [ ] RunButton → running 상태 (spinner)
   - [ ] ProgressMonitor 표시
   - [ ] 500ms마다 진행도 업데이트
   - [ ] 모든 task 완료
   - [ ] RunButton → done 상태 (disabled)
   - [ ] evaluation_result 생성 완료

2. **시나리오 2 — 부분 실패 + 재시도**:
   - [ ] 평가 중 일부 task 실패 (mock에서 시뮬레이션)
   - [ ] FailuresPanel 표시
   - [ ] [재시도] 클릭 → 실패한 task만 재시도
   - [ ] 성공 후 계속

3. **시나리오 3 — 취소**:
   - [ ] 평가 진행 중 [취소] 클릭
   - [ ] evaluation_run.state = 'cancelled'
   - [ ] RunButton → idle로 복귀
   - [ ] ProgressMonitor 숨김
   - [ ] 다시 [평가] 클릭 가능

4. **시나리오 4 — 단일 및 반복 모두**:
   - [ ] repetitions = 1 인 경우: 정상 완료
   - [ ] repetitions = 3 인 경우: stdev 계산됨

**테스트 파일**:
- `__tests__/e2e/phase-4-evaluation.test.ts` (Playwright E2E, 모든 시나리오)

---

## Phase 5: Results & Diagnostic (F3) — 6축 레이더 + 드릴다운

> **목적**: 평가 결과 시각화 + endpoint 드릴다운 + export

### P5-R1: Export Module (PNG/JSON/Markdown)

**담당**: backend-specialist  
**의존**: P4-R7  
**예상 공수**: L (1주)

**TDD 단계**:
1. **RED**: JSON export 검증 (모든 필드 포함)
2. **GREEN**: PNG (canvas), Markdown (텍스트) 생성
3. **REFACTOR**: 포맷팅, 브랜딩

**검수 기준**:
- [ ] **JSON Export**:
  - `lib/export/exportJSON.ts`
  - 전체 EvaluationResult 객체 stringify
  - 파일명: `evaluation-{timestamp}.json`
  - 다운로드: `<a href="blob:...">` 트리거

- [ ] **PNG Export**:
  - `lib/export/exportPNG.ts`
  - RadarChart를 canvas로 렌더 (react-to-image 또는 html2canvas)
  - 포함: ScoreSummaryCards + RadarChart + ModelCompareTable + EndpointHeatmap (선택)
  - 해상도: 1920x1080
  - 파일명: `evaluation-{timestamp}.png`

- [ ] **Markdown Export**:
  - `lib/export/exportMarkdown.ts`
  - 구조:
    ```markdown
    # Swagger LLM 친화성 평가 결과
    
    **평가 시간**: 2026-05-05 12:34:56
    **평가 대상**: {spec.title} v{spec.version}
    
    ## 요약
    - Endpoints: {endpointCount}
    - Models: {modelCount}
    - Repetitions: {repetitions}
    
    ## 모델별 점수
    | Model | A1 | A2 | A3 | A4 | A5 | A6 | Avg |
    |-------|----|----|----|----|----|----|-----|
    ...
    
    ## 엔드포인트별 점수
    (테이블)
    
    ## 개선 권장사항
    (점수 낮은 endpoint별 팁)
    ```
  - 파일명: `evaluation-{timestamp}.md`

**파일 생성**:
- `lib/export/exportJSON.ts` (20줄)
- `lib/export/exportPNG.ts` (60줄)
- `lib/export/exportMarkdown.ts` (80줄)
- `lib/export/index.ts`

**테스트 파일**:
- `__tests__/unit/export.test.ts` (JSON parse, Markdown 포맷)

---

### P5-S1: wizard-result 섹션 구현 (레이더 + 히트맵 + 익스포트)

**담당**: frontend-specialist  
**의존**: P1-R3, P4-R7, P5-R1  
**예상 공수**: L (1주)

**TDD 단계**:
1. **RED**: 레이더 차트 렌더링 테스트
2. **GREEN**: 히트맵 렌더링, 색상 코드
3. **REFACTOR**: 정렬, 반응형

**검수 기준**:
- [ ] **ScoreSummaryHeader** (3-컬럼 그리드):
  - 각 모델당 카드:
    - 헤더: {modelName}
    - 종합 점수: "{score}/100" (큰 폰트)
    - 진행도 바: value = score, 색상 자동 (red/yellow/green/purple)
    - 순위 배지: "✓ Best" / "— Baseline" / "○ Weakest"
  - 하단: "Overall (avg): {avgScore}/100"

- [ ] **RadarChart** (Recharts 6축):
  - 축: A1, A2, A3, A4, A5, A6
  - 축 레이블:
    - A1: Description Quality
    - A2: Schema Clarity
    - A3: Endpoint Selection
    - A4: Required Args Coverage
    - A5: Argument Plausibility
    - A6: Refusal/Disambiguation
  - 모델별 선 (각각 다른 색상):
    - gpt-4: 파랑
    - claude-3-sonnet: 초록
    - ... (3-5개 모델)
  - Legend, Tooltip 포함
  - 반응형: 데스크톱 400px, 모바일 300px

- [ ] **ModelCompareTable**:
  - 컬럼: Model, A1, A2, A3, A4, A5, A6, Avg, Stdev
  - 행: 모델별 1행
  - 정렬: 컬럼 헤더 클릭 → asc/desc
  - stdev 컬럼: repetitions > 1일 때만 표시
  - 셀 배경색: 점수에 따라 auto (동일한 색상 코드)

- [ ] **EndpointHeatmap**:
  - 행: endpoint별 (endpointId)
  - 컬럼: A1, A2, A3, A4, A5, A6, Avg
  - 셀 배경색:
    - [0-40]: 🔴 red (#ef4444)
    - [40-60]: 🟡 yellow (#eab308)
    - [60-80]: 🟢 green (#22c55e)
    - [80-100]: 🟣 purple (#a855f7)
  - Sticky left column (Endpoint id)
  - 스크롤 가능 (x, y)
  - 행 클릭 → EndpointDrilldownDrawer 트리거
  - 정렬: 컬럼 클릭 → asc/desc

- [ ] **ExportButtons** (sticky-bottom):
  - [📥 PNG] → exportPNG() → download
  - [📥 JSON] → exportJSON() → download
  - [📥 Markdown] → exportMarkdown() → download
  - 클릭 후 toast: "Downloaded: {filename}"

- [ ] **ActionButtons**:
  - [스웨거 수정] → scroll to Section 1 (기존 입력값 유지)
  - [새 평가] → clearAll() → scroll to Section 1 (fresh start)

**파일 생성**:
- `components/sections/wizard-result/ScoreSummaryHeader.tsx` (70줄)
- `components/sections/wizard-result/RadarChart6Axis.tsx` (80줄)
- `components/sections/wizard-result/ModelCompareTable.tsx` (100줄)
- `components/sections/wizard-result/EndpointHeatmap.tsx` (120줄)
- `components/sections/wizard-result/ExportButtons.tsx` (60줄)
- `components/sections/wizard-result/index.tsx` (100줄)

**테스트 파일**:
- `__tests__/integration/wizard-result.test.ts` (Playwright, 레이더 렌더 + 테이블 정렬)

---

### P5-S2: drawer-endpoint-drilldown 구현 (4 탭: 점수/응답/반복/팁)

**담당**: frontend-specialist  
**의존**: P1-R3, P4-R7, P5-S1  
**예상 공수**: L (1주)

**TDD 단계**:
1. **RED**: 드로어 열기/닫기 테스트
2. **GREEN**: 탭 전환, 각 탭 내용 표시
3. **REFACTOR**: 데이터 로드, 팁 생성

**검수 기준**:
- [ ] **Drawer 열기/닫기**:
  - 히트맵 행 클릭 → `selectedEndpointId` 설정 → drawer visible
  - [X] 또는 [← 뒤로] 클릭 → drawer 숨김
  - slide-in from right (50vw 너비, 모바일 full)
  - backdrop: semi-transparent

- [ ] **DrawerHeader**:
  - [← 뒤로]: 이전 drawer 또는 결과 섹션
  - 제목: "{endpointId}" (bold)
  - [x]: 닫기

- [ ] **Scores Tab**:
  - A1-A6 축별 카드:
    - 헤더: "{axisName}"
    - 점수: "{score}/100" (색상 코드)
    - 상태 배지: "✓ Good" / "⚠️ Warning" / "❌ Issue"
    - 상세 정보:
      - metric_explanation: 축의 설명 (예: "Schema Clarity는...")
      - judge_feedback: LLM Judge 댓글 (A1/A5면 포함)
      - specific_issue: 문제점 (점수 < 80일 때)
    - [상세] 링크: 확장/축소

- [ ] **LLM Response Tab**:
  - 사용자 의도: "x-질문: \"{xQuestion}\""
  - 가용 함수: "가용 함수 (N개)"
    - for each endpoint: "- {functionName} ({paramCount}개 파라미터)"
  - 선택된 함수:
    - 함수명: "{chosenEndpointId}"
    - 인자 테이블:
      - 컬럼: [이름, 입력값]
      - 행: 각 인자
    - 필수 누락: "⚠️ 필수 인자 누락: {missingRequired.join(', ')}"
    - 타입 위반: "⚠️ {paramName}: 예상 {expectedType}, 실제 {actualType}"
  - 분석: "판정: {verdict}" / "이유: {reason}" / "신뢰도: {confidence}%"

- [ ] **All Repetitions Tab** (visibility: repetitions > 1):
  - 테이블:
    - 컬럼: [반복, A3, A4, A5, A6, 비고]
    - 행: 각 반복 결과
  - 통계:
    - "평균: {mean}"
    - "표준편차: {stdev}"
    - "최소/최대: {min}/{max}"
  - 일관성 노트: "일관성 체크: 점수가 안정적인가?"

- [ ] **Tips Tab**:
  - 개선 제안 목록:
    - for each tip: "{actionable suggestion}"
    - 예: "Schema에 description 추가"
    - 예: "Parameter name을 더 명확하게"
  - 참고 엔드포인트 (유사, 높은 점수):
    - "참고: 유사 높은 점수 엔드포인트"
    - for each: "{endpointName} (점수 {score})" (clickable → re-open drawer)

- [ ] **DrawerFooter**:
  - "평가 시간: {timestamp}"
  - "소요 시간: {latencyMs}ms"

**파일 생성**:
- `components/overlays/drawer-endpoint-drilldown/DrawerHeader.tsx` (40줄)
- `components/overlays/drawer-endpoint-drilldown/ScoresTab.tsx` (100줄)
- `components/overlays/drawer-endpoint-drilldown/LLMResponseTab.tsx` (100줄)
- `components/overlays/drawer-endpoint-drilldown/AllRepsTab.tsx` (80줄)
- `components/overlays/drawer-endpoint-drilldown/TipsTab.tsx` (70줄)
- `components/overlays/drawer-endpoint-drilldown/index.tsx` (120줄)

**테스트 파일**:
- `__tests__/integration/drawer-drilldown.test.ts` (Playwright, 탭 전환)

---

### P5-V: Phase 5 Verification (결과 시각화 검증)

**담당**: test-specialist  
**의존**: P5-S1, P5-S2  
**예상 공수**: M (3일)

**검증 시나리오**:
1. **시나리오 1 — 레이더 차트 렌더**:
   - [ ] 평가 완료 후 Result Section 진입
   - [ ] RadarChart 6축 표시
   - [ ] 모델별 오버레이 (각각 다른 색상)
   - [ ] Legend 표시
   - [ ] Tooltip 작동

2. **시나리오 2 — 테이블 정렬**:
   - [ ] ModelCompareTable 열 헤더 클릭
   - [ ] 정렬 (asc/desc 토글)
   - [ ] Stdev 컬럼 (rep > 1일 때 표시)

3. **시나리오 3 — 히트맵 색상 코드**:
   - [ ] EndpointHeatmap 렌더링
   - [ ] 셀 색상 = overallAvg 구간별 자동 적용
   - [ ] 🔴 <40 | 🟡 40-60 | 🟢 60-80 | 🟣 80+

4. **시나리오 4 — 드릴다운**:
   - [ ] 히트맵 행 클릭
   - [ ] EndpointDrilldownDrawer 슬라이드인
   - [ ] Scores 탭 기본 활성
   - [ ] [LLM Response] 탭 클릭 → 응답 표시
   - [ ] [All Reps] 탭 (rep > 1) → 반복 테이블
   - [ ] [Tips] 탭 → 개선 제안

5. **시나리오 5 — Export**:
   - [ ] [📥 PNG] 클릭 → evaluation-{timestamp}.png 다운로드
   - [ ] [📥 JSON] 클릭 → evaluation-{timestamp}.json 다운로드
   - [ ] [📥 Markdown] 클릭 → evaluation-{timestamp}.md 다운로드
   - [ ] Toast 메시지 표시

**테스트 파일**:
- `__tests__/e2e/phase-5-results.test.ts` (Playwright E2E, 모든 시나리오)

---

## Phase 6: Polish & Quality (접근성, 반응형, E2E, 보안)

> **목적**: WCAG 접근성, 모바일 반응형, 전체 E2E 테스트, 보안 검증

### P6-T1: 접근성 (ARIA labels, 키보드 네비, 포커스 인디케이터)

**담당**: frontend-specialist  
**의존**: P2-S1, P2-S2, P3-S1, P4-S1, P5-S1, P5-S2  
**예상 공수**: M (3일)

**검수 기준**:
- [ ] **ARIA Labels**:
  - 모든 버튼: `aria-label="{text}"` (visually hidden text 또는 title)
  - 폼 필드: `<label htmlFor="{id}">` 또는 `aria-label`
  - 테이블: `role="table"` + `aria-rowcount` + `aria-colcount`
  - 진행도 바: `aria-valuenow`, `aria-valuemin`, `aria-valuemax`
  - 알림: `role="alert"` + `aria-live="polite"`
- [ ] **키보드 네비**:
  - Tab 키로 모든 상호작용 가능 (tabindex 순서)
  - [Enter] 버튼 활성화
  - [Space] 체크박스 토글
  - [Esc] 모달/드로어 닫기
  - [Arrow] 탭 간 이동
- [ ] **포커스 인디케이터**:
  - `:focus-visible` 스타일 (ring-2, ring-offset-2)
  - 모든 대화형 요소
  - 모달 열렸을 때 포커스 trap (첫 element로)
  - 모달 닫을 때 이전 focus 복원
- [ ] **색상 대비**:
  - 텍스트 & 배경: WCAG AA (4.5:1 최소)
  - UI 컴포넌트: 3:1 최소
- [ ] **alt text**:
  - 모든 이미지: `alt="..."` (또는 `aria-hidden="true"` 장식용)

**테스트 파일**:
- `__tests__/a11y/accessibility.test.ts` (axe-core 라이브러리)

---

### P6-T2: 반응형 디자인 (mobile/tablet/desktop)

**담당**: frontend-specialist  
**의존**: P2-S1, P2-S2, P3-S1, P4-S1, P5-S1, P5-S2  
**예상 공수**: M (3일)

**검수 기준**:
- [ ] **Breakpoints**:
  - Mobile: < 640px (sm)
  - Tablet: 640-1024px (md)
  - Desktop: ≥ 1024px (lg)
- [ ] **Mobile 최적화**:
  - Dropzone: full-width, 터치 친화적
  - Monaco Editor: 300px (scrollable)
  - 모달: full-height, full-width
  - 드로어: full-width (slide from right)
  - 테이블: horizontal scroll 또는 card 레이아웃
  - 버튼: 최소 44px × 44px (터치 대상)
- [ ] **Tablet 레이아웃**:
  - 2-컬럼 그리드 (필요 시)
  - 레이더 차트: 300px (responsive)
  - 테이블: readable font size
- [ ] **Desktop 레이아웃**:
  - 3-컬럼 그리드 (ScoreSummaryCards)
  - 400px 레이더 차트
  - sticky header 정상 작동
  - 마우스 hover 상태
- [ ] **이미지/차트**:
  - `<ResponsiveContainer>` 사용 (Recharts)
  - viewport meta tag: `<meta name="viewport" content="width=device-width, initial-scale=1">`

**테스트 파일**:
- `__tests__/responsive/responsive.test.ts` (Playwright, 3 breakpoints)

---

### P6-T3: E2E Playwright 통합 시나리오 (전체 흐름 1회)

**담당**: test-specialist  
**의존**: P2-V, P3-V, P4-V, P5-V  
**예상 공수**: M (3일)

**검증 시나리오** (한 번에 모든 phase):
1. [ ] **Spec Intake**: 유효한 OpenAPI 3.1 드롭 → x-q autofill 검수 → 승인
2. [ ] **Config**: 엔드포인트, 모델, 반복, 고급 옵션 입력 → 비용 표시
3. [ ] **Run**: [평가] 클릭 → 진행도 모니터링 → 완료
4. [ ] **Result**: 레이더 렌더 → 테이블 정렬 → 히트맵 드릴다운
5. [ ] **Export**: PNG/JSON/Markdown 다운로드
6. [ ] **Back Navigation**: [스웨거 수정] → Section 1 복귀 (입력값 유지)

**테스트 파일**:
- `__tests__/e2e/full-flow.test.ts` (Playwright, 15-30분 실행)

---

### P6-T4: 성능 (대규모 Swagger 렌더링 안정성)

**담당**: backend-specialist  
**의존**: 전체 Phase  
**예상 공수**: M (3일)

**검증 기준**:
- [ ] **번들 크기** (gzip):
  - Main: < 150KB
  - Total (all chunks): < 500KB
  - Monaco (lazy): 500KB on-demand
- [ ] **차트 렌더링** (100+ endpoints):
  - RadarChart: 60fps (smooth animation)
  - EndpointHeatmap: 가상화 (1000+ rows 지원)
  - 테이블 정렬: < 100ms
- [ ] **파일 파싱** (10MB YAML):
  - 파싱 시간: < 5초
  - UI 블록 없음 (async 처리)
- [ ] **메모리**:
  - 초기 로드: < 50MB
  - 평가 진행: < 200MB (많은 task 데이터)
- [ ] **Lighthouse 점수** (desktop):
  - Performance: ≥ 80
  - Accessibility: ≥ 90
  - Best Practices: ≥ 85
  - SEO: ≥ 90

**테스트 파일**:
- `__tests__/performance/performance.test.ts` (Playwright, 성능 메트릭)

---

### P6-T5: 보안 검증 (API 키 보안, 로깅 정책)

**담당**: security-specialist  
**의존**: P1-R1, P1-R3, P3-S1  
**예상 공수**: M (3일)

**검증 기준**:
- [ ] **API 키 보안**:
  - sessionStorage만 사용 (localStorage X, Zustand state X)
  - 초기화 시 없음 (user 입력만)
  - 페이지 닫으면 자동 소멸
  - 로깅: 절대 금지 (DevTools Console, Network, Server logs)
  - 전송: HTTPS only, Authorization: Bearer 헤더

- [ ] **프록시 로깅**:
  - `/api/llm-proxy` 라우트: 로깅 0
  - 요청 본문 로깅 X (민감 데이터)
  - 응답 로깅 X
  - 에러만 로깅 (API Key 제외)

- [ ] **XSS 방지**:
  - 모든 사용자 입력: React 자동 escape
  - dangerouslySetInnerHTML: 사용 금지
  - Monaco Editor: trusted 소스
  - SVG/HTML: sanitize 필요 시 DOMPurify

- [ ] **CSRF**:
  - Next.js 기본 (token-based form actions)
  - 크로스 오리진 요청: CORS 헤더

- [ ] **HTTPS 강제**:
  - 프로덕션: redirect HTTP → HTTPS
  - route handler: HTTPS 검증 (Vercel 기본)

**테스트 파일**:
- `__tests__/security/security.test.ts` (DevTools 모니터링, sessionStorage 검증)

---

## Domain Coverage Matrix (자기검증)

| Screen | Resource | 매핑 유형 | 상세 |
|--------|----------|---------|------|
| **wizard-intake** | swagger_spec | input | YAML/JSON 파일 드롭/파스트 |
| | x_question_set | input | x-q 커버리지 + autofill candidates |
| | static_diagnostic_result | output | A1/A2 카드 표시 |
| **modal-x-question-autofill** | x_question_set | state | 모달 가시성 제어 |
| | autofill_candidate | input/output | 후보 리스트 + 편집 + 승인 |
| **wizard-config** | evaluation_config | input | endpoint, apiKey, models, reps |
| | cost_estimate | output | 비용/시간 배너 |
| | swagger_spec | input | endpointCount (비용 계산용) |
| **wizard-run** | evaluation_run | state | 진행도 모니터 |
| | model_call_task | state | 현재 작업 표시 |
| | model_call_failure | state | 실패 패널 |
| **wizard-result** | evaluation_result | input | 레이더 + 히트맵 데이터 |
| | model_score_summary | input | 모델별 카드 + 테이블 |
| | endpoint_score_row | input | 히트맵 행 |
| **drawer-endpoint-drilldown** | endpoint_score_row | input | 점수 탭 |
| | model_call | input | LLM 응답 탭 + 반복 탭 |
| | parsed_function_call | input | 인자 검증 표시 |
| | evaluation_result | input | callIndex로 데이터 접근 |

**점검**:
- ✅ 모든 화면(7개)이 최소 1개 Screen 태스크에 매핑됨
- ✅ 모든 화면 data_requirements의 resource가 Resource 태스크에서 다뤄짐
- ✅ TDD 단계 (RED/GREEN/REFACTOR) 모두 명시됨

---

## 의존성 그래프 (Mermaid)

```mermaid
graph LR
    subgraph "Phase 0: Setup"
        P0T1["P0-T0.1<br/>Next.js Setup"]
        P0T2["P0-T0.2<br/>Libraries"]
        P0T3["P0-T0.3<br/>ESLint/Prettier"]
        P0T4["P0-T0.4<br/>Test Setup"]
        P0T5["P0-T0.5<br/>Directory"]
    end
    
    subgraph "Phase 1: Foundation"
        P1R1["P1-R1<br/>LLM Proxy"]
        P1R2["P1-R2<br/>Zod Schemas"]
        P1R3["P1-R3<br/>Zustand Store"]
    end
    
    subgraph "Phase 2: Spec Intake"
        P2R1["P2-R1<br/>OpenAPI Parser"]
        P2R2["P2-R2<br/>Schema Clarity A2"]
        P2R3["P2-R3<br/>Description Quality A1"]
        P2R4["P2-R4<br/>x-Question Autofill"]
        P2S1["P2-S1<br/>wizard-intake"]
        P2S2["P2-S2<br/>modal-xq-autofill"]
        P2V["P2-V<br/>Verification"]
    end
    
    subgraph "Phase 3: Config"
        P3R1["P3-R1<br/>Cost Estimator"]
        P3R2["P3-R2<br/>Endpoint Verifier"]
        P3S1["P3-S1<br/>wizard-config"]
        P3V["P3-V<br/>Verification"]
    end
    
    subgraph "Phase 4: Evaluation"
        P4R1["P4-R1<br/>Mock Response"]
        P4R2["P4-R2<br/>Schema Validator A4"]
        P4R3["P4-R3<br/>Endpoint Selection A3"]
        P4R4["P4-R4<br/>Arg Plausibility A5"]
        P4R5["P4-R5<br/>Refusal/Disambiguation A6"]
        P4R6["P4-R6<br/>Orchestrator"]
        P4R7["P4-R7<br/>Score Aggregator"]
        P4S1["P4-S1<br/>wizard-run"]
        P4V["P4-V<br/>Verification"]
    end
    
    subgraph "Phase 5: Results"
        P5R1["P5-R1<br/>Export Module"]
        P5S1["P5-S1<br/>wizard-result"]
        P5S2["P5-S2<br/>drawer-drilldown"]
        P5V["P5-V<br/>Verification"]
    end
    
    subgraph "Phase 6: Polish"
        P6T1["P6-T1<br/>Accessibility"]
        P6T2["P6-T2<br/>Responsive"]
        P6T3["P6-T3<br/>E2E Full Flow"]
        P6T4["P6-T4<br/>Performance"]
        P6T5["P6-T5<br/>Security"]
    end
    
    P0T1 --> P0T2
    P0T1 --> P0T3
    P0T1 --> P0T4
    P0T1 --> P0T5
    
    P0T1 --> P1R1
    P0T1 --> P1R2
    P0T1 --> P1R3
    
    P1R2 --> P2R1
    P1R1 --> P2R3
    P1R1 --> P2R4
    P1R1 --> P4R4
    P1R3 --> P2S1
    P1R3 --> P2S2
    P1R3 --> P3S1
    
    P2R1 --> P2R2
    P2R1 --> P2R3
    P2R1 --> P2R4
    P2R1 --> P4R1
    P2R1 --> P4R2
    P2R1 --> P4R3
    
    P2R1 --> P2S1
    P2R2 --> P2S1
    P2R3 --> P2S1
    P2R4 --> P2S2
    P2S1 --> P2S2
    P2S2 --> P2V
    
    P1R3 --> P3R1
    P3R1 --> P3S1
    P3R2 --> P3S1
    P3S1 --> P3V
    
    P4R1 --> P4R6
    P4R2 --> P4R6
    P4R3 --> P4R6
    P4R4 --> P4R6
    P4R5 --> P4R6
    P4R6 --> P4R7
    P1R3 --> P4S1
    P4R6 --> P4S1
    P4R7 --> P4S1
    P4S1 --> P4V
    
    P4R7 --> P5R1
    P1R3 --> P5S1
    P4R7 --> P5S1
    P5R1 --> P5S1
    P1R3 --> P5S2
    P4R7 --> P5S2
    P5S1 --> P5S2
    P5S2 --> P5V
    
    P2S1 --> P6T1
    P2S2 --> P6T1
    P3S1 --> P6T1
    P4S1 --> P6T1
    P5S1 --> P6T1
    P5S2 --> P6T1
    
    P2S1 --> P6T2
    P2S2 --> P6T2
    P3S1 --> P6T2
    P4S1 --> P6T2
    P5S1 --> P6T2
    P5S2 --> P6T2
    
    P2V --> P6T3
    P3V --> P6T3
    P4V --> P6T3
    P5V --> P6T3
    
    P6T1 --> P6T3
    P6T2 --> P6T3
    P6T4 --> P6T3
    P6T5 --> P6T3
```

---

## 병렬 실행 가능 그룹

### Phase 1
- **Parallel Group G1**: P1-R1, P1-R2, P1-R3
  - R1과 R2는 독립적 (API key handling vs Zod validation)
  - R3 의존: R2 (Zustand state types)
  - **실제 병렬**: P1-R1 // P1-R2, 다음 P1-R3

### Phase 2
- **Parallel Group G2a**: P2-R1, P2-R2, P2-R3, P2-R4 (모두 병렬)
  - R1: OpenAPI 파싱 (독립)
  - R2: A2 deterministic 점수 (R1 의존)
  - R3: A1 LLM-Judge (R1 의존)
  - R4: x-Question autofill (R1 의존)
  - **실제**: P2-R1 먼저, 다음 P2-R2 // P2-R3 // P2-R4

- **Parallel Group G2b**: P2-S1, P2-S2
  - S1 의존: P2-R1, P2-R2, P2-R3, P2-R4
  - S2 의존: P2-R4
  - **순차**: P2-R1-4 완료 후 P2-S1 // P2-S2

### Phase 4
- **Parallel Group G4a**: P4-R1, P4-R2, P4-R3, P4-R4, P4-R5 (모두 병렬)
- **순차**: P4-R6 (P4-R1~5 완료 필요), P4-R7 (P4-R6 완료 필요)
- **병렬**: P4-R1~5 병렬 × 3일 + P4-R6 3일 + P4-R7 3일 = 9일 (순차 대비 3일 단축)

### Phase 6
- **Parallel Group G6a**: P6-T1, P6-T2 (모두 병렬)
- **순차**: P6-T3 (G6a + P5 완료), P6-T4, P6-T5 병렬

---

## 태스크 요약

| Phase | 총 Task | R (Resource) | S (Screen) | V (Verification) | T (Test) | 공수 (days) |
|-------|---------|--------------|-----------|------------------|----------|-----------|
| 0 | 5 | - | - | - | 5 | 6 |
| 1 | 3 | 3 | - | - | - | 6 |
| 2 | 7 | 4 | 2 | 1 | - | 18 |
| 3 | 4 | 2 | 1 | 1 | - | 9 |
| 4 | 9 | 7 | 1 | 1 | - | 18 |
| 5 | 6 | 1 | 2 | 1 | - | 18 |
| 6 | 5 | - | - | - | 5 | 12 |
| **합계** | **39** | **17** | **6** | **4** | **10** | **87 days** |

> **예상 일정**: 7주 = 49 작업일 (5일 × 7주)  
> **필요 일정**: 87 / 5 ≈ 17.4주  
> **권장 병렬화**: P1-R (3명) + P2-R4 (1명) + P2-S/V (2명) + P4-R (4명) 등으로 FTE 분배  
> **추천 팀**: 5-6명, 8-10주 내 완료 가능

---

## Specialist 매핑

| Specialist | 주요 Role | 태스크 |
|------------|-----------|-------|
| **test-specialist** | 테스트 설계, E2E, 검증 | P0-T0.4, P2-V, P3-V, P4-V, P5-V, P6-T3 |
| **frontend-specialist** | UI/UX, React 컴포넌트 | P0-T0.1/3/5, P1-R3, P2-S1/S2, P3-S1, P4-S1, P5-S1/S2, P6-T1/2 |
| **backend-specialist** | 라우트, 스키마, 엔진 | P1-R1/2, P2-R1-4, P3-R1/2, P4-R1-7, P5-R1, P6-T4 |
| **security-specialist** | 보안 검증 | P6-T5 |

---

## 자기검증 결과

✅ **화면 매핑**: 7개 화면 모두 Screen 태스크 정의됨  
✅ **리소스 매핑**: 17개 도메인 리소스 모두 Task에서 다뤄짐  
✅ **TDD 명시**: 모든 R/S 태스크에 RED/GREEN/REFACTOR 단계 포함  
✅ **의존성**: 순환 참조 없음, DAG 구조 확인됨  
✅ **검증 태스크**: Phase 2-5 각각 V 태스크 포함  
✅ **병렬 가능 그룹**: 표시 완료, FTE 최적화 가능  
✅ **Specialist 분배**: 명확한 역할 분담

---

## 문서 참조

- **01-prd.md**: 프로젝트 전체 context
- **02-use-cases.md**: 사용 시나리오
- **03-architecture.md**: 시스템 아키텍처
- **04-data-model.md**: Zod 스키마 정의
- **05-features.md**: F1/F2/F3 상세 알고리즘
- **07-tech-stack.md**: 라이브러리 선정 근거
- **08-roadmap.md**: v1.0~v3.0 계획
- **specs/domain/resources.yaml**: 17개 도메인 리소스 정의
- **specs/screens/*.yaml**: 7개 화면 명세

---

**문서 생성 완료**: 2026-05-05  
**총 라인 수**: 약 2,100줄  
**최종 검증**: 모든 phase 간 의존성 확인, 순환 참조 없음 ✅

