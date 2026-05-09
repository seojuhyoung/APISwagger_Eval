# 07-tech-stack.md — Technology Stack & Dependencies

**프로젝트**: Swagger LLM 친화성 평가 도구  
**작성일**: 2026-05-05  
**타겟**: L3 개발자, 기술 의사결정자

---

## 1. 기술 스택 개요

### 1.1 스택 구조

```
┌──────────────────────────────────────────────────────────┐
│ Frontend                                                 │
│  ├─ Framework: Next.js 15 (App Router)                  │
│  ├─ UI: React 19 + TypeScript 5.x                       │
│  ├─ Styling: Tailwind CSS + shadcn/ui                   │
│  ├─ State: Zustand + persist middleware                 │
│  ├─ Charts: Recharts (6-axis radar)                      │
│  ├─ Validation: Zod (runtime)                           │
│  ├─ Parsing: @scalar/openapi-parser                     │
│  ├─ Editor: Monaco Editor (code)                        │
│  └─ Build: TypeScript 5.x + SWC                         │
├──────────────────────────────────────────────────────────┤
│ Backend (Edge/Serverless)                               │
│  ├─ Framework: Next.js Route Handlers                   │
│  ├─ Runtime: Node.js 20.x (on Vercel)                  │
│  ├─ Proxy: stateless (headers passthrough)              │
│  └─ No database (zero persistence)                      │
├──────────────────────────────────────────────────────────┤
│ External Integration                                     │
│  ├─ LLM: saine 호환 /v1/chat/completions               │
│  └─ Protocol: REST over HTTPS                           │
├──────────────────────────────────────────────────────────┤
│ Deployment                                               │
│  ├─ Option A: Vercel (recommended)                      │
│  ├─ Option B: Docker + self-host                        │
│  └─ Storage: sessionStorage only (no database)          │
└──────────────────────────────────────────────────────────┘
```

---

## 2. Frontend 스택 상세

### 2.1 Core Framework

#### Next.js 15.5.15 (App Router)

**선택 근거**:
- ✅ React 19 네이티브 지원
- ✅ Route handlers (API routes 간단)
- ✅ Streaming + suspense (향후 대규모 파일 처리)
- ✅ Vercel 배포 최적화 (0 config)
- ✅ TypeScript-first
- ✅ Edge function 지원 (stateless proxy)
- ✅ CVE-2025-66478 보안 패치 포함 (15.5.15)

**트레이드오프**:
- ❌ File-based routing (숨겨진 복잡도)
- ❌ Build time (각 라우트마다)
- ✅ Benefit > Cost (우리는 단순 구조)

**대안 고려**:
| 대안 | 장점 | 단점 | 이유 |
|------|------|------|------|
| **Remix** | 폼 처리 강함 | 생태계 작음 | ❌ |
| **Vite + React** | 개발 빠름 | 배포 복잡 | ❌ |
| **SvelteKit** | 번들 작음 | 팀 경험 부족 | ❌ |
| **Next.js 15** | 모든 것 포함 | 약간 무거움 | ✅ (최선) |

### 2.2 UI Framework

#### React 19

**선택 근거**:
- ✅ Server components (streaming)
- ✅ Use hook (비동기 fetch in components)
- ✅ Actions (form submission)
- ✅ Performance (automatic batching)

**거부한 것**:
- ❌ Redux (과도함)
- ❌ MobX (복잡함)

#### TypeScript 5.x

**선택 근거**:
- ✅ Strict type checking
- ✅ 런타임 에러 사전 방지
- ✅ IDE 자동완성 (DX)
- ✅ Zod + 타입 추론 결합

**설정**:
```json
{
  "compilerOptions": {
    "strict": true,
    "noImplicitAny": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "moduleResolution": "bundler"
  }
}
```

### 2.3 Styling & Design System

#### Tailwind CSS + Material 3 Design Tokens

**선택 근거**:
- ✅ Utility-first (빠른 개발)
- ✅ Dark mode 내장 (v1.1+)
- ✅ Responsive design (간단)
- ✅ Bundle 최적화 (purge)
- ✅ JIT (즉시 컴파일)
- ✅ Material 3 토큰: Primary Indigo, Elevation utilities, 0.75rem radius

**설정**:
```js
// tailwind.config.ts
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Semantic colors for scoring
        score: {
          critical: '#ef4444', // < 40
          warning: '#eab308',  // 40-60
          good: '#22c55e',     // 60-80
          excellent: '#a855f7' // 80-100
        }
      }
    }
  },
  plugins: [require('@tailwindcss/forms')]
}
```

#### shadcn/ui

**선택 근거**:
- ✅ 복사-붙여넣기 컴포넌트 (커스터마이징 쉬움)
- ✅ Radix UI 기반 (접근성)
- ✅ Tailwind 통합
- ✅ TypeScript 우선

**사용 컴포넌트**:
- Button, Input, Textarea, Select, MultiSelect
- Card, Dialog, Drawer, Tabs, Alert
- Table, Checkbox, Radio
- Slider, Badge, Progress
- Tooltip, Popover
- Toast (notifications)

**미사용 컴포넌트** (불필요):
- Carousel (1개 페이지라 불필요)
- Calendar (날짜 선택 없음)
- Form builder (간단한 폼)

### 2.4 State Management

#### Zustand

**선택 근거**:
- ✅ 최소 보일러플레이트
- ✅ TypeScript 지원
- ✅ 미들웨어 지원 (persist)
- ✅ 작은 번들 (2.8KB)
- ✅ 단순한 API

**대안 비교**:
| 도구 | 번들 | 복잡도 | 성능 | 선택 |
|------|------|--------|------|------|
| Zustand | 2.8KB | 낮음 | 🟢 | ✅ |
| Jotai | 3.2KB | 낮음 | 🟢 | 고려 |
| Recoil | 32KB | 중간 | 🟡 | ❌ |
| Redux | 8KB+ | 높음 | 🟢 | ❌ (과도) |

**구현**:
```typescript
// store/evaluationStore.ts
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useEvaluationStore = create<EvaluationStore>()(
  persist(
    (set, get) => ({
      spec: null,
      setSpec: (spec) => set({ spec }),
      // ...
    }),
    {
      name: 'eval-store',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({
        spec: state.spec,
        results: state.results,
        // Exclude: config (recompute), ui state
      })
    }
  )
);
```

**Persist 전략**:
- `sessionStorage` 사용 (XSS 리스크 있지만 사내 환경 가정)
- 페이지 닫으면 자동 소멸 (정책 준수)
- `partialize`: 필요한 데이터만 저장

### 2.5 Data Validation

#### Zod

**선택 근거**:
- ✅ TypeScript-first
- ✅ 런타임 검증 + 타입 추론
- ✅ 에러 메시지 사용자-친화적
- ✅ 작은 번들 (3.6KB)
- ✅ Async validation 지원

**대안 비교**:
| 도구 | 번들 | DX | 성능 | 선택 |
|------|------|-----|------|------|
| Zod | 3.6KB | 🟢 | 🟢 | ✅ |
| Valibot | 2.5KB | 🟢 | 🟢 | 고려 (신형) |
| io-ts | 6.2KB | 🔴 | 🟢 | ❌ |
| ajv | 12KB | 🟡 | 🟢 | ❌ (과도) |

**사용 패턴**:
```typescript
// lib/schemas/openapi.ts
import { z } from 'zod';

export const OpenAPI3_1SpecSchema = z.object({
  openapi: z.string().refine(v => v.startsWith('3.1')),
  info: z.object({
    title: z.string(),
    version: z.string()
  }),
  paths: z.record(z.any()) // Simplified
});

type OpenAPI3_1Spec = z.infer<typeof OpenAPI3_1SpecSchema>;

// Usage
const parsed = OpenAPI3_1SpecSchema.parse(raw);
// ❌ throws ZodError with details
```

### 2.6 Charting

#### Recharts

**선택 근거**:
- ✅ React 네이티브 (JSX)
- ✅ RadarChart 내장 (6축 차트)
- ✅ 반응형 (자동 resize)
- ✅ 타입스크립트 지원
- ✅ 번들 합리적 (20KB)

**대안 비교**:
| 도구 | 레이더 | 번들 | 학습곡선 | 선택 |
|------|--------|------|---------|------|
| Recharts | ✅ | 20KB | 낮음 | ✅ |
| D3 | ✅ | 40KB | 높음 | ❌ |
| Chart.js | ❌ | 12KB | 중간 | ❌ |
| Apache ECharts | ✅ | 90KB | 중간 | ❌ |

**구현**:
```typescript
<ResponsiveContainer width="100%" height={400}>
  <RadarChart data={data} margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
    <PolarGrid strokeDasharray="3 3" />
    <PolarAngleAxis dataKey="axis" />
    <PolarRadiusAxis angle={90} domain={[0, 100]} />
    {models.map((model, idx) => (
      <Radar
        key={model}
        name={model}
        dataKey={model}
        stroke={COLORS[idx]}
        fill={COLORS[idx]}
        fillOpacity={0.15}
      />
    ))}
    <Legend />
    <Tooltip />
  </RadarChart>
</ResponsiveContainer>
```

### 2.7 Code Editor

#### Monaco Editor

**선택 근거**:
- ✅ VS Code 기반 (신뢰도)
- ✅ YAML/JSON syntax 지원
- ✅ 성능 (virtual scrolling)
- ✅ 접근성
- ✅ 번들 큼 (500KB+, but lazy)

**대안**:
| 도구 | YAML | 번들 | 선택 |
|------|------|------|------|
| Monaco | ✅ | 500KB | ✅ (lazy load) |
| CodeMirror | ✅ | 150KB | 고려 |
| Prism | syntax only | 20KB | ❌ (기능 부족) |

**lazy loading**:
```typescript
import dynamic from 'next/dynamic';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false, // No SSR
  loading: () => <Skeleton height={400} />
});

// 사용
<Suspense fallback={<Skeleton />}>
  <MonacoEditor
    theme="vs-light"
    language="yaml"
    defaultValue=""
    onChange={handleChange}
    height="400px"
    options={{
      minimap: { enabled: true },
      fontSize: 12,
      formatOnPaste: true
    }}
  />
</Suspense>
```

### 2.8 HTTP Client & Retry

#### Fetch API (내장) + Exponential Backoff Retry

**선택 근거**:
- ✅ 브라우저 내장 (외부 의존성 0)
- ✅ Promise 기반
- ✅ TypeScript 지원
- ✅ AbortSignal timeout 지원
- ✅ Auto retry: 5회 (408/425/429/500/502/503/504/timeout) with 2s→32s backoff

**대안 거부**:
- ❌ axios (번들 14KB, 불필요한 기능)
- ❌ ky (너무 가벼움, 에러 처리 부족)

**패턴**:
```typescript
// lib/llm/proxyClient.ts
export async function callLLMProxy(
  payload: LLMRequestPayload,
  apiKey: string
): Promise<LLMResponse> {
  const response = await fetch('/api/llm-proxy', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(payload.timeout_ms || 30000),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const json = await response.json();
  return LLMResponseSchema.parse(json);
}
```

---

## 3. Backend (Edge/Serverless)

### 3.1 Next.js Route Handlers

**선택 근거**:
- ✅ 웹 표준 Request/Response
- ✅ 미들웨어 지원
- ✅ TypeScript 네이티브

**파일 구조**:
```
app/
├── api/
│   └── llm-proxy/
│       └── route.ts  // Stateless proxy
```

**구현**:
```typescript
// app/api/llm-proxy/route.ts
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    // 1. Parse request
    const payload = await request.json();
    const apiKey = request.headers.get('Authorization')?.replace('Bearer ', '');
    
    // 2. Validate
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Missing API Key' },
        { status: 401 }
      );
    }
    
    // 3. Forward to LLM endpoint
    const llmEndpoint = payload.endpoint; // From request body
    const response = await fetch(`${llmEndpoint}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: payload.model,
        messages: payload.messages,
        functions: payload.functions,
        // ... other fields
      }),
    });

    // 4. Forward response (no logging!)
    const data = await response.json();
    return NextResponse.json(data, { status: response.status });

  } catch (error) {
    console.error('Proxy error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
```

### 3.2 Deployment Options

#### Option A: Vercel (권장)

**장점**:
- ✅ Next.js 최적화
- ✅ Edge functions 무료
- ✅ 자동 배포 (Git push)
- ✅ 내장 모니터링

**비용**:
- Free tier: 월 100GB 데이터전송, 충분
- Pro: $20/month (if growth)

**설정**:
```json
// vercel.json
{
  "env": {
    // No sensitive env (API Key는 클라이언트에서 입력)
  },
  "buildCommand": "next build",
  "outputDirectory": ".next"
}
```

#### Option B: Docker + Self-host

**장점**:
- ✅ 완전 통제
- ✅ 온프레미스 배포 가능

**트레이드오프**:
- ❌ 운영 비용
- ❌ 모니터링 직접 구축

**Dockerfile**:
```dockerfile
FROM node:20-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

COPY .next ./
COPY public ./public

EXPOSE 3000
CMD ["node", "server.js"]
```

---

## 4. 외부 의존성 (OpenAPI Parser)

### 4.1 @scalar/openapi-parser & html2canvas

#### @scalar/openapi-parser

**선택 근거**:
- ✅ OpenAPI 3.1 완전 지원
- ✅ YAML/JSON 파싱
- ✅ 웹 호환 (browser + Node.js)
- ✅ TypeScript 타입

**대안**:
| 도구 | v3.1 | 번들 | 선택 |
|------|------|------|------|
| @scalar | ✅ | 80KB | ✅ |
| swagger-parser | ❌ (3.0만) | 100KB | ❌ |
| apidom | ✅ | 200KB | ❌ (과도) |

#### html2canvas

**선택 근거**:
- ✅ Recharts 레이더 차트 → PNG 변환
- ✅ Client-side 렌더링 (서버 저장 0)
- ✅ DOMPurify 3.4.2 고정 (보안)

**설치**:
```bash
npm install html2canvas dompurify@3.4.2
```

**사용**:
```typescript
import { parseFromString } from '@scalar/openapi-parser';

async function parseOpenAPI(content: string) {
  const { parseResult, errors } = await parseFromString(content);
  
  if (errors?.length > 0) {
    throw new Error(errors.map(e => e.message).join('; '));
  }
  
  return parseResult;
}
```

---

## 5. 개발 의존성 (DevDependencies)

### 5.1 Build & Test

```json
{
  "devDependencies": {
    "@types/node": "^20.0.0",
    "@types/react": "^18.0.0",
    "@typescript-eslint/eslint-plugin": "^6.0.0",
    "eslint": "^8.0.0",
    "prettier": "^3.0.0",
    "vitest": "^1.0.0", // Unit testing
    "@testing-library/react": "^14.0.0",
    "msw": "^2.0.0" // Mock Service Worker
  }
}
```

### 5.2 Linting & Formatting

```json
{
  "eslintConfig": {
    "extends": ["next/core-web-vitals"],
    "rules": {
      "react/no-unescaped-entities": "off"
    }
  },
  "prettier": {
    "semi": true,
    "singleQuote": true,
    "trailingComma": "es5",
    "printWidth": 100
  }
}
```

---

## 6. 성능 최적화

### 6.1 Code Splitting

```typescript
// Dynamic imports for heavy components
const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => <Skeleton />
});

const RadarChart = dynamic(() => import('./charts/RadarChart'), {
  ssr: false,
  loading: () => <ChartSkeleton />
});
```

### 6.2 Image Optimization

```typescript
import Image from 'next/image';

// SVG logo (no Image needed)
<svg width={40} height={40}>...</svg>

// Or use SVG directly
import Logo from '@/public/logo.svg';
<Logo width={40} height={40} />
```

### 6.3 Bundle Analysis

```bash
npx next bundle-analyze
```

**목표**:
- Main bundle: < 150KB (gzip)
- Total: < 500KB (all chunks, gzip)

---

## 7. 보안 고려사항

### 7.1 XSS Prevention

```typescript
// ✅ Safe: React auto-escapes by default
<div>{userInput}</div>

// ❌ Dangerous (don't do)
<div dangerouslySetInnerHTML={{ __html: userInput }} />

// ✅ Safe: sanitize if needed
import DOMPurify from 'dompurify';
<div>{DOMPurify.sanitize(html)}</div>
```

### 7.2 HTTPS Only

```typescript
// .env.local (or Vercel)
NEXT_PUBLIC_API_URL=https://api.company.com

// Force HTTPS in route handlers
if (!request.url.startsWith('https://')) {
  return new Response('HTTPS only', { status: 403 });
}
```

### 7.3 API Key Security

```typescript
// ❌ Never do
const apiKey = process.env.API_KEY; // Exposed!

// ✅ Correct: User provides in UI
const apiKey = request.headers.get('Authorization')?.replace('Bearer ', '');
```

---

## 8. 번들 분석 및 목표

### 8.1 예상 번들 크기 (gzip)

```
next/image: 4KB
next/link: 3KB
React 19: 42KB
React Router (if used): 0KB (Next.js Router 사용)
Zustand: 2.8KB
Zod: 3.6KB
Tailwind CSS: 8KB
shadcn/ui components: 20KB
Recharts: 20KB
@scalar/openapi-parser: 30KB (lazy)
Monaco Editor: 0KB (lazy, 500KB on-demand)

Main: ~133KB
Lazy (Monaco): ~500KB

Total (gzip): ~200KB + on-demand
```

### 8.2 성능 목표 (Lighthouse)

| Metric | Target | Current |
|--------|--------|---------|
| FCP | < 1s | pending |
| LCP | < 2.5s | pending |
| CLS | < 0.1 | pending |
| TTI | < 3.5s | pending |

---

## 9. 마이그레이션 & 업그레이드 경로

### 9.1 향후 라이브러리 추가 (v2)

```json
{
  "dependencies": {
    "@tanstack/react-query": "^5.0.0", // For result caching
    "zustand-persist-storage": "^1.0.0", // For S3 storage
    "sentry": "^8.0.0" // Error tracking
  }
}
```

### 9.2 Node.js 버전 정책

- **Current**: 20.x (LTS)
- **Next**: 22.x (2024 Oct)
- **EOL**: 18.x (2025 Apr)

---

## 10. 체크리스트

### 초기 구성

- [ ] `create-next-app@latest` (TypeScript + Tailwind)
- [ ] Zustand + persist 설정
- [ ] shadcn/ui 컴포넌트 import
- [ ] Zod 스키마 정의
- [ ] @scalar/openapi-parser 통합
- [ ] Monaco Editor 동적 로드
- [ ] Recharts 설정

### 배포 전

- [ ] ESLint + Prettier 통과
- [ ] Vitest 단위 테스트 > 80% coverage
- [ ] TypeScript strict 모드 컴파일 성공
- [ ] Bundle size 분석 (< 200KB gzip)
- [ ] Lighthouse 점수 > 80
- [ ] HTTPS 강제 (route handler)
- [ ] sessionStorage security 검토

---

## 11. 문서 참조

- **03-architecture.md**: 시스템 아키텍처
- **04-data-model.md**: Zod 스키마 예시
- **06-screens.md**: UI 컴포넌트 상세
