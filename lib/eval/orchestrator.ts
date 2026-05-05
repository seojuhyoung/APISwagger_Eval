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
  const { spec, config, staticDiagnostic, signal } = input;
  const judgeModel = input.judgeModel ?? config.models[0]!;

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

  // concurrency limited execution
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
  const llmResp = await callLLM(
    config,
    {
      model,
      messages: [
        {
          role: "system",
          content:
            "당신은 사용자의 의도에 가장 잘 맞는 함수를 정확히 호출하는 도구입니다.",
        },
        { role: "user", content: endpoint.xQuestion ?? "" },
      ],
      temperature: config.temperature,
      max_tokens: config.maxTokens,
      tools,
      tool_choice: "auto",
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
  return {
    type: "object",
    properties,
    ...(required.length ? { required } : {}),
  };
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
