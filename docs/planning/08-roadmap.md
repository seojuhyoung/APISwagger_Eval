# 08-roadmap.md — Product Roadmap & Milestones

**프로젝트**: Swagger LLM 친화성 평가 도구  
**작성일**: 2026-05-05  
**계획 기간**: 2026 Q2 ~ 2026 Q4

---

## 1. 버전 전략

```
v1.0 (MVP)         v1.1 (Refinement)      v2.0 (Enterprise)      v3.0+ (Future)
├─ Core flow      ├─ UX polish           ├─ Persistence         ├─ External API
├─ 6-axis         ├─ Session compare     ├─ Multi-user         ├─ Public beta
├─ Browser-only   ├─ Export improve      ├─ CI integration      ├─ Monetization
└─ 0 persistence  └─ Performance         └─ Live API mode       └─ Platform
```

---

## 2. v1.0 (MVP) — 2026년 2분기 (5월~6월, 8주)

### 2.1 목표

최소 기능 제품: 한 명의 Gen-Dev가 Swagger를 평가하고 기초 진단을 받을 수 있는 수준.

### 2.2 타임라인

```
Week 1-2 (May 5-18): Foundation
├─ Project setup (Next.js, Zustand, shadcn/ui)
├─ OpenAPI parser integration (@scalar)
├─ Zod schemas (input/config/output)
└─ CI/CD setup (GitHub Actions)

Week 3-4 (May 19-Jun 1): Spec Intake + Static Diagnosis
├─ DropZone component
├─ PasteArea (Monaco Editor)
├─ OpenAPI validation
├─ x-question extraction
├─ Auto-fill modal
└─ Static diagnosis (A1, A2) implementation

Week 5-6 (Jun 2-15): Evaluation Engine
├─ Configuration UI (endpoint, key, models, reps)
├─ LLM proxy route handler
├─ Evaluation task queue
├─ Progress monitoring UI
├─ Score computation (A3-A6)
└─ Error handling + retry

Week 7-8 (Jun 16-29): Results & Polish
├─ Radar chart (Recharts)
├─ Model compare table
├─ Endpoint heatmap
├─ Drilldown drawer
├─ Export (PNG/JSON/Markdown)
├─ Responsive design
├─ Testing + bug fixes
└─ Security review

Post-launch (early Jul): v1.0 release
├─ Internal announcement
├─ Gen-Dev 팀 onboarding
└─ Feedback collection
```

### 2.3 Deliverables (v1.0 완료)

#### 코드

- [x] `src/` 전체 구조 (components, lib, store, types)
- [x] `app/page.tsx` (One-page Wizard with AppBar + Sidebar)
- [x] `app/api/llm-proxy/route.ts` (stateless, auto-retry)
- [x] All shadcn/ui components (Material 3 themed)
- [x] Zustand store + sessionStorage persist
- [x] lib/runtimeConfig.ts (env/json/ui merge)
- [x] All Zod schemas (+ Provider, StageBreakdown)
- [x] 4단계 정적 진단 (staticStages.ts)
- [x] Score computation algorithms (A1-A6)
- [x] Export functions (PNG/JSON/Markdown)
- [x] SpecPreview + SampleViewerModal 컴포넌트
- [x] Gemini API 프로바이더 지원

#### 문서

- [x] README.md (setup 가이드)
- [x] DEPLOYMENT.md (Vercel 배포)
- [x] ARCHITECTURE.md (기술 설계)
- [x] API.md (proxy endpoint 명세)
- [x] USER_GUIDE.md (사용자 설명서)

#### 테스트

- [x] Unit tests (Vitest) > 60% coverage
- [x] Integration tests (evaluate flow)
- [x] E2E (dev 환경에서 수동)
- [x] Performance tests (bundle < 200KB)

### 2.4 Success Metrics (v1.0)

| 메트릭 | 목표 |
|--------|------|
| **Time to evaluate** | < 10 minutes (35 ep × 3 model × 1 rep) |
| **Bundle size (gzip)** | < 200KB |
| **Uptime** | > 99% (Vercel) |
| **User feedback** | Gen-Dev "쉬운" or better |
| **Adoption** | 3+ teams using / week |

---

## 3. v1.1 (Refinement & Follow-up) — 2026년 3분기 (7월~8월, 4주)

### 3.1 목표

UX 폴리시, 성능 최적화, 2026-05-09 후속 개선 반영. Session 내 비교 기능 추가.

### 3.2 Features (Follow-up 2026-05-09 포함)

| Feature | Scope | Benefit | 출처 |
|---------|-------|---------|------|
| **4단계 진단** | staticStages.ts 완성, UI 가중치 조정 | AI 읽는 흐름 가시화 | flow.txt § 8.3 |
| **다크모드** | Material 3 dark tokens | Visual polish | flow.txt § 8.8 |
| **Session Comparison** | Same browser, 이전 결과와 현재 비교 | Generator 개선 효과 측정 | v1.0 |
| **Export improve** | Markdown 리포트 품질 향상 | API-Designer 회의 준비 단축 | v1.0 |
| **Performance** | Monaco lazy load, chart virtualization, bundle split | FCP < 800ms, LCP < 2s | v1.0 |
| **Accessibility** | WCAG 2.1 AA 준수 | 접근성 개선 | v1.0 |
| **모바일 반응형** | <768px layout adjustment | Mobile UX (Optional) | ADR-002 I |

### 3.3 타임라인

```
Week 1: Comparison feature
├─ Previous results storage (sessionStorage)
├─ Delta computation (score diff)
├─ UI: before/after radar overlay
└─ Test

Week 2: Export & reporting
├─ Markdown report template
├─ PNG chart + table combined export
└─ Test

Week 3: Performance & UX
├─ Bundle analysis + split
├─ Chart virtualization (if 100+ endpoints)
├─ Loading states improve
├─ Accessibility audit

Week 4: Testing + release
├─ User testing (Gen-Dev, API-Designer)
├─ Bug fixes from feedback
└─ v1.1 release
```

### 3.4 Success Metrics

- Session comparison adoption > 50% (반복 평가)
- Export 사용률 > 70%
- Bundle 성능 + FCP < 800ms
- Accessibility score ≥ 90 (Lighthouse)

---

## 4. v2.0 (Enterprise) — 2026년 4분기 (9월~10월, 8주)

### 4.1 목표

결과 저장소, 멀티 사용자, CI 통합, Live API 모드. 팀 규모 운영 가능.

### 4.2 Features

| Feature | Complexity | Value |
|---------|-----------|-------|
| **결과 저장소** | High | 월간 추이 추적, API-Designer 대시보드 |
| **Multi-user** | Medium | 팀 협업, 권한 관리 |
| **CI integration** | Medium | GitHub Actions, automated evaluation |
| **Live API mode** | High | Mock responses 대신 실제 API 호출 |
| **Advanced filtering** | Low | endpoint 그룹별 필터, 태그 |

### 4.3 Technical Decisions

#### 저장소 옵션

```
Option A: AWS S3 (권장)
├─ Pros: 확장성, 비용 효율, 암호화
├─ Cons: AWS 의존성
└─ Path: S3 + Lambda presigned URLs

Option B: On-prem (사내 storage)
├─ Pros: 정책 준수, 통제
├─ Cons: 운영 복잡
└─ Path: Minio 또는 PostgreSQL

Option C: PostgreSQL (기존 인프라 재사용)
├─ Pros: 통합성
├─ Cons: 상태 관리 복잡
└─ Path: 암호화 컬럼 추가
```

**선택**: Option A (S3) 또는 Option B (온프레미스)

#### Multi-user 아키텍처

```
Before (v1):
  Session → Store → sessionStorage
  (single user)

After (v2):
  Auth → User + Team → Database
  ├─ User table: id, email, team_id
  ├─ Team table: id, name, apiKey (encrypted)
  ├─ Evaluation table: id, user_id, team_id, result (encrypted)
  └─ Audit log: who, what, when
```

#### CI Integration

```yaml
# .github/workflows/evaluate-swagger.yml
name: Swagger Evaluation

on:
  push:
    paths:
      - 'openapi.yaml'
  pull_request:

jobs:
  evaluate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Run Evaluator
        run: |
          npx swagger-evaluator \
            --spec openapi.yaml \
            --endpoint ${{ secrets.LLM_ENDPOINT }} \
            --model gpt-4 \
            --repetitions 1 \
            --output evaluation-result.json
      - name: Comment on PR
        if: github.event_name == 'pull_request'
        run: |
          # Parse evaluation-result.json
          # Post comment with scores + suggestions
```

#### Live API Mode

```typescript
// v1 (Mock-only)
const response = { status: 200, body: { user: { id: 1 } } };

// v2 (Optional Live)
if (config.liveMode) {
  const response = await fetch(endpoint.url, {
    method: endpoint.method,
    headers: { /* auth */ },
    body: JSON.stringify(parsedFunctionCall.arguments)
  });
  // Validate response against schema
}
```

### 4.4 타임라인

```
Week 1-2: Architecture + Auth
├─ Database schema design
├─ Auth implementation (OAuth2 or OIDC)
├─ User/Team management UI
└─ Encryption key rotation strategy

Week 3-4: Storage + API
├─ S3 integration
├─ Result persistence layer
├─ Archive old results (30day retention)
└─ Retrieval API

Week 5-6: Multi-user features
├─ Team dashboard
├─ Role-based access (admin, member, viewer)
├─ Shared evaluations
└─ Audit log UI

Week 7-8: CI + Live mode
├─ Headless CLI
├─ GitHub Actions integration
├─ Live API response validation
├─ Testing + release
```

### 4.5 Success Metrics

- Team adoption > 5 teams
- Monthly active users > 20
- Result retention 30days + search
- CI integration usage > 50%

---

## 5. v3.0+ (Future, 2026년 4분기 이후)

### 5.1 고려 사항 (scope 미정)

#### 외부 공개

```
현황: 내부 전용
목표: 외부 공개 가능성

관문:
  ✓ Authentication (multi-tenant ready)
  ✓ Data isolation (no cross-tenant leak)
  ✓ SLA / uptime guarantee
  ? Pricing model
  ? Support model
```

#### API 상품화

```
Option A: API-only mode (CI용)
├─ POST /api/v1/evaluations
├─ Request: { spec: "...", models: [...], repetitions: 1 }
├─ Response: { scores: { A1, A2, ... }, details: [...] }
└─ Auth: API Key

Option B: Webhook
├─ Evaluate async
├─ POST result back to user's URL
└─ Useful for large evaluations

Option C: GraphQL
├─ Complex queries (by axis, by endpoint)
└─ Federation with other tools
```

#### Marketplace / Integrations

```
Possible integrations:
  - Slack bot: /evaluate <swagger-url>
  - GitHub bot: review OpenAPI PRs
  - Linear/Jira: create issues for weak endpoints
  - Notion: store evaluation results
```

---

## 6. 우선순위 행렬

```
High Value + Low Effort → DO NOW
├─ v1.0 features (roadmap 따라)
├─ Session comparison (v1.1)
└─ Export improve (v1.1)

High Value + High Effort → PLAN
├─ Results persistence (v2.0)
├─ CI integration (v2.0)
└─ Live API mode (v2.0)

Low Value + Low Effort → NICE-TO-HAVE
├─ Dark mode (v1.1)
├─ Advanced filtering (v2.0)
└─ Email export

Low Value + High Effort → SKIP
├─ Multi-language support
├─ Mobile app (native)
├─ Real-time collaboration
```

---

## 7. Risk Mitigation Schedule

### 7.1 Critical Risks (v1.0)

| Risk | Mitigation | Week |
|------|-----------|------|
| LLM gateway unavailable | Mock mode + local LLM fallback | Week 2 |
| File size too large (>10MB) | Streaming parser, error message | Week 3 |
| Browser sessionStorage full | Compression, warning message | Week 6 |
| API Key exposure (XSS) | CSP header, input sanitization | Week 7 |

### 7.2 Moderate Risks (v1.1-2.0)

| Risk | Mitigation | Version |
|------|-----------|---------|
| Loss of comparison history | Implement v2 persistence | v2.0 |
| Team coordination complexity | Access control + audit log | v2.0 |
| CI workflow integration | Beta test with 1 team | v2.0 beta |

---

## 8. Communication & Rollout

### 8.1 Internal Announcement

**v1.0 (early July)**:
```
Subject: New Tool: Swagger LLM-Friendliness Evaluator

Hi team,

We're excited to introduce the Swagger LLM-Friendliness Evaluator, a tool 
to measure how well your OpenAPI specs work with our LLM infrastructure.

Quick start:
1. Open https://evaluator.company.com
2. Drop your Swagger YAML/JSON
3. Configure LLM + models
4. Get instant feedback on 6 axes

Perfect for:
- Generator developers: Measure improvement after code changes
- API teams: Quality reviews with quantitative data

Questions? See docs or Slack #api-tools

—Product Team
```

### 8.2 Training (v1.0)

- Loom video (5min): "Quick Start Guide"
- Wiki page: FAQ + Troubleshooting
- Office hours (1h): Gen-Dev onboarding
- Slack channel #evaluator-support

### 8.3 Feedback Collection (ongoing)

```
Weekly:
  - Slack reactions (👍 👎)
  - Quick poll: "Time to evaluate" (actual vs estimate)
  - Feature request: Slack thread

Monthly:
  - Usage dashboard (DAU, eval count, models)
  - User survey (NPS, pain points)
  - Metrics review (KPI tracking)
```

---

## 9. Resource Allocation

### 9.1 Team

```
v1.0 (8 weeks):
├─ Frontend specialist: 1 FTE (100%)
├─ Backend specialist: 0.5 FTE (50%, mainly v1 week 5-6)
├─ QA: 0.5 FTE (50%, week 6-8)
└─ PM/Design: 0.25 FTE (planning + reviews)

v1.1 (4 weeks):
├─ Frontend: 1 FTE (100%)
└─ QA: 0.25 FTE

v2.0 (8 weeks):
├─ Frontend: 0.75 FTE
├─ Backend: 1 FTE (new infra)
├─ DevOps: 0.5 FTE (storage + CI)
└─ QA: 0.5 FTE
```

### 9.2 Budget

```
Vercel (cloud):
  - Hobby (free): v1.0 dev
  - Pro ($20/mo): v1.0+ production
  - estimate: $240/year

LLM gateway:
  - Included (사내 인프라)

S3 storage (v2.0):
  - $0.023/GB/month
  - estimate: $10-20/month (10GB/year)

Total: ~$300/year (tight)
```

---

## 10. Success Criteria by Version

### v1.0 (MVP, 필수)

- [ ] All 6 axes computed correctly
- [ ] F1/F2/F3 features 100% complete
- [ ] Gen-Dev satisfaction ≥ 4/5
- [ ] Zero data loss (sessionStorage)
- [ ] Performance: < 15min (35 endpoints)

### v1.1 (Refinement, 권장)

- [ ] Session comparison 동작
- [ ] Export 3가지 포맷 동작
- [ ] Performance: FCP < 800ms
- [ ] API-Designer adoption > 50%

### v2.0 (Enterprise, 선택)

- [ ] Results persistent (30day)
- [ ] Multi-user 동작
- [ ] CI integration 동작
- [ ] Team adoption > 3 teams
- [ ] Monthly dashboard 생성

---

## 11. Post-Launch Monitoring

### 11.1 Metrics Dashboard

```
Real-time:
  - DAU (daily active users)
  - Evaluation count (per day)
  - Average duration
  - Error rate

Weekly:
  - Model distribution (which models most used)
  - Average scores (trend)
  - Top weak endpoints (aggregate)
  - User feedback summary

Monthly:
  - Feature adoption (session compare, exports)
  - NPS score
  - Feature request trends
  - Cost analysis
```

### 11.2 Incident Response

```
Critical (downtime):
  Response: < 15 minutes
  Comms: Slack #status
  Post-mortem: 24h

Major (feature broken):
  Response: < 1 hour
  Workaround: document in FAQ
  Fix: next sprint

Minor (UI bug):
  Response: next sprint
  Comms: known issues page
```

---

## 12. Document References

- **01-prd.md**: 전체 context
- **09-risks.md**: Risk register
- **06-screens.md**: Feature details (v1.0)
