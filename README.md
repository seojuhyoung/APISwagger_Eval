# Swagger LLM 친화성 평가 도구

> OpenAPI 3.1 Swagger의 LLM Function Calling 호환성을 6축 다차원 레이더로 진단하는 사내 도구.

## 평가 결과 예시

![평가 결과 화면 — 6축 레이더 + 모델 비교 + endpoint 히트맵 + API 호출 로그 + 최종 description](docs/screenshots/result-example.png)

> 정적 진단(A1·A2) + 4단계 흐름 진단 + 6축 레이더(모델별 오버레이) + endpoint 히트맵 + API 호출 로그 + LLM이 작성한 spec 개선 가이드까지 한 화면.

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
