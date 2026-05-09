# 02-personas.md — Personas, JTBD, Scenarios

**프로젝트**: Swagger LLM 친화성 평가 도구  
**작성일**: 2026-05-05

---

## 1. 페르소나 개요

| 속성 | Primary (Gen-Dev) | Secondary (API-Designer) |
|------|-------------------|------------------------|
| **역할** | OpenAPI 자동 생성기 개발자 | API 품질 관리 & 설계 리드 |
| **기술 수준** | L3-L4 (시니어+) | L3 (시니어) |
| **의존도** | 높음 (핵심 유스케이스) | 중간 (주기적 사용) |
| **도구 친숙도** | 고 (자동화 기대) | 중 (회의 자료용) |

---

## 2. Primary: Generator 개발자 (Gen-Dev)

### 2.1 페르소나 프로필

**이름**: 김제너레이터 (Kim Generator)  
**조직**: API 자동화 팀 / 플랫폼 팀  
**경력**: 5-8년 (L3-L4)  
**전문성**: Python/TypeScript, 자동 코드 생성, API 설계 원칙, LLM 기초

### 2.2 배경 및 동기

- **현재 업무**: 외부에서 들어온 API 명세 → 자동으로 OpenAPI 3.1 Swagger 생성하는 Generator 개발
  - 기존 Generator: 기계적 필드 매핑만 수행
  - 문제: Swagger는 만들어지지만 "LLM이 잘 읽을 수 있는가?"는 미측정
- **최근 도입 계획**: x-question 필드 추가 (각 endpoint의 자연어 의도 명시)
- **의욕**: Generator 품질을 정량으로 보이고 싶음 → 경영진 신뢰 확보, 팀 확장 근거 확보

### 2.3 Goals (목표)

**근본 목표 (Strategic)**:
- Generator가 만드는 Swagger가 LLM Function Calling에 "실제로 도움이 되는지" 증명

**실행 목표 (Tactical)**:
1. Generator 로직 변경 후 "점수가 올랐나?" 정량 검증
2. 약점 endpoint 자동 발견 → Generator 프롬프트/로직 개선의 피드백 루프 확보
3. 모델별 성능 차이 이해 → Generator가 "특정 모델에만 좋은" 스펙 생성하지 않도록 검증

### 2.4 Pain Points (고통점)

| Pain Point | 심각도 | 현재 대처 |
|-----------|-------|---------|
| LLM Function Calling 정확도 측정 도구 부재 | 🔴 높음 | 수동 테스트 (5개 endpoint × 3 모델 = 15회 수작업) |
| "이 개선이 정말 효과 있나?" 증명 불가 | 🔴 높음 | 직관, 단편적 예시만 제시 |
| 어느 endpoint가 약한지 모름 | 🟡 중간 | 피드백 요청에 의존 (느림, 종속적) |
| 회귀 테스트 자동화 불가 | 🟡 중간 | 월 1회 수동 재검사 (인력 낭비) |
| 모델 간 성능 차이 구분 안 됨 | 🟡 중간 | "GPT-4는 잘 읽는데 GPT-3.5는..." 정성적 |

### 2.5 JTBD (Jobs To Be Done)

**Primary Job**: "Generator의 출력 품질을 객관적으로 평가하고, 어느 부분을 개선해야 할지 알고 싶다"

**Emotional Jobs**:
- 내 Generator가 정말 "좋은" 결과물을 만드는지 자신감 가지기
- 팀과 경영진에게 객관적 근거로 성과를 보여주기
- 경쟁(다른 Generator)에서 우위 입증

**Functional Jobs**:
- Generator 수정 전후 스펙 비교 평가
- 약점 endpoint 식별
- 모델별 성능 격차 측정
- 회귀 테스트 자동화

### 2.6 Current Workflow (현재 워크플로우)

```
1. Generator 로직 수정 (프롬프트 개선, 필드 매핑 논리 등)
   ↓
2. Swagger 생성 후 수동 검토
   - endpoint description 읽기 (정성)
   - 3-5개 endpoint 샘플로 LLM 호출해보기 (수동 API 호출)
   - "뭔가 더 나은 것 같다" or "별 차이 없다" (직관)
   ↓
3. 다른 모델(GPT-3.5, GPT-4 등) 재테스트 (반복)
   ↓
4. 팀/PM에 "개선했습니다" 보고 (근거 약함)
   ↓
5. 2주 후, 회귀 이슈 발생 → 수동 재테스트 (피로)
```

**비용**: 주당 3-4시간 (Generator 개발 타임의 20-30%)

### 2.7 Desired Workflow (바람직한 워크플로우)

```
1. Generator 로직 수정
   ↓
2. Evaluator UI에 Swagger 드롭
   ↓
3. 1-2분 내 정적 진단 확인 (Description/Schema 품질)
   ↓
4. [평가 시작] → 30초-2분 내 동적 평가 완료
   ↓
5. 6축 레이더로 모델별 점수 즉시 확인
   ↓
6. 약점 endpoint 드릴다운 → "왜 실패했나?" 원인 분석
   - LLM raw 응답 확인
   - Judge 평가 이유 (예: "status enum 위반")
   ↓
7. Generator 프롬프트 or description 수정 결정
   ↓
8. [재평가] → 점수 변화 추적
   ↓
9. 최종 결과 PNG/Markdown 익스포트 → 팀 공유
```

**소요 시간**: 10-15분 (기존 대비 70-80% 단축)

---

## 3. Secondary: API 설계자/플랫폼팀 (API-Designer)

### 3.1 페르소나 프로필

**이름**: 이애피팀 (Lee API-Team)  
**조직**: API 플랫폼 팀 / 개발자 경험팀  
**경력**: 6-10년 (L3-L4)  
**전문성**: RESTful 설계 원칙, OpenAPI 표준, API 거버넌스, 팀 리더십

### 3.2 배경 및 동기

- **현재 업무**: 사내 공개 API 10+ 프로젝트의 품질 관리 + Swagger 리뷰
  - 월 1회 설계 리뷰 회의 개최
  - 각 팀의 Swagger 컴플라이언스 체크
  - 문제: "이 description이 왜 중요한지?" 정성적 설명만 가능
- **최근 이슈**: 
  - API 팀들이 description 작성을 귀찮아함 (근거 부족)
  - LLM 기반 도구(슬랙봇, 개발자 어시스턴트)가 API 호출할 때 틀리는 케이스 발생
  - 회사의 "LLM-friendly API" 구축 전략이 있지만 측정 기준 부재

### 3.3 Goals

**근본 목표**:
- 사내 API 포트폴리오 전체가 LLM 친화적이고 일관성 있도록 만들기

**실행 목표**:
1. Swagger 품질 회의에서 정량 근거 제시 (정성 설득 → 정량 검증)
2. "좋은 description"의 정의를 구체화 (가이드라인 도출)
3. 팀별 endpoint description 작성 기준 설정
4. 월간 API 품질 대시보드 구축 (추세 추적)

### 3.4 Pain Points

| Pain Point | 심각도 | 현재 대처 |
|-----------|-------|---------|
| Description 작성 강제 근거 부족 | 🔴 높음 | "LLM이 읽기 쉽도록" (추상적) → 무시당함 |
| API 팀별 품질 격차 측정 불가 | 🔴 높음 | 정성 리뷰만 (주관, 시간 많음) |
| "좋은 설계"의 정의 추상적 | 🟡 중간 | Best practice 자료 배포 (효과 미미) |
| LLM 도구 실패 근본 원인 분석 불가 | 🟡 중간 | "description을 더 자세히" (피상적) |
| 회의 자료 준비 수작업 | 🟡 중간 | 매번 샘플 예시 수동 작성 |

### 3.5 JTBD

**Primary Job**: "API 포트폴리오의 LLM 호환성을 정량으로 진단하고, 팀별 개선 방향을 정의하고 싶다"

**Emotional Jobs**:
- API 품질 관리자로서 데이터 기반 리더십 보이기
- 팀들을 설득할 객관적 근거 확보 (감정 갈등 회피)
- 장기적 트렌드 추적으로 전략 입증

**Functional Jobs**:
- API 포트폴리오 전체 일괄 평가
- 팀별 성과 비교 (경쟁 자극, 신뢰 구축)
- 월별/분기별 진도 추적
- 설계 가이드 도출 (구체적 정량 기준)

### 3.6 Current Workflow

```
1. 월 1회 설계 리뷰 회의 준비
   ↓
2. 각 팀의 Swagger 수동 검토
   - description 길이, 용어 일관성 (정성)
   - 샘플 endpoint 3-5개 수동 LLM 테스트 (시간 많음)
   ↓
3. 회의 중 논의 ("이 description이 더 자세해야 합니다")
   - 설득력 약함
   - 팀 반발 ("왜 중요한가?")
   ↓
4. 다음 월 회의에서 같은 이슈 반복
   ↓
5. 수동 추적만 가능 (대시보드 없음, 추세 파악 어려움)
```

**비용**: 월 4-6시간 (준비 + 회의)

### 3.7 Desired Workflow

```
1. Evaluator에 모든 팀의 Swagger 목록 import (또는 자동 연동)
   ↓
2. [일괄 평가 실행] → 백그라운드 완료
   ↓
3. 다음날, 대시보드 확인
   - 팀별 6축 점수 비교 테이블
   - 월별 추세 그래프
   - 약점 팀 상단 표시
   ↓
4. 회의 자료 준비 (PNG 내보내기)
   ↓
5. 회의 중 정량 근거 제시
   - "팀 A는 Endpoint Selection 85점, 팀 B는 65점"
   - "이달 평균 점수 78점 → 다음달 목표 82점"
   ↓
6. 각 팀에 구체적 개선 피드백 (예: "Description Quality는 좋은데 Schema Clarity 47점")
   ↓
7. 월별 대시보드 자동 생성 (진도 추적)
```

**소요 시간**: 월 1-2시간 (대시보드 자동화로 50% 단축)

---

## 4. 페르소나별 사용 시나리오

### 4.1 Scenario 1: Gen-Dev의 회귀 검증 (주 단위)

**상황**: Generator 팀이 "description 보충" 개선을 마침  
**목표**: 전체 Swagger의 LLM 친화성 스코어 변화 측정

**스텝**:
```
[회귀 검증 세션 - 소요시간 10분]

0. 사전: 최신 Swagger YAML 다운로드
   
1. Evaluator 열기 → Swagger 드롭 (15초)
   
2. 자동 정적 진단 확인 (1분)
   - Description Quality: 72점 → 목표 80+
   - Schema Clarity: 68점 → 아직 낮음
   
3. x-question 자동 보충 결과 검수 (2-3분)
   - 35개 endpoint, 28개는 자동 생성 제안
   - 문제 케이스 2-3개 수동 수정
   - 나머지 "OK" 클릭
   
4. 평가 Config (1분)
   - LLM endpoint: https://llm-api.company.com
   - 모델: gpt-4, gpt-4-turbo, claude-3-sonnet
   - 반복: 3회
   
5. [평가 시작] (2-3분 대기)
   - 35 endpoint × 3 model × 3 repeat = 315 호출
   - UI에서 진행도 시각화 (endpoint 13/35, gpt-4 완료, gpt-4-turbo 진행중)
   
6. 결과 확인 (2-3분)
   - 총점: gpt-4 76점, gpt-4-turbo 74점, claude 71점
   - 레이더 보기: 모든 모델이 "A5 Argument Plausibility"에서 약함
   - endpoint 히트맵: payment 관련 3개 endpoint가 전 축에서 약함
   
7. 약점 분석 (2-3분)
   - payment/create_payment endpoint 드릴다운
   - x-question: "결제 요청 생성 (금액, 통화, 고객ID 필수)"
   - gpt-4 응답: currency="USD" (올바름) vs currency="usd" (enum 위반) → Judge 평가
   - 이유: Schema에 enum: ["USD", "EUR"]인데 소문자 입력
   - Generator 프롬프트 개선: "enum 값은 정확히 명시된 케이싱으로"
   
8. 재평가 (선택, 2분)
   - Generator 수정 후 Swagger 다시 드롭
   - 같은 config로 [평가 재실행]
   - 점수 변화 비교: 71점 → 74점 (+3)
   
9. 결과 내보내기
   - PNG: 레이더 차트 (before/after) → Slack에 공유
   - Markdown: 상세 리포트 → 팀 위키 저장
```

**Outcome**: Generator 개선의 객관적 증거 확보 + 다음 개선 방향 명확화

---

### 4.2 Scenario 2: API-Designer의 월간 리뷰 (월 단위)

**상황**: 월간 API 품질 리뷰 회의 준비  
**목표**: 5개 팀의 Swagger 포트폴리오 평가 결과 정리 및 회의 자료 준비

**스텝** (회의 1일 전):
```
[월간 평가 세션 - 소요시간 30분]

0. 준비 단계 (사전)
   - 5개 팀의 최신 Swagger YAML 수집
   - 팀별 약속된 x-question 표준 확인
   
1. 일괄 평가 설정 (5분)
   - Evaluator 다중 파일 드롭 (또는 zip 업로드)
   - 5개 파일 × 50개 endpoint = 250개 endpoint 한번에 수집
   - 자동 정적 진단 완료 (UI 즉시 표시)
   
2. 평가 구성 (2분)
   - LLM endpoint / API Key (shared, sessionStorage)
   - 모델: gpt-4, gpt-4-turbo (내부 standard)
   - 반복: 1회 (시간 효율, 5분 내 완료)
   
3. [평가 실행] (5분 대기)
   - 250 endpoint × 2 model × 1 repeat = 500 호출
   - UI 진행도: Team A 50/50 완료, Team B 35/50, ...
   - 부분 실패 있으면 재시도 옵션
   
4. 결과 분석 (10분)
   - 팀별 종합 점수 비교 테이블 자동 생성
     ```
     Team A: 78점 (↑2 from 76)
     Team B: 65점 (↓3 from 68) ← 주의
     Team C: 82점 (↑4 from 78)
     Team D: 71점 (new)
     Team E: 76점 (stable)
     ```
   - 6축별 팀 간 비교 히트맵
   - 약점 축: 모든 팀 "A6 Refusal/Disambiguation" 낮음 (avg 58점)
   
5. 드릴다운 분석 (10분)
   - Team B가 감소한 이유 조사
     - endpoint "GET /users/{id}" 드릴다운
     - x-question 변경됨 ("사용자 상세 조회" → "특정 사용자의 모든 정보 조회")
     - Schema는 안 바뀜 → Description Quality만 개선, Argument Plausibility는 의도 모호로 하락
   - 팀에 피드백: "description을 더 구체적으로 (예: 반환되는 필드 명시)"
   
6. 회의 자료 준비 (3-5분)
   - PNG 다중 내보내기
     - 팀별 6축 비교 레이더
     - 종합 점수 추이 그래프
     - 약점 축 상세 (A6)
   - Markdown 리포트 (자동 생성)
     - 각 팀 요약 (점수 + 개선 제안)
     - 산업 벤치마크 비교 (옵션)
```

**회의 중 (30분)**:
```
[월간 리뷰 회의]

1. 전체 현황 (5분)
   - PNG 레이더 + 추이 그래프 표시
   - "평균 75점 → 목표 78점 for next month"
   
2. 팀별 리뷰 (20분)
   - Team B 감소 원인 분석 및 피드백
   - Team C 상승 사례 공유 (모범 사례 전파)
   - 공통 약점(A6) 논의
     - 원인: ambiguous endpoint 많음 (예: /items vs /products)
     - 개선책: Schema에 "discriminator" 추가 가이드 공유
   
3. 다음 달 계획 (5분)
   - A6 축 전체 +10점 목표 (팀별 분담)
   - Team B 회복 목표
```

**Outcome**: 정량 기반 리더십 + 구체적 피드백 + 팀 간 학습 촉진

---

### 4.3 Scenario 3: 신규 Generator 평가 및 멀티 프로바이더 검증 (평가 직후)

**상황**: 새로운 외부 Generator 도입 검토 + Gemini API 호환성 검증  
**목표**: 기존 Generator와 신규 Generator의 LLM 친화성 비교, OpenAI vs Gemini 성능 차이 평가

**스텝** (1시간):
```
[Generator 비교 평가]

1. 기존 Generator Swagger 준비
   - 같은 API 명세를 기존 Generator로 생성
   - Swagger-old.yaml 다운로드
   
2. 신규 Generator Swagger 준비
   - 동일 API 명세를 신규 Generator로 생성
   - Swagger-new.yaml 다운로드
   
3. Evaluator 열기 → 두 파일 순차 평가
   - Session 1: Swagger-old 드롭 → 정적 진단 + 동적 평가 (10분)
   - Session 2: Swagger-new 드롭 → 정적 진단 + 동적 평가 (10분)
   
4. 비교 분석
   - 정적: 
     - A1 (Description): old 72 vs new 78 (+6) ← 신규가 더 상세
     - A2 (Schema): old 68 vs new 75 (+7) ← 신규가 enum/format 더 명시
   - 동적:
     - A3 (Selection): old 92 vs new 94 (+2)
     - A4 (Args Coverage): old 88 vs new 91 (+3)
     - A5 (Plausibility): old 78 vs new 82 (+4)
     - A6 (Refusal): old 65 vs new 72 (+7) ← 신규가 OOS 거부 더 잘함
   
5. 결론: "신규 Generator는 전 축에서 우위" → 도입 권고

```

---

## 5. 페르소나별 성공 지표

### 5.1 Gen-Dev 성공 지표

| 지표 | 목표 | 측정 방법 |
|------|------|---------|
| **회귀 검증 사이클 시간** | 주 1회 이상 (< 15분) | Evaluator 사용 로그 |
| **Generator 개선 후 점수 상승** | 평균 +3점 (반복마다) | 평가 히스토리 |
| **사용자 만족도** | 4/5점 이상 | 월간 설문 (간단 1-2문) |
| **드릴다운 활용도** | 평가의 50% 이상 드릴다운 | UI 클릭 로그 |

### 5.2 API-Designer 성공 지표

| 지표 | 목표 | 측정 방법 |
|------|------|---------|
| **회의 준비 시간 단축** | 월 50% 감소 (6시간 → 3시간) | 자체 보고 |
| **팀 feedback 구체성** | 정량 기반 피드백 100% | 회의 기록 |
| **포트폴리오 평균 점수** | 월 +2점 추이 | 월별 평가 결과 |
| **가이드라인 채택도** | 팀 80% 이상 인지 | 분기 조사 |

---

## 6. 관계도 및 Stakeholders

```
┌─────────────────────────────────────────────────────┐
│ Evaluator 사용자 생태                               │
├─────────────────────────────────────────────────────┤
│                                                     │
│  Gen-Dev (Primary)                                 │
│  ├─ Generator 로직 개발                            │
│  ├─ Swagger 회귀 검증                              │
│  └─ LLM Function Calling 정확도 피드백             │
│                                                     │
│  API-Designer (Secondary)                          │
│  ├─ Swagger 품질 거버넌스                          │
│  ├─ 월간 평가 및 리뷰                              │
│  └─ 팀별 설계 가이드 도출                          │
│                                                     │
│  간접 사용자 (피드백 수신자)                       │
│  ├─ API 개발팀 (각 endpoint description 개선)    │
│  ├─ 경영진 (Generator 도입/투자 결정)             │
│  └─ LLM 팀 (사내 LLM 게이트웨이 운영)             │
│                                                     │
└─────────────────────────────────────────────────────┘
```

---

## 7. 페르소나 간 Conflict & Alignment

### 7.1 Potential Conflict

| 상황 | Gen-Dev 입장 | API-Designer 입장 | 해결 방안 |
|------|------------|-----------------|---------|
| **빠른 평가 vs 정확도** | 빠름 우선 (회귀 검증) | 정확함 우선 (회의 자료) | 반복 횟수 선택지 제공 (1/3/5회) |
| **저장 기능 필요성** | 필요 (세션 비교) | 매우 필요 (월간 추이) | v1: sessionStorage, v2: opt-in 저장 |
| **API Key 관리** | 개인 키 (자신의 Generator) | 팀 공유 키 (전사 평가) | shared vs personal 모드 분리 |

### 7.2 Alignment

- **공통 목표**: "LLM-friendly Swagger" 측정 및 개선
- **상호 의존성**: Gen-Dev의 개선 → API-Designer가 더 나은 자료로 회의 진행
- **피드백 루프**: API-Designer의 팀 피드백 → Gen-Dev의 Generator 개선 아이디어 제공

---

## 8. 페르소나별 온보딩 가이드

### 8.1 Gen-Dev 온보딩

**첫 사용 (15분 predicted)**:
1. Swagger 드롭 (1분)
2. 자동 정적 진단 설명 (2분) - "왜 A1/A2가 중요한가"
3. x-question 자동 보충 이해 (2분) - "누가, 왜 생성했는가"
4. 평가 Config 안내 (2분) - "반복이 뭐고, 왜 선택지가 3개인가"
5. 결과 해석 (5분) - "6축 중 약점 찾는 방법"
6. 드릴다운 활용 (3분) - "Judge 평가 이유 읽고 Generator 수정하기"

**학습 자료**:
- Quick Start (1페이지)
- 6축 정의 비디오 (3분)
- 실제 사례 (Generator 개선 전후 비교 PDF)

### 8.2 API-Designer 온보딩

**첫 사용 (20분 predicted)**:
1. 다중 Swagger 일괄 드롭 (2분)
2. 정적 진단 대시보드 이해 (3분) - "팀별 비교 읽는 법"
3. 동적 평가 Config (2분) - "공유 키, 모델 선택"
4. 결과 해석 (8분) - "레이더, 테이블, 히트맵, 드릴다운"
5. 내보내기 (2분) - "회의 자료 준비"
6. 대시보드 기초 (3분) - "월별 추이, 팀 비교" (v1에서는 수동, v2에서 자동화)

**학습 자료**:
- 월간 리뷰 워크플로우 (1페이지)
- 팀 피드백 템플릿 (자동 생성 예시)
- 설계 가이드라인 (결과 기반, 구체적)

---

## 9. 장기 페르소나 진화

### 2026년 2분기 (v1.0 출시)
- **Gen-Dev**: 기본 회귀 검증만 가능
- **API-Designer**: 월간 일괄 평가만 가능

### 2026년 3분기 (v1.1 개선)
- **Gen-Dev**: sessionStorage 내 세션 비교 (같은 브라우저 탭에서만)
- **API-Designer**: 드릴다운 개선 (더 깊은 분석)

### 2026년 4분기 (v2.0 고도화)
- **Gen-Dev**: 결과 저장소 도입 → 생성기별 장기 추적
- **API-Designer**: 자동 대시보드 + 팀별 alert
- **새로운 페르소나**: DevOps/CI-CD 엔지니어 (CI 통합)

---

## 10. 문서 참조

- **01-prd.md**: 전체 context
- **03-architecture.md**: Gen-Dev/API-Designer의 기술 상호작용
- **06-screens.md**: 각 페르소나의 UI 경로 상세
- **09-risks.md**: 페르소나 adoption 리스크
