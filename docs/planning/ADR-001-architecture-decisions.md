# ADR-001: 핵심 아키텍처 결정 기록

**상태**: Accepted
**일자**: 2026-05-05

## 결정 요약

| # | 결정 | 대안 | 근거 |
|---|------|------|------|
| 1 | 서버리스(Next.js Route만), 저장 0 | 풀백엔드(Express+DB) | 회사 기밀 스펙 보호, MVP 속도 |
| 2 | sessionStorage 키 보관 | localStorage / 서버 세션 | 페이지 닫으면 자동 소멸, 영속성 X |
| 3 | OpenAI 호환 1개 endpoint (사내 게이트웨이) | 프로바이더별 어댑터 | 게이트웨이가 라우팅, 단순화 |
| 4 | Zustand 단일 store, persist 미사용 | Redux + persist | 저장 0 원칙과 일치 |
| 5 | @scalar/openapi-parser | swagger-parser | 3.1 지원 견고 |
| 6 | Recharts | Visx / Tremor | 6축 RadarChart 기본 지원 |
| 7 | Mock-only 평가 | Live API 호출 옵션 | 사이드이펙트 0, MVP 단순 |
| 8 | x-question 외부 Generator 자동 채움 | 사용자 수동 입력 | 자동화 욕구 + 별도 프로젝트 분리 |
| 9 | Schema 검증 + LLM-as-Judge | exact match만 | 가치 있는 부분만 자동, 합리성은 LLM 위임 |
| 10 | One-page Wizard 단일 라우트 | 다중 페이지 wizard | 자동화 흐름과 자연 결합 |
| 11 | Stateless Next.js Route를 LLM 프록시로 | 클라이언트 직접 호출 | CORS 우회 + 그러나 로깅·저장 0 보장 |

## 미해결 가정 (재평가 필요)

- A: 사내 게이트웨이가 정말로 OpenAI 호환 인터페이스인지 — 차이 있으면 어댑터 추가 필요
- B: 모든 모델이 tools/function-calling 지원인지 — 일부 모델만 지원하면 평가 누락 처리 필요
- C: x-question 한국어/영어 혼재 시 LLM 정확도 차이 — 측정 후 가이드라인 추가
