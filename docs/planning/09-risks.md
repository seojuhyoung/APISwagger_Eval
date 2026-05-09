# 09-risks.md — Risk Register & Mitigation Strategy

**프로젝트**: Swagger LLM 친화성 평가 도구  
**작성일**: 2026-05-05  
**참조**: 09-risks README (매월 갱신)

---

## 1. 위험 관리 프레임워크

### 1.1 위험 평가 기준

```
Impact × Probability = Risk Level

Impact:  Critical(5) | High(4) | Medium(3) | Low(2) | Negligible(1)
Probability: Almost certain(5) | Likely(4) | Possible(3) | Unlikely(2) | Rare(1)

Risk Level:
  > 15: Red (즉각 대응)
  10-14: Orange (주시)
  5-9: Yellow (계획 수립)
  < 5: Green (모니터링)
```

### 1.2 위험 구분

| 카테고리 | 설명 | 예시 |
|---------|------|------|
| **기술** | 구현 불가능성 | LLM 호출 지연 |
| **시장** | 수요 부재 | Generator팀 미채택 |
| **운영** | 배포/지속성 | Vercel 가동 중단 |
| **보안** | 데이터 위험 | API Key 유출 |
| **인적** | 리소스 부족 | Frontend dev 퇴사 |

---

## 2. 기술적 위험 (Technical)

### 2.1 RISK-T1: LLM Gateway 지연/불안정성

| 항목 | 내용 |
|------|------|
| **설명** | 사내 LLM gateway가 느리거나 불안정 → 평가 완료 시간 증가, 사용자 경험 악화 |
| **확률** | Likely (4) — LLM 로드는 예측 가능하지만 spike 가능 |
| **영향** | High (4) — 핵심 기능 장애 |
| **Risk Level** | 16 (Red) |

**현재 상태**:
- LLM gateway는 팀 X가 운영 (약 99% uptime)
- Peak hours (9-11am, 2-4pm) 응답시간 3-5초
- Timeout 발생 월 ~10회

**완화책**:

1. **Timeout 전략**
   - Default: 30s per request
   - Configurable: 사용자 선택 가능
   - Exponential backoff retry (1s, 2s, 4s)
   - Max 3 retries → fail

2. **Caching** (v1.1)
   - Same question + same model + same endpoint → cache result
   - TTL: 1시간 (sessionStorage)
   - Reduces repetitive calls by ~30%

3. **Local LLM fallback** (v2.0)
   - Small local model (e.g., Ollama) 옵션
   - Offline mode for demo/testing
   - Lower accuracy but ensures UX

4. **Monitoring**
   - Gateway health check (weekly)
   - Alert if p99 latency > 10s
   - Communication with LLM team

**책임자**: Backend specialist  
**검토 주기**: Monthly  
**상태**: Monitored

---

### 2.2 RISK-T2: Browser sessionStorage 용량 초과

| 항목 | 내용 |
|------|------|
| **설명** | 큰 Swagger (100+ endpoints) 또는 장시간 평가 시 sessionStorage 5-10MB 제한 도달 |
| **확률** | Possible (3) — 현재 예상 <50 endpoints |
| **영향** | High (4) — 데이터 손실, 평가 실패 |
| **Risk Level** | 12 (Orange) |

**현재 상태**:
- 평균 Swagger: 35 endpoints
- 평균 sessionStorage 사용: ~2MB
- 최악의 경우: 100 endpoints × 3 models × 3 reps = 15MB

**완화책**:

1. **Size estimation** (v1.0)
   - Spec intake 시 예상 크기 계산
   - > 8MB → warning "Large spec"
   - > 10MB → recommend splitting

2. **Compression** (v1.1)
   - LZ-string library (2KB)
   - Compress before store: ~50% reduction
   - Automatic on read

3. **Cleanup** (v1.0)
   - Auto-delete previous results (keep last 2)
   - Clear aged evaluations (> 24h)

4. **Graceful degradation**
   - If quota exceeded → offer partial export
   - Suggest using v2 persistence (when ready)

**책임자**: Frontend specialist  
**검토 주기**: Per evaluation  
**상태**: Mitigated

---

### 2.3 RISK-T3: Swagger 파싱 오류 (3.0/2.0 수용 압력)

| 항목 | 내용 |
|------|------|
| **설명** | 사용자가 OpenAPI 3.0/2.0 제출 → 파싱 실패 → 불만 |
| **확률** | Likely (4) — 외부 Generator도 사용할 수 있으면 3.0 제출 가능 |
| **영향** | Medium (3) — 기능 제약이지만 명확한 error message |
| **Risk Level** | 12 (Orange) |

**현재 상태**:
- @scalar/openapi-parser는 3.0/2.0 지원 가능
- 하지만 x-question (3.1 custom extension) 누락 → 의미 없음
- 정책: 3.1만 지원

**완화책**:

1. **Clear messaging** (v1.0)
   - Error: "OpenAPI 3.1 only. Upgrade with tool X"
   - Link to migration guide
   - Example: swagger-converter.io

2. **Defer support** (v3.0)
   - v3에서 3.0 지원 재검토
   - 그때까지 가이드만 제공

3. **Community feedback**
   - Track 3.0 request frequency
   - If > 20% of submissions → reconsider

**책임자**: PM  
**검토 주기**: Quarterly  
**상태**: Accepted (정책)

---

### 2.4 RISK-T4: LLM 응답 파싱 실패

| 항목 | 내용 |
|------|------|
| **설명** | LLM이 예상 format (JSON function_call) 안 주면 score 계산 불가 |
| **확률** | Possible (3) — 새로운 모델 또는 프롬프트 변경 시 가능 |
| **영향** | Medium (3) — 일부 endpoint 평가 불가 |
| **Risk Level** | 9 (Yellow) |

**현재 상태**:
- Zod schema로 response validate
- 실패 시 400 error 반환

**완화책**:

1. **Better prompting** (v1.0)
   - System prompt 명확화: "You MUST call a function"
   - Function call = "auto" (not "none")

2. **Error handling** (v1.0)
   - Validation 실패 → task fail (mark as error)
   - User가 [Retry] 선택 가능
   - Fallback: score = 0 (conservative)

3. **Logging** (v1.0)
   - 파싱 실패 케이스 수집 (aggregate)
   - Alert if failure rate > 5%

4. **Model-specific tuning** (v1.1)
   - Different prompts per model
   - GPT vs Claude: different function call format

**책임자**: Backend specialist  
**검토 주기**: Monthly  
**상태**: Mitigated

---

## 3. 시장 위험 (Market)

### 3.1 RISK-M1: Generator 팀 미채택

| 항목 | 내용 |
|------|------|
| **설명** | 주 target (Gen-Dev)가 도구를 쓰지 않음 → ROI 0 |
| **확률** | Possible (3) — 도구의 가치가 명확하지만 인지도 낮음 |
| **영향** | Critical (5) — 프로젝트 취지 실패 |
| **Risk Level** | 15 (Red) |

**현재 상태**:
- Generator 팀: 현재 수동 테스트만 함
- 통증: 주당 3-4시간 소모
- 우리 도구 가치 제안: 주당 15분 (70% 감소)

**완화책**:

1. **Alignment 사전 확보** (v1.0)
   - 출시 전 Generator 팀과 1회 kickoff
   - 요구사항 확인: 2-3 features 사용자가 직접 선택
   - Feedback loop 명확화

2. **Early access** (출시 1주)
   - Beta group: Generator 팀 + 1 API team
   - Weekly check-in (pain points)
   - Rapid iteration (1-2주 단위)

3. **Onboarding** (출시 직후)
   - 30분 guided demo
   - Slack channel 전용 support
   - 첫 3회 evaluation까지 옆에서

4. **Success metrics** (월간)
   - "도구 사용했나" (binary)
   - "시간 절약" (self-reported)
   - "점수 개선 효과" (실제 데이터)
   - If adoption < 50% by month 2 → pivot discussion

5. **Pivot options** (if adoption fails)
   - API-Designer 중심으로 재포지셔닝
   - CI integration 중심 (자동화)
   - 단순 API 품질 검증 도구로 축소

**책임자**: PM + Gen-Dev Liaison  
**검토 주기**: Weekly (첫 2주), then monthly  
**상태**: Active monitoring

---

### 3.2 RISK-M2: 6축 진단이 실제 LLM 성능과 괴리

| 항목 | 내용 |
|------|------|
| **설명** | 우리 6축 점수가 높지만 실제 LLM 호출은 실패 (또는 그 반대) → 신뢰도 문제 |
| **확률** | Possible (3) — 새로운 모델/버전에서 가능 |
| **영향** | High (4) — 도구 신뢰도 추락 |
| **Risk Level** | 12 (Orange) |

**현재 상태**:
- 6축은 학술 + 업계 best practice 기반
- 하지만 우리 특정 LLM + endpoint 조합에선 미검증

**완화책**:

1. **Validation study** (v1.0 출시 후 1개월)
   - 20개 "좋은 spec" (우리 점수 80+)
   - 실제 Generator 결과와 cross-check
   - Correlation coefficient 계산 (target: > 0.7)
   - 결과 공개 (투명성)

2. **Axis weighting 조정** (v1.1)
   - 만약 A5 (Plausibility) score가 실제와 안 맞음
   - Weight 조정 (30% → 10%)
   - Re-validation

3. **Disclaimer** (v1.0)
   - "Experimental tool, scores may not reflect all LLM models"
   - "Use for relative comparison, not absolute judgment"
   - Link to validation study

4. **Feedback loop** (ongoing)
   - Users: "이 endpoint 점수는 틀렸다" 제보
   - Collect 5+ 케이스 → re-investigate

**책임자**: PM + Backend specialist  
**검토 주기**: Monthly (first 3 months), then quarterly  
**상태**: Planned validation

---

## 4. 운영 위험 (Operational)

### 4.1 RISK-O1: Vercel 중단 또는 가동 중단

| 항목 | 내용 |
|------|------|
| **설명** | 배포 플랫폼 장애 → 도구 완전 이용 불가 |
| **확률** | Rare (1) — Vercel SLA 99.9% |
| **영향** | High (4) — 모든 사용자 영향 |
| **Risk Level** | 4 (Green) |

**현재 상태**:
- Vercel SLA: 99.9% (약 7시간/월 downtime 허용)
- 역사: 드물지만 2-3회/년 Regional 장애

**완화책**:

1. **Monitoring** (v1.0)
   - Status page 연동 (vercel.status.io)
   - Slack alert (if unavailable > 5min)

2. **Graceful degradation** (v1.1)
   - Offline mode: 저장된 결과 보기만 (read-only)
   - IndexedDB backup (sessionStorage 외추가)

3. **DR plan** (v2.0)
   - Secondary region (AWS Lambda us-west)
   - Route53 failover
   - RTO: 15 minutes

4. **Communication**
   - Status page 자동 업데이트
   - Slack #status (if > 30min)
   - Post-mortem (if > 1hour)

**책임자**: DevOps/Platform  
**검토 주기**: Quarterly (SLA review)  
**상태**: Accepted (Vercel SLA)

---

### 4.2 RISK-O2: 사내 LLM gateway API 변경

| 항목 | 내용 |
|------|------|
| **설명** | LLM 팀이 /v1/chat/completions format 변경 → 호환성 깨짐 |
| **확률** | Unlikely (2) — 표준 OpenAI format (변경 비용 높음) |
| **영향** | High (4) — 모든 평가 불가 |
| **Risk Level** | 8 (Yellow) |

**현재 상태**:
- LLM gateway: OpenAI 호환 (표준화됨)
- Change request: 필요 시 3주 notice

**완화책**:

1. **Formal SLA** (v1.0)
   - LLM 팀과 API contract 정의
   - Format change 최소 4주 notice
   - Backward compatibility 1개월 보장

2. **Version negotiation** (v1.0)
   - Accept: model parameter로 버전 지정
   - /v1/chat/completions?version=2026-05

3. **Testing** (ongoing)
   - Weekly health check (GET /v1/models)
   - Automatic format detection
   - Fallback: cached results

4. **Communication**
   - Slack #llm-api-changes (subscribe)
   - Quarterly sync with LLM team

**책임자**: Backend specialist + LLM Team Liaison  
**검토 주기**: Monthly  
**상태**: Planned

---

## 5. 보안 위험 (Security)

### 5.1 RISK-S1: API Key 유출 (XSS)

| 항목 | 내용 |
|------|------|
| **설명** | 사용자 API Key가 XSS 공격으로 탈취 → LLM API 무단 사용 |
| **확률** | Possible (3) — 모든 web app이 XSS 대상 가능 |
| **영향** | Critical (5) — 기밀 API 노출, 비용 폭증 |
| **Risk Level** | 15 (Red) |

**현재 상태**:
- API Key는 sessionStorage 저장 (XSS 대상)
- XSS 공격은 일반적 위협

**완화책**:

1. **Input sanitization** (v1.0)
   - DOMPurify 또는 native sanitize
   - Never dangerouslySetInnerHTML
   - React auto-escaping 기본

2. **CSP header** (v1.0)
   - Content-Security-Policy: script-src 'self'
   - Reject external scripts
   - Nextjs.config에 설정

3. **HTTPS only** (v1.0)
   - enforce: Strict-Transport-Security
   - HSTS preload list 등록

4. **API Key rotation** (v1.1)
   - 사용자: 세션 종료 후 재인증
   - LLM gateway: key rotation 주 1회 (사내 정책)

5. **Monitoring** (v1.0)
   - Alert: unusual API calls (unusual endpoint, high frequency)
   - Throttle: rate limit per API key (gateway 책임)

6. **Education** (v1.0)
   - Documentation: "Key is stored in sessionStorage"
   - Warning: "Don't share this tab with untrusted users"

**책임자**: Security team (review) + Frontend specialist (impl)  
**검토 주기**: Quarterly  
**상태**: Mitigated

---

### 5.2 RISK-S2: Swagger 스펙 유출 (서버 저장)

| 항목 | 내용 |
|------|------|
| **설명** | 고객 API 스펙(기밀)이 서버에 저장되면 유출 가능성 증가 |
| **확률** | Unlikely (2) — v1은 저장 안 함 (정책) |
| **영향** | Critical (5) — 고객 기밀 유출 |
| **Risk Level** | 10 (Orange) |

**현재 상태**:
- v1.0: 저장 안 함 (sessionStorage only)
- v2.0에서 저장 검토 예정

**완화책**:

1. **Encryption at rest** (v2.0)
   - S3: SSE-KMS (customer-managed key)
   - Database: column-level encryption
   - Key rotation: 3개월마다

2. **Access control** (v2.0)
   - Least privilege (default deny)
   - User can only see own results
   - Audit log (who accessed when)

3. **Data retention policy** (v2.0)
   - Auto-delete: 30days (기본)
   - User override: 더 짧게 가능
   - Secure wipe: 암호화 key 폐기

4. **Compliance** (v2.0)
   - GDPR consent (if EU user)
   - Data processing agreement (DPA)
   - Right to deletion (GDPR Art 17)

5. **Anonymization** (optional)
   - Remove sensitive field names from scores
   - Keep only: endpoint path + scores
   - More privacy, less insight

**책임자**: Security team + PM  
**검토 주기**: Before v2.0 persistence launch  
**상태**: Planned for v2.0

---

## 6. 인적 위험 (Human)

### 6.1 RISK-H1: Frontend 개발자 부재

| 항목 | 내용 |
|------|------|
| **설명** | 주 Frontend 개발자 퇴사 → 프로젝트 지연 |
| **확률** | Unlikely (2) — 팀은 안정적 |
| **영향** | Critical (5) — MVP 지연 3-4주 |
| **Risk Level** | 10 (Orange) |

**현재 상태**:
- 주 개발자: 1명 (이 프로젝트)
- Backup: 없음

**완화책**:

1. **Documentation** (v1.0 진행 중)
   - 아키텍처 문서 매일 갱신 (이 파일들)
   - Code comments (복잡한 로직)
   - Runbook (배포, troubleshoot)

2. **Knowledge transfer** (v1.0 진행 중)
   - 월 1회 Design review (팀)
   - Pair programming 1회/주 (if possible)
   - Code review 강화 (모든 PR)

3. **Cross-training** (v1.1)
   - Backend specialist가 Next.js 기초 학습
   - Shared ownership 5-10% (중요한 부분만)

4. **Onboarding 자동화**
   - Docker dev setup
   - npm scripts (common tasks)
   - GitHub issue templates (consistency)

**책임자**: Engineering lead + HR  
**검토 주기**: Monthly  
**상태**: Mitigated

---

## 7. 망하는 기획 4요건 자가검증

### 명제: Swagger LLM-Friendliness Evaluator는 성공할 것인가?

---

### 7.1 요건 (a): 시장 존재 (Market Exists)

**질문**: "우리 고객(Gen-Dev, API-Designer)이 이 문제를 정말 겪고 있는가?"

**증거**:

| 신호 | 점수 |
|------|------|
| Gen-Dev: 주당 3-4시간 수동 테스트 | ✅✅✅ 통증 확실 |
| API-Designer: description 품질 회의 정성적 | ✅✅ 통증 있지만 확실성 낮음 |
| LLM 기반 도구 도입 사내 경향 | ✅✅ 바람직하지만 긴급 아님 |
| BFCL/ToolBench 등 벤치마크 활성 | ✅✅ 산업 추세 있음 |

**종합 평가**: **✅ 시장 존재 (PASS)**

- Gen-Dev는 명확한 통증
- API-Designer는 보조 시장
- 회사의 LLM 전략과 정렬

**리스크 평가**:
- ⚠️ API-Designer 채택이 낮을 가능성 → v1은 Gen-Dev 중심

---

### 7.2 요건 (b): 차별화 (Differentiation)

**질문**: "우리만 할 수 있는 것이 있는가? 경쟁자가 있는가?"

**우리의 차별화**:

| 차별화 요소 | 경쟁자 | 우위 |
|-----------|--------|------|
| BYO-Spec (임의 OpenAPI) | BFCL (고정 함수셋) | ✅ 우위 |
| x-question 자동 보충 | 모두 없음 | ✅ 유일 |
| 정적 + 동적 + Judge 결합 | Spectral (정적만) | ✅ 우위 |
| 6축 다차원 레이더 | 많은 도구 단일 점수 | ✅ 우위 |
| 사내 LLM 통합 | 대부분 OpenAI only | ✅ 우위 |
| 서버리스 (기밀 보호) | 많은 도구 저장 | ✅ 우위 |

**종합 평가**: **✅ 차별화 명확 (PASS)**

- 최소 3개 축에서 명확한 우위
- 외부 경쟁자 없음 (사내 도구)
- 특정 LLM 워크플로우에 최적화

**리스크 평가**:
- ⚠️ 경쟁자 출현 (BFCL이 BYO-Spec 지원) → 관찰 필요
- ⚠️ 실제 가치(점수 정확도) 검증 필요

---

### 7.3 요건 (c): 실행력 (Execution)

**질문**: "우리가 정말 v1.0을 8주에 만들 수 있는가?"

**리스크 분석**:

| 항목 | 우려도 | 이유 |
|------|--------|------|
| **기술 선택** | 낮음 | Next.js + React 19 + Zustand = 표준화됨 |
| **라이브러리** | 낮음 | @scalar, Recharts, shadcn/ui = 모두 성숙 |
| **팀 경험** | 낮음 | Frontend dev L3 + TypeScript 경험 있음 |
| **LLM 통합** | 중간 | 사내 gateway 정보 부족 → kickoff에서 확인 |
| **Zod 타입** | 낮음 | 기존 프로젝트에서 사용 경험 있음 |
| **배포** | 낮음 | Vercel = Next.js 최적화, 설정 거의 0 |

**8주 타임라인**:

```
Week 1-2: Setup + Parsing → 2주 (여유 있음)
Week 3-4: UI + Static → 2주 (중간 난이도)
Week 5-6: Evaluation + Scoring → 2주 (핵심, 일정 압박)
Week 7-8: Results + Polish → 2주 (UI 마무리, 충분)

Total: 8주 realistic ✅ (버퍼 0주)
```

**종합 평가**: **✅ 실행 가능 (PASS)**

- 기술 스택 성숙도 높음
- 팀 역량 적절함
- 타임라인 타이트하지만 가능

**리스크 평가**:
- ⚠️ Week 5-6이 critical path (Evaluation engine)
- ⚠️ 추가 요청/scope creep 금지 필수
- ⚠️ Testing + 버그 수정에 1주 반드시 할당

---

### 7.4 요건 (d): 지속가능성 (Sustainability)

**질문**: "v1 이후 유지/성장 가능한가?"

**비즈니스 모델**:

| 측면 | 현황 | 지속성 |
|------|------|--------|
| **비용** | Vercel $240/yr, LLM 인프라 기존 | ✅ 낮음 |
| **수익** | 없음 (내부 도구) | ⚠️ 없음 |
| **사용자** | Gen-Dev 팀 (5명), API-Designer (3명) | ⚠️ 소규모 |
| **의존성** | 사내 LLM gateway | ⚠️ 단일점 |
| **개발 리소스** | 1 Frontend FTE (v1.0) | ⚠️ 여유 없음 |

**장기 시나리오**:

| 시나리오 | 확률 | 조치 |
|---------|------|------|
| **성공**: Gen-Dev 채택 > 80% | 40% | v1.1 → v2.0 로드맵 진행 |
| **부분 성공**: 채택 40-60% | 35% | v1 유지보수만, 신기능 X |
| **실패**: 채택 < 20% | 15% | 1년 내 중단 또는 pivot |
| **피벗**: API-Designer 중심 | 10% | 기획 재검토 |

**종합 평가**: **⚠️ 지속성 불확실 (PASS WITH CAUTION)**

- **필요 조건**:
  1. Gen-Dev 채택 > 50% by month 3
  2. 사내 LLM gateway 안정성 > 99% uptime
  3. PM/Backend support 최소 0.25 FTE (v1.1부터)

- **성공 징후**:
  - Week 2: Gen-Dev kickoff feedback 긍정적
  - Month 1: 3+ 팀이 자발적 평가
  - Month 2: NPS > 6/10, 사용 > 주 2회

- **실패 신호** (1개 이상 충족 시 중단 검토):
  - Month 1: 0 외부 팀 채택
  - Month 2: NPS < 2/10
  - Month 3: 사용 < 월 1회
  - LLM gateway 장애 > 월 2회

---

## 7.5 신규 위험 (2026-05-09 후속 개선)

### RISK-T5: Gemini OpenAI 호환 엔드포인트 라우팅 오류

| 항목 | 내용 |
|------|------|
| **설명** | Gemini OpenAI 호환 모드가 특정 모델에서 v1main 라우팅 오류 발생 → 호출 실패 |
| **확률** | Possible (3) — 신규 프로바이더 통합 후 호환성 미지원 |
| **영향** | Medium (3) — Gemini 선택 사용자만 영향 |
| **Risk Level** | 9 (Yellow) |

**완화책**:
1. 테스트: 신규 사용자는 gemini-2.5 시리즈만 권장 (old 1.5/2.0 제외)
2. 대안 엔드포인트 문서화
3. 발생률 > 5% 시 v2에서 분기 처리 추가

---

### RISK-S3: NEXT_PUBLIC 환경변수 키 노출 (외부 배포)

| 항목 | 내용 |
|------|------|
| **설명** | NEXT_PUBLIC_DEFAULT_API_KEY와 runtime-config.json이 브라우저 번들/정적 파일에 그대로 노출 |
| **확률** | Likely (4) — 외부 배포 시 실수 가능성 높음 |
| **영향** | Critical (5) — LLM API 무단 접근 |
| **Risk Level** | 20 (Red) — Critical |

**현재 상태**:
- v1.0: 사내 폐쇄망 전용 가정
- .env.example: NEXT_PUBLIC_DEFAULT_API_KEY="" (비어있음)

**완화책**:
1. **배포 가이드 경고** (배포 전 필수)
   - README.md: "외부 공개 시 반드시 NEXT_PUBLIC_* 비우기"
   - 체크리스트: apiKey 노출 여부 확인

2. **런타임 검증** (나중에)
   - public/runtime-config.json apiKey 비워있는지 확인 스크립트
   - CI/CD: 배포 전 체크

3. **OAuth2 검토** (v2.0)
   - 서버 토큰 저장으로 전환
   - .env.local은 NEXT_PUBLIC 미사용

**책임자**: PM/DevOps, 배포 전 보안 검토  
**검토 주기**: 매 배포 전  
**상태**: Documented warning

---

### RISK-U1: 4단계 진단 UI 복잡도 불만

| 항목 | 내용 |
|------|------|
| **설명** | A1/A2 + 4단계 breakdown = 6개 점수 동시 표시 → 사용자 인식 복잡도 증가 |
| **확률** | Possible (3) — UX 피드백 의존적 |
| **영향** | Medium (3) — 기능 폐기 또는 개선 필요 |
| **Risk Level** | 9 (Yellow) |

**완화책**:
1. **UI 설계**: 4단계는 접을 수 있음 (default closed)
   - "자세히 보기" toggle
   - Advanced users만 확인

2. **초기 피드백**: v1.0 출시 후 2주 내 사용자 5명 인터뷰
   - "4단계가 도움이 되나?"
   - 불만 > 50% → 가중치 재조정 또는 비활성화

3. **버전 대응**:
   - v1.0: 기본 활성 (정보 최대)
   - v1.1: 토글 추가 (사용자 선택)
   - v2.0: 설정 (개인화)

**책임자**: Frontend specialist + PM  
**검토 주기**: v1.0 출시 후 2주  
**상태**: Monitoring

---

## 8. 위험 모니터링 & 리뷰

### 8.1 리뷰 주기

```
Daily (v1.0 개발 중):
  - Standup에서 기술 위험 언급
  - Critical 위험 즉시 보고

Weekly:
  - Risk status 갱신 (색상 코드)
  - 새 위험 식별
  - Mitigating action 진행도

Monthly:
  - 전체 Risk register 검토
  - 확률/영향도 재평가
  - Executive 보고

Quarterly:
  - Risk vs Actual 분석
  - 완화책 효과 검증
  - 계획 조정
```

### 8.2 현재 위험 상태 (2026-05-09 업데이트)

```
Critical (Red):
  - RISK-T1: LLM gateway 지연 (16) — retry 추가로 부분 완화
  - RISK-M1: Gen-Dev 미채택 (15)
  - RISK-S1: API Key 유출 (15)
  - RISK-S3: NEXT_PUBLIC 키 노출 (20) — 신규 Critical

Orange:
  - RISK-T2: sessionStorage 초과 (12)
  - RISK-T3: Swagger 파싱 오류 (12)
  - RISK-M2: 6축 신뢰도 (12)
  - RISK-T5: Gemini 라우팅 오류 (9) — 신규
  - RISK-O2: LLM gateway API 변경 (8)
  - RISK-S2: 스펙 유출 (10)
  - RISK-H1: 개발자 부재 (10)

Yellow:
  - RISK-T4: LLM 파싱 실패 (9)
  - RISK-U1: 4단계 복잡도 (9) — 신규 UX

Green:
  - RISK-O1: Vercel 중단 (4)
```

### 8.3 액션 아이템 (2026-05-09 업데이트)

| Risk | Action | Owner | Deadline |
|------|--------|-------|----------|
| T1, M1, S1 | Weekly sync | PM | Weekly |
| T5 | Gemini 호환성 테스트 | Backend + QA | v1.0 배포 전 |
| S3 | 배포 가이드 경고 추가 | PM/DevOps | v1.0 배포 전 |
| U1 | 4단계 UI feedback | Frontend | v1.0 출시 후 2주 |
| T2 | Size estimation 구현 | Frontend | Week 3 |
| T3 | Error messaging 명확화 | Frontend | Week 3 |
| M1 | Gen-Dev kickoff | PM | Week 1 |
| M2 | Validation study 계획 | PM + Backend | Week 2 |
| S1 | CSP header 추가 | Frontend | Week 7 |
| H1 | Architecture doc 작성 | Frontend | Ongoing |

---

## 9. 마지막 종합 평가

### 전체 위험 상황 (Risk Heat Map)

```
Impact
  ▲ 5 │   S1      M1,T1
      │          
  4 │   T4      O1,O2,S2,H1,T2,T3,M2
      │
  3 │        
      │
  2 │
      │
  1 │
      └─────────────────────────► Probability
        1   2   3   4   5
```

**해석**:
- 위쪽(높은 영향도) = strategic risks
- 오른쪽(높은 확률) = tactical risks
- 우측 상단(Red zone) = 즉시 대응 필요

**결론**: ✅ **위험 가능 수준 (Manageable)**

- Critical risk 3개 → 모두 완화책 있음
- 대부분은 모니터링으로 충분
- 월간 검토로 통제 가능

---

## 10. 문서 참조

- **01-prd.md**: 문제 정의 및 시장 가정
- **08-roadmap.md**: Risk mitigation timeline
- **03-architecture.md**: 기술 위험 상세
