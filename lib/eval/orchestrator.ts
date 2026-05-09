import { callLLM, LLMError, type ChatToolDefinition } from "@/lib/llmClient";
import { judgeArgumentPlausibility } from "@/lib/eval/argPlausibility";
import {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  averageEndpointSelection,
  scoreEndpointSelection,
} from "@/lib/eval/endpointSelection";
import {
  findSimilarEndpointGroups,
  judgeDisambiguation,
  scoreRefusalAggregate,
  type DisambiguationResult,
  type OOSCallResult,
} from "@/lib/eval/refusalScorer";
import { buildParsedFunctionCall } from "@/lib/eval/schemaValidator";
import type {
  CallScore,
} from "@/lib/eval/scoreAggregator";
import { aggregateResult } from "@/lib/eval/scoreAggregator";
import type {
  EndpointDescriptor,
  EvaluationConfig,
  EvaluationResult,
  EvaluationRun,
  ModelCall,
  ModelCallFailure,
  ModelCallStatus,
  StaticDiagnosticResult,
  SwaggerSpec,
} from "@/types";

/**
 * 평가 오케스트레이터
 *
 * - endpoint × model × repetition 매트릭스 큐 생성
 * - concurrency 제한
 * - cancel signal 지원
 * - 진행 콜백
 * - retry는 호출자가 별도 단발 호출 (orchestrator는 1회만 시도)
 */

export interface OrchestratorInput {
  spec: SwaggerSpec;
  config: EvaluationConfig;
  staticDiagnostic: StaticDiagnosticResult;
  judgeModel?: string; // A5 평가용 (default = config.models[0])
  onProgress?: (run: Partial<EvaluationRun>) => void;
  signal?: AbortSignal;
}

export async function runEvaluation(
  input: OrchestratorInput
): Promise<EvaluationResult> {
  const { spec, config, signal } = input;
  const judgeModel = input.judgeModel ?? config.models[0]!;

  // A1 (Description Quality LLM-Judge)는 정적이지만 LLM 호출이 필요하므로
  // 사용자가 LLM 키를 입력한 평가 시작 시점에서 채워준다.
  let staticDiagnostic = input.staticDiagnostic;
  if (staticDiagnostic.A1 === null) {
    try {
      const { computeStaticA1 } = await import("./staticA1");
      const a1 = await computeStaticA1(spec.endpoints, config, judgeModel);
      staticDiagnostic = {
        ...staticDiagnostic,
        A1: a1.score,
        A1_breakdown: a1.breakdown,
      };
    } catch {
      // A1 실패는 평가 자체를 막지 않는다 — null 유지 + UI에서 "—"로 처리
    }
  }

  const endpointsWithQ = spec.endpoints.filter((e) => !!e.xQuestion);
  const tasks: { endpoint: EndpointDescriptor; model: string; rep: number }[] = [];
  for (const ep of endpointsWithQ) {
    for (const model of config.models) {
      for (let rep = 0; rep < config.repetitions; rep++) {
        tasks.push({ endpoint: ep, model, rep });
      }
    }
  }

  const total = tasks.length;
  const completedPerModel: Record<string, number> = {};
  const totalPerModel: Record<string, number> = {};
  for (const m of config.models) {
    completedPerModel[m] = 0;
    totalPerModel[m] = endpointsWithQ.length * config.repetitions;
  }

  const callScores: CallScore[] = [];
  const failures: ModelCallFailure[] = [];

  let completed = 0;
  const startedAt = Date.now();

  input.onProgress?.({
    state: "running",
    startedAt,
    completed: 0,
    total,
    progressPercent: 0,
    completedPerModel,
    totalPerModel,
    failures: [],
    currentTask: null,
    estimatedRemainingSec: null,
  });

  // concurrency limited execution. 강제 throttle 없이 사용자 설정 그대로.
  // 무료 티어/burst는 callLLM의 자동 backoff retry(5회 / 2-32s)로 흡수.
  const concurrency = Math.max(1, Math.min(config.concurrency, 8));
  let cursor = 0;

  async function worker() {
    while (cursor < tasks.length) {
      if (signal?.aborted) return;
      const idx = cursor++;
      const task = tasks[idx]!;
      const taskId = `${task.endpoint.id}::${task.model}::${task.rep}`;

      input.onProgress?.({
        currentTask: {
          taskId,
          endpointId: task.endpoint.id,
          model: task.model,
          repetitionIndex: task.rep,
          elapsedSeconds: 0,
        },
      });

      try {
        const result = await singleCall({
          endpoint: task.endpoint,
          model: task.model,
          rep: task.rep,
          spec,
          config,
          judgeModel,
          signal,
        });
        callScores.push(result);
      } catch (err) {
        const failure: ModelCallFailure = {
          taskId,
          endpointId: task.endpoint.id,
          model: task.model,
          errorType:
            err instanceof LLMError
              ? mapErrorKind(err.kind)
              : "unknown",
          errorMessage: (err as Error).message,
          retries: 0,
        };
        failures.push(failure);
      } finally {
        completed++;
        completedPerModel[task.model] = (completedPerModel[task.model] ?? 0) + 1;
        const elapsed = (Date.now() - startedAt) / 1000;
        const avgPerCall = completed > 0 ? elapsed / completed : 1;
        const estimatedRemaining = Math.max(0, (total - completed) * avgPerCall);

        input.onProgress?.({
          completed,
          total,
          progressPercent: total === 0 ? 0 : (completed / total) * 100,
          completedPerModel,
          totalPerModel,
          failures: [...failures],
          estimatedRemainingSec: estimatedRemaining,
        });
      }
    }
  }

  await Promise.all(
    Array.from({ length: concurrency }, () => worker())
  );

  // ---------- A6 (refusal/disambiguation) ----------
  const similarGroups = findSimilarEndpointGroups(endpointsWithQ);
  const disambiguationByModel: Record<string, DisambiguationResult[]> = {};
  for (const m of config.models) disambiguationByModel[m] = [];

  for (const cs of callScores) {
    const group = similarGroups.find((g) =>
      g.some((e) => e.id === cs.endpointId)
    );
    if (!group) continue;
    const expected = group.find((e) => e.id === cs.endpointId)!;
    if (cs.call.parsed) {
      disambiguationByModel[cs.model]!.push(
        judgeDisambiguation(cs.call.parsed, expected.id)
      );
    }
  }

  // OOS 측정은 v1에서 생략 — disambiguation 결과만 사용
  const a6ByModel: Record<string, number> = {};
  for (const m of config.models) {
    const dis = disambiguationByModel[m] ?? [];
    const oos: OOSCallResult[] = []; // 미수집
    a6ByModel[m] = scoreRefusalAggregate(oos, dis);
  }

  const aggregated = aggregateResult({
    models: config.models,
    endpoints: endpointsWithQ.map((e) => ({
      id: e.id,
      xQuestion: e.xQuestion ?? "",
    })),
    callScores,
    staticDiagnostic,
    runId: `run-${startedAt}`,
    a6ByModel,
  });

  input.onProgress?.({
    state: signal?.aborted ? "cancelled" : "done",
    endedAt: Date.now(),
    completed,
    progressPercent: 100,
    estimatedRemainingSec: 0,
    currentTask: null,
  });

  return aggregated;
}

interface SingleCallArgs {
  endpoint: EndpointDescriptor;
  model: string;
  rep: number;
  spec: SwaggerSpec;
  config: EvaluationConfig;
  judgeModel: string;
  signal?: AbortSignal;
}

async function singleCall(args: SingleCallArgs): Promise<CallScore> {
  const { endpoint, model, rep, spec, config, judgeModel, signal } = args;
  const tools = buildToolsForSpec(spec);

  const t0 = Date.now();
  const now = new Date();
  const todayKst = formatKstDate(now);
  const tomorrowKst = formatKstDate(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  const nowIsoKst = formatKstIso(now);

  const systemPrompt = `당신은 OpenAPI 함수를 정확히 호출하는 도구입니다.

핵심 규칙:
1. 사용자 의도와 가장 잘 맞는 함수를 호출하세요. 추론 가능하면 반드시 호출하세요 — 인자가 모호해도 합리적 기본값으로 채우세요.
2. 함수의 description에 명시된 자연어 → 인자 변환 규칙을 우선 따르세요.
3. 시간 기준점:
   - 현재 시각: ${nowIsoKst}
   - 오늘 = ${todayKst} (KST 00:00:00+09:00 ~ 23:59:59+09:00)
   - 내일 = ${tomorrowKst}
4. duration 자연어:
   - "1시간" / "한 시간동안" = 60분
   - "30분" = 30분
   - "퇴근 전까지" = 같은 날 18:00:00+09:00
5. 명시되지 않은 optional 인자는 채우지 마세요.
6. 명시되지 않은 required 인자는 description의 기본값 정책을 따르거나 가장 합리적인 값을 추론하여 채우세요.
7. enum이 정의된 인자는 enum 값 중 의도에 가장 가까운 것을 선택하세요.`;

  const llmResp = await callLLM(
    config,
    {
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: endpoint.xQuestion ?? "" },
      ],
      temperature: config.temperature,
      max_tokens: Math.max(config.maxTokens, 800),
      tools,
      tool_choice: config.toolChoice ?? "required",
    },
    signal
  );
  const latencyMs = Date.now() - t0;

  const message = llmResp.choices?.[0]?.message;
  const toolCall = message?.tool_calls?.[0];
  let chosenEndpointId: string | null = null;
  let rawArgs: Record<string, unknown> = {};
  let status: ModelCallStatus = "success";

  if (toolCall) {
    chosenEndpointId = decodeFunctionName(toolCall.function.name);
    try {
      rawArgs = JSON.parse(toolCall.function.arguments) as Record<string, unknown>;
    } catch {
      rawArgs = {};
      status = "schema_error";
    }
  } else {
    status = "refusal";
  }

  const parsed = buildParsedFunctionCall(endpoint, chosenEndpointId, rawArgs);

  // A3
  const a3 = scoreEndpointSelection(chosenEndpointId, endpoint.id);
  // A4 (already inside parsed)
  const a4 = parsed.a4Score;
  // A5 — judge (function call이 있을 때만 호출, 없으면 0)
  let a5 = 0;
  let judgeVerdict: ModelCall["judgeVerdict"] = null;
  if (chosenEndpointId) {
    const verdict = await judgeArgumentPlausibility({
      endpoint,
      xQuestion: endpoint.xQuestion ?? "",
      llmArgs: rawArgs,
      judgeModel,
      cfg: config,
      signal,
    });
    a5 = verdict.score;
    judgeVerdict = {
      score: verdict.score,
      reason: verdict.reason,
      confidence: verdict.confidence,
    };
  }
  // A6 per-call: OOS는 본 케이스가 아니므로 0 처리, 집계 단계에서 disambiguation으로 다시 계산
  const a6Local = 0;

  const call: ModelCall = {
    id: `${endpoint.id}::${model}::${rep}`,
    endpointId: endpoint.id,
    model,
    repetitionIndex: rep,
    prompt: { tools, intent: endpoint.xQuestion ?? "" },
    rawResponse: llmResp,
    parsed,
    latencyMs,
    tokenUsage: {
      prompt: llmResp.usage?.prompt_tokens ?? 0,
      completion: llmResp.usage?.completion_tokens ?? 0,
      total: llmResp.usage?.total_tokens ?? 0,
    },
    status,
    judgeVerdict,
    timestamp: Date.now(),
  };

  return {
    endpointId: endpoint.id,
    model,
    repetitionIndex: rep,
    call,
    A3: a3,
    A4: a4,
    A5: a5,
    A6: a6Local,
  };
}

function buildToolsForSpec(spec: SwaggerSpec): ChatToolDefinition[] {
  return spec.endpoints
    .filter((e) => !!e.xQuestion)
    .map((e) => ({
      type: "function" as const,
      function: {
        name: encodeFunctionName(e.id),
        description: e.summary ?? e.description ?? "",
        parameters: buildParametersSchema(e),
      },
    }));
}

function buildParametersSchema(e: EndpointDescriptor): object {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];

  // path / query / header parameters
  for (const p of e.parameters) {
    properties[p.name] = {
      type: p.type ?? "string",
      ...(p.enum ? { enum: p.enum } : {}),
      ...(p.format ? { format: p.format } : {}),
      ...(p.pattern ? { pattern: p.pattern } : {}),
      ...(p.description ? { description: p.description } : {}),
    };
    if (p.required) required.push(p.name);
  }

  // requestBody fields (POST/PUT/PATCH) — LLM에게 body 인자도 노출
  const rb = e.requestBodySchema as
    | { properties?: Record<string, unknown>; required?: string[] }
    | null
    | undefined;
  if (rb && typeof rb === "object") {
    if (rb.properties) {
      for (const [name, schema] of Object.entries(rb.properties)) {
        // 이미 path/query에 같은 이름이 있으면 body는 스킵
        if (!(name in properties)) {
          properties[name] = schema;
        }
      }
    }
    if (Array.isArray(rb.required)) {
      for (const name of rb.required) {
        if (!required.includes(name)) required.push(name);
      }
    }
  }

  return {
    type: "object",
    properties,
    ...(required.length ? { required } : {}),
  };
}

function formatKstDate(d: Date): string {
  // KST = UTC+9
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const day = String(kst.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatKstIso(d: Date): string {
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const day = String(kst.getUTCDate()).padStart(2, "0");
  const h = String(kst.getUTCHours()).padStart(2, "0");
  const mn = String(kst.getUTCMinutes()).padStart(2, "0");
  const s = String(kst.getUTCSeconds()).padStart(2, "0");
  return `${y}-${m}-${day}T${h}:${mn}:${s}+09:00`;
}

const FN_SAFE_RE = /[^a-zA-Z0-9_]/g;
const __fnIdMap = new Map<string, string>();

export function encodeFunctionName(endpointId: string): string {
  const safe = endpointId.replace(FN_SAFE_RE, "_").slice(0, 64);
  __fnIdMap.set(safe, endpointId);
  return safe;
}

function decodeFunctionName(name: string): string {
  return __fnIdMap.get(name) ?? name;
}

function mapErrorKind(kind: LLMError["kind"]): ModelCallFailure["errorType"] {
  switch (kind) {
    case "timeout":
      return "timeout";
    case "network":
      return "network";
    case "http":
      return "http_error";
    case "parse":
      return "parse_error";
    default:
      return "unknown";
  }
}
