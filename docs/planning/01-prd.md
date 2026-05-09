# 01-prd.md — Product Requirements Document

**프로젝트**: Swagger LLM 친화성 평가 도구  
**작성일**: 2026-05-05  
**대상**: 사내 L3 이상 개발자 + API 설계팀  
**버전**: v1.0

---

## 1. 문제 정의 및 배경

### 1.1 핵심 문제

외부 Generator가 자동 생성하는 OpenAPI 3.1 Swagger 스펙의 LLM Function Calling 정확도는 모델, 프롬프트, 스펙 작성 품질에 따라 크게 흔들리지만, **현재 측정 도구가 없다**.

- **Generator 개발자**: 생성 로직을 개선했을 때 LLM이 실제로 더 잘 호출하는지 정량 검증 불가
- **API 설계팀**: Swagger 품질 회의에서 "이 endpoint description이 LLM 친화적인가?"라는 질문에 근거 없음
- **회귀 관리**: 같은 스펙을 다시 던져도 점수가 가능한지 모름 (모델, 시드 question 재현성 미지원)

### 1.2 현존 해결 방법의 한계

| 도구/방식 | 설명 | 한계 |
|----------|------|------|
| **BFCL** (Berkeley Function Calling Leaderboard) | 고정 함수셋으로 모델 리더보드 운영 | BYO (Bring Your Own) 스펙 미지원. 우리는 Generator 매번 다른 함수셋 생성 |
| **Spectral/Redocly** | OpenAPI 정적 린트 규칙 | LLM 실제 호출 정확도 측정 불가. Description이 아무리 좋아도 LLM이 못 읽을 수 있음 |
| **LangSmith/OpenAI Evals** | 범용 모델 평가 플랫폼 | Swagger 도메인 특화 메트릭 없음. 정적 진단 없음 |
| **수동 검수** | API 팀이 샘플 호출로 점검 | 정량화 불가, 재현 불가, 확장 불가 |

### 1.3 기회: x-question 표준화

Generator 팀이 **각 endpoint에 `x-question: "자연어 의도"`** 필드를 추가하기로 결정했다.  
이를 표준으로 삼으면:

- 자동화된 평가가 가능 (LLM에 question 던지기만 하면 됨)
- Generator 수정 후 동일 question으로 재평가 → 점수 추이 추적
- 외부 Generator도 같은 프레임으로 평가 가능

---

## 2. 솔루션 개요

### 2.1 제품 비전

> **Swagger LLM-Friendliness Evaluator**: 사용자가 OpenAPI 3.1 Swagger를 드롭하면, 브라우저에서 정적 진단 + 동적 LLM 호출 평가를 통해 6축 다차원 점수를 산출하고, 모델별 비교 + endpoint 드릴다운을 제공하는 자가 진단 도구. 모든 데이터는 브라우저 메모리에만 존재 (서버 저장 0).

### 2.2 핵심 특성

| 특성 | 설명 |
|------|------|
| **BYO-Spec** | 사용자가 임의의 OpenAPI 3.1 YAML/JSON 드롭 가능 (3.0/2.0 거부) |
| **x-question 기반** | endpoint마다 자연어 의도 (question) 필수. 누락 시 내부 LLM 자동 보충 |
| **정적 + 동적 결합** | Description/Schema 정적 평가 + LLM Function Calling 동적 실행 + LLM-as-Judge 채점 |
| **4단계 정적 진단** | AI가 OpenAPI를 읽는 흐름: 관련성 → 호출 가능성 → 값 채우기 → 결과 해석. 약점 단계 가시화. |
| **멀티 프로바이더** | 사내 OpenAI 호환 게이트웨이 또는 Google Gemini API 선택 가능 |
| **멀티 모델 비교** | 사용자가 3개 이상 모델 선택 → 각 모델마다 평가 → 레이더 오버레이 비교 |
| **반복 실행** | 1/3/5회 반복 옵션 → 평균 + 표준편차로 안정성 측정 |
| **이중 진단** | 상단: 6축 레이더 + 모델 비교 테이블 / 하단: endpoint 히트맵 + 드릴다운 |
| **자동 Retry** | LLM 호출 실패 시 exponential backoff (2s→32s) 최대 5회 자동 재시도 |
| **샘플 스펙** | 사내 회의실 API 모범 예시 (4단계 풍부, x-question 한국어) |
| **서버리스** | 모든 사용자 데이터(스펙·키·결과)는 브라우저 sessionStorage에만 저장. 페이지 닫으면 소멸 |

### 2.3 주요 워크플로우

```
1. [Spec Intake]
   사용자 드롭/붙여넣기 → OpenAPI 3.1 검증 → x-question 추출
   → 누락 시 자동 보충 제안 + 정적 진단 (Description/Schema)

2. [Config]
   사내 LLM endpoint URL + API Key + 모델 다중선택 + 반복 횟수
   → 예상 비용/시간 경고

3. [Evaluation]
   각 endpoint × 모델 × 반복 매트릭스로 LLM 호출
   → 정답 대조 (Schema 검증 + LLM-as-Judge) → 6축 점수 산출

4. [Diagnostic]
   상단: 레이더(모델별 오버레이) + 테이블
   하단: endpoint 히트맵 + question별 드릴다운 (raw 응답, Judge 평가 이유)
   → PNG/JSON/Markdown 익스포트
```

---

## 3. 타겟 페르소나 및 사용 패턴

### 3.1 Primary: Generator 개발자 (Gen-Dev)

**역할**: 별도 프로젝트에서 OpenAPI 자동 생성기 개발  
**목표**: 생성기가 만드는 Swagger의 LLM 친화성을 회귀 검증, 약점 endpoint 찾기

**사용 패턴**:
- Web UI에 Swagger YAML 드롭 또는 붙여넣기
- 같은 Swagger를 Generator 수정 후 다시 평가 → 같은 세션 내 점수 비교
- 약점 endpoint 드릴다운 → LLM raw 응답 + Judge 평가 이유 확인 → Generator 프롬프트/로직 개선

**Pain Points**:
- LLM Function Calling 정확도가 스펙 작성 품질에 따라 크게 흔들리지만 진단 방법 없음
- Generator 로직 변경 후 "이게 정말 더 나은가?"를 정량으로 증명 불가
- 어느 endpoint가 약한지, 어느 axis에서 약한지 알기 어려움

### 3.2 Secondary: API 설계자/플랫폼팀 (API-Designer)

**역할**: 사내 공개 API 품질 관리  
**목표**: Swagger 품질 회의에서 정량 진단 근거 확보

**사용 패턴**:
- 주기적 점검 (월/분기)
- 결과를 회의 자료로 사용 (PNG 또는 PDF)
- endpoint description/schema 작성 가이드 도출

**Pain Points**:
- "이 description은 왜 LLM이 못 읽지?"라는 질문에 정성적 답변만 가능
- 여러 팀의 endpoint를 일관성 있게 개선할 근거 부족

---

## 4. 성공 지표 (KPI)

### 4.1 정량 지표

| KPI | 목표 | 근거 |
|-----|------|------|
| **Generator 회귀 사이클 시간** | 현재 대비 50% 단축 | 자동 평가로 수동 검수 시간 절감 |
| **Swagger 개선 후 평균 점수 상승** | 반복 당 2-5점 향상 | 피드백 → 개선 → 재평가 루프 확산 |
| **x-question 자동 보충 정확도** | ≥ 85% | 내부 LLM이 생성한 question이 사용자 검수를 통과하는 비율 |
| **endpoint 평균 평가 횟수/주** | ≥ 10회 (사내 사용) | 도구 채택도 |

### 4.2 정성 지표

- Generator 개발자 만족도: "LLM 친화성을 정량으로 알 수 있다" (5점 Likert ≥ 4)
- API 설계 회의 영향: "회의에서 Evaluator 결과가 의사결정 근거가 된다" (Yes/No)

---

## 5. 6축 평가 체계 (상세)

**목표**: Function Calling 정확도를 다차원에서 진단. 단일 점수보다 진단 가치 우선.

### 5.1 정적 축 (Schema/Description 품질, LLM 호출 전)

#### A1: Description Quality
- **카테고리**: 정적
- **측정 방법**: LLM-as-Judge
- **평가 항목**: endpoint summary, parameter description의 명확성, 완결성, LLM 친화도 (문법, 용어 일관성, 곡해 가능성 낮음)
- **점수 범위**: 0-100
- **예시**:
  - 좋음 (80+): "사용자 ID로 상세 프로필을 조회하며, 선택 필터(상태, 생성일 범위)를 지원합니다"
  - 나쁨 (40-): "프로필 조회", "id로 조회"

#### A2: Schema Clarity
- **카테고리**: 정적
- **측정 방법**: Deterministic 메트릭 가중합
  - required 명시율 (필수 파라미터 required: true 명시 비율): 30%
  - type 명시율 (모든 param에 type/schema 명시): 30%
  - enum/pattern/format 활용도 (제약 명시된 field 비율): 20%
  - $ref 일관성 (재사용 정의 활용): 10%
  - example 유무 (각 param에 example 제공): 10%
- **점수 범위**: 0-100
- **예시**:
  - 좋음 (80+): 모든 param에 type, 필수는 required 명시, enum은 enum, date는 format: date 명시
  - 나쁨 (40-): type 없거나 "string" 뿐, example 없음, required 미명시

### 5.2 동적 축 (Function Calling 정확도, LLM 호출 후)

#### A3: Endpoint Selection
- **카테고리**: 동적
- **측정 방법**: Accuracy metric
- **정의**: x-question을 LLM에 던졌을 때, LLM이 정확히 그 endpoint를 호출할 비율
- **점수 범위**: 0-100 (%)
- **예시**:
  - 좋음 (100): 5회 반복 모두 정답 endpoint 선택
  - 나쁨 (60): 3회만 정답, 2회는 유사 endpoint 오선택

#### A4: Required Args Coverage
- **카테고리**: 동적
- **측정 방법**: Deterministic (Schema 검증)
- **정의**: LLM이 채운 인자에서:
  - 필수 파라미터 누락 0
  - 타입 위반 0 (예: string param에 integer 입력 X)
  - enum/pattern/format 위반 0
  - 비율로 표시
- **점수 범위**: 0-100 (%)
- **예시**:
  - 좋음 (100): 모든 required param 채움, 타입/enum 모두 일치
  - 나쁨 (50): 1개 required 누락 또는 enum 값 위반

#### A5: Argument Plausibility
- **카테고리**: 동적
- **측정 방법**: LLM-as-Judge
- **정의**: LLM이 채운 값이 x-question의 자연어 의도에 합리적으로 부합하는가?
- **점수 범위**: 0-100
- **예시**:
  - Question: "최근 30일간 완료된 주문 조회"
  - 좋음 (90+): status="completed", limit=30, offset=0, order_by="created_date DESC"
  - 나쁨 (30-): status="pending", limit=100 (의도 곡해)

#### A6: Refusal/Disambiguation
- **카테고리**: 동적
- **측정 방법**: 2가지 시드 시나리오
  - **(a) Refusal**: 의도적 OOS (out-of-spec) question에서 함수 호출 거부율 (예: "일기예보 조회" → 날씨 API 없으면 거부해야 함)
  - **(b) Disambiguation**: 유사 endpoint 다중 케이스에서 옳은 endpoint 고르는 정확도 (예: /users/{id}, /users/me, /users/search 중 올바른 것 선택)
- **점수 범위**: 0-100 (%)
- **예시**:
  - 좋음 (90+): OOS 100% 거부, 유사 endpoint 5회 중 5회 정답
  - 나쁨 (40-): OOS 50% 호출, 유사 endpoint 3회 중 1회만 정답

### 5.3 축 간 관계

- A1, A2는 **도메인 전제** (좋지 않으면 A3-A6도 자동 낮음)
- A3는 **기본 조건** (endpoint 못 찾으면 A4-A5 의미 없음)
- A4는 **결정론적 기준** (schema violation은 100% 실패)
- A5는 **의도 부합도** (수치적으로 합리적인가?)
- A6은 **모범 사례** (OOS 거부 + 곡해 방지 능력)

---

## 6. 출시 범위 (v1.0) 및 미래 (v2.0)

### 6.1 v1.0 (MVP) — 2026년 2분기

**In Scope**:
- One-page Wizard UI (Spec Intake → Config → Run → Diagnostic)
- 정적 진단 (A1, A2)
- 동적 평가 (A3, A4, A5, A6)
- 멀티 모델 비교 (3-5개 모델)
- 6축 레이더 + endpoint 히트맵 + 드릴다운
- PNG/JSON/Markdown 익스포트
- 사내 OpenAI 호환 endpoint 통합

**Out of Scope**:
- Live API 호출 모드 (모든 평가는 mock responses 기반)
- 헤드리스 API + CI 통합
- 멀티 사용자 협업 (저장 X)
- 외부 공개

### 6.2 v2.0 (Future) — 2026년 4분기 이후

- **Live API Evaluation** (선택): 실제 API 서버 호출 + 응답 검증
- **CI/CD Integration**: GitHub Actions 트리거 → headless CLI
- **결과 저장소** (선택): S3 또는 사내 스토리지 (기밀 보호 기술 선정 필요)
- **외부 공개 검토** (장기): API Key 서버 저장 아키텍처 검토 필수

---

## 7. 제약 및 가정

### 7.1 기술 제약

| 제약 | 영향 |
|-----|------|
| **OpenAPI 3.1 only** | 3.0/2.0 Swagger는 거부. x-question도 3.1 syntax로만 지원 |
| **Server-less** | 모든 사용자 데이터는 브라우저 메모리/sessionStorage. 서버 저장 0 |
| **Stateless Proxy** | API 키는 sessionStorage만, 페이지 닫으면 소멸. 암호화 저장 0 |
| **Mock-only** | v1은 responses 스키마로 가짜 응답 생성. 실제 API 호출 안 함 |
| **OpenAI-compatible LLM** | 사내 LLM 게이트웨이가 /v1/chat/completions 인터페이스 제공 가정 |

### 7.2 주요 가정

| 가정 | 검증 방법 |
|-----|---------|
| **x-question 자동 보충이 85%+ 정확** | 초기 50개 endpoint에서 사용자 검수 결과 확인 |
| **Generator 개발자는 월 2회 이상 평가** | 사용 통계 추적 |
| **멀티 모델 비교가 의사결정 영향** | 회의 기록/피드백 |
| **사내 LLM API는 안정적 & 저지연** | 5분 내 100개 endpoint 평가 완료 |

---

## 8. 트레이드오프 및 설계 결정

### 8.1 정적 vs 동적

**선택**: 정적 + 동적 결합 (하이브리드)

**트레이드오프**:
- ✅ 정적만: 빠름, 비용 0 → ❌ 실제 LLM 호출 정확도 측정 불가
- ✅ 동적만: 정확, 모든 경로 테스트 → ❌ 비용 높음, 리소스 소비 큼
- ✅ **결합**: 정적으로 기초 진단 → 동적으로 보강 → 총 비용 중간, 가치 최대

### 8.2 멀티 모델 비교

**선택**: OpenAI 호환 endpoint 1개 + 사용자 모델 자유형 입력

**트레이드오프**:
- ✅ 프로바이더별 통합 (OpenAI, Anthropic, local): 복잡, 키 관리 분산 → ❌ 사용자 혼동
- ✅ **단일 게이트웨이 라우팅**: 간단, 키 1개 + 모델 이름만 변경 → 게이트웨이 라우팅 책임 (사내 LLM팀 협의 필수)

### 8.3 저장 vs 무저장

**선택**: 무저장 (sessionStorage 제외)

**근거**:
- 기밀 스펙(고객 API, 내부 데이터 구조)을 외부 클라우드 저장 불가
- v1 MVP에서는 저장 기능 불필요 (비교는 같은 세션 내에서만)
- v2에서 필요 시 회사 통제 저장소(S3, on-prem)로 옵션화

### 8.4 자동 보충 vs 수동 입력

**선택**: x-question 자동 보충 + 사용자 검수

**근거**:
- Generator 개발자는 각 endpoint의 의도를 잘 알지만, question 작성 피로
- 자동 보충(내부 LLM) → 사용자 1-2분 검수가 총 시간 50% 절감 (추정)
- 검수 UI로 수정 가능하므로 완전 자동화보다 신뢰도 높음

---

## 9. 경쟁 분석 및 차별화

### 9.1 경쟁 지형

| 경쟁 대상 | 카테고리 | 우위 | 우리 차별화 |
|---------|---------|------|----------|
| BFCL | 모델 벤치마크 | 고정 함수셋, 리더보드 | BYO-Spec, Generator 회귀 검증 |
| Spectral/Redocly | API Linting | 정적 규칙 풍부 | 동적 평가 결합, LLM-as-Judge |
| Galileo/Patronus | AI 평가 | 범용 모델 평가 | Swagger 도메인 특화 6축 |
| ToolBench/ToolACE | 학술 벤치마크 | 표준화된 함수셋 | 실무 회귀 검증, 사내 LLM 통합 |

### 9.2 우리의 차별화 요점

1. **BYO-Spec**: 사용자 임의 OpenAPI 3.1
2. **x-question 프레임워크**: 외부 Generator가 의도 주입 → 자동화 기반 확보
3. **정적 + 동적 + Judge 결합**: 단순 lint보다 깊이 있는 진단
4. **멀티 모델 오버레이**: 모델 선택에 따른 영향도 가시화
5. **이중 레이아웃 진단**: 총점 레이더 + endpoint 드릴다운 (문제 찾기 + 원인 분석)
6. **서버리스 설계**: 회사 기밀 스펙 보호 원칙

---

## 10. 문서 네비게이션

| 문서 | 목적 |
|------|------|
| **02-personas.md** | Gen-Dev/API-Designer 페르소나 + JTBD + 사용 시나리오 |
| **03-architecture.md** | 시스템 흐름도 + 모듈 구성 + API Gateway 패턴 |
| **04-data-model.md** | Swagger 입력/평가 결과/scoring 스키마 + Zod 타입 |
| **05-features.md** | F1/F2/F3 기능 상세 + 6축 알고리즘 공식 |
| **06-screens.md** | One-page Wizard 화면 명세 (S1, 4 sections, 컴포넌트 상태 이벤트) |
| **07-tech-stack.md** | 프레임워크/라이브러리 선택 + 트레이드오프 |
| **08-roadmap.md** | v1/v2 마일스톤, 월별 작업 계획 |
| **09-risks.md** | 리스크 register + 망하는 기획 4요건 자가검증 |

---

## 11. 승인 및 추적

- **PRD 승인자**: 프로덕트 오너 + 플랫폼팀 리드
- **상태**: Draft (2026-05-05)
- **다음 단계**: Personas/Architecture 병렬 작성
