import { create } from "zustand";
import type {
  CostEstimate,
  EvaluationConfig,
  EvaluationResult,
  EvaluationRun,
  StaticDiagnosticResult,
  SwaggerSpec,
  WizardStep,
  XQuestionSet,
} from "@/types";
import {
  ENV_DEFAULTS,
  fetchRuntimeJson,
  mergeDefaults,
  type RuntimeDefaults,
} from "@/lib/runtimeConfig";

const SS_KEY_API = "apiswagger.config.apiKey";
const SS_KEY_GATEWAY = "apiswagger.config.gatewayEndpoint";

function readSession(key: string): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeSession(key: string, value: string) {
  if (typeof window === "undefined") return;
  try {
    if (value) window.sessionStorage.setItem(key, value);
    else window.sessionStorage.removeItem(key);
  } catch {
    /* sessionStorage 차단 환경 무시 */
  }
}

function configFromDefaults(d: RuntimeDefaults): EvaluationConfig {
  return {
    provider: d.provider,
    gatewayEndpoint: d.gateway,
    apiKey: d.apiKey,
    models: [...d.models],
    repetitions: d.repetitions,
    temperature: d.temperature,
    maxTokens: d.maxTokens,
    timeoutSeconds: d.timeoutSeconds,
    concurrency: d.concurrency,
    toolChoice: "required",
    endpointFilter: null,
    gatewayReachable: null,
  };
}

const DEFAULT_CONFIG: EvaluationConfig = configFromDefaults(ENV_DEFAULTS);

const DEFAULT_RUN: EvaluationRun = {
  runId: "",
  state: "idle",
  startedAt: null,
  endedAt: null,
  completed: 0,
  total: 0,
  progressPercent: 0,
  completedPerModel: {},
  totalPerModel: {},
  currentTask: null,
  failures: [],
  estimatedRemainingSec: null,
};

interface WizardState {
  step: WizardStep;
  spec: SwaggerSpec | null;
  xQuestionSet: XQuestionSet | null;
  staticDiagnostic: StaticDiagnosticResult | null;
  config: EvaluationConfig;
  costEstimate: CostEstimate | null;
  run: EvaluationRun;
  result: EvaluationResult | null;

  // setters
  setStep: (step: WizardStep) => void;
  setSpec: (spec: SwaggerSpec | null) => void;
  setXQuestionSet: (xqs: XQuestionSet | null) => void;
  setStaticDiagnostic: (d: StaticDiagnosticResult | null) => void;
  setConfig: (patch: Partial<EvaluationConfig>) => void;
  setCostEstimate: (c: CostEstimate | null) => void;
  setRun: (patch: Partial<EvaluationRun>) => void;
  resetRun: () => void;
  setResult: (r: EvaluationResult | null) => void;

  // session-storage backed key handling
  hydrateFromSession: () => void;
  hydrateFromRuntimeJson: () => Promise<void>;
  clearAll: () => void;
}

export const useWizardStore = create<WizardState>((set, get) => ({
  step: "intake",
  spec: null,
  xQuestionSet: null,
  staticDiagnostic: null,
  config: DEFAULT_CONFIG,
  costEstimate: null,
  run: { ...DEFAULT_RUN },
  result: null,

  setStep: (step) => set({ step }),
  setSpec: (spec) => set({ spec }),
  setXQuestionSet: (xQuestionSet) => set({ xQuestionSet }),
  setStaticDiagnostic: (staticDiagnostic) => set({ staticDiagnostic }),

  setConfig: (patch) => {
    const next = { ...get().config, ...patch } as EvaluationConfig;
    if (patch.apiKey !== undefined) writeSession(SS_KEY_API, patch.apiKey ?? "");
    if (patch.gatewayEndpoint !== undefined)
      writeSession(SS_KEY_GATEWAY, patch.gatewayEndpoint ?? "");
    set({ config: next });
  },

  setCostEstimate: (costEstimate) => set({ costEstimate }),

  setRun: (patch) => set({ run: { ...get().run, ...patch } as EvaluationRun }),
  resetRun: () => set({ run: { ...DEFAULT_RUN } }),

  setResult: (result) => set({ result }),

  hydrateFromSession: () => {
    const sessionKey = readSession(SS_KEY_API);
    const sessionGw = readSession(SS_KEY_GATEWAY);
    const cur = get().config;
    set({
      config: {
        ...cur,
        // sessionStorage가 있으면 우선, 없으면 현재값(=env 디폴트) 유지
        apiKey: sessionKey || cur.apiKey,
        gatewayEndpoint: sessionGw || cur.gatewayEndpoint,
      },
    });
  },

  hydrateFromRuntimeJson: async () => {
    const json = await fetchRuntimeJson();
    if (!json || Object.keys(json).length === 0) return;
    const merged = mergeDefaults(ENV_DEFAULTS, json);
    const cur = get().config;
    set({
      config: {
        ...cur,
        // sessionStorage 입력은 보존, 비어있는 곳만 runtime json으로 채움
        gatewayEndpoint: cur.gatewayEndpoint || merged.gateway,
        apiKey: cur.apiKey || merged.apiKey,
        models: cur.models.length > 0 ? cur.models : merged.models,
        repetitions: cur.repetitions ?? merged.repetitions,
        temperature: cur.temperature ?? merged.temperature,
        maxTokens: cur.maxTokens ?? merged.maxTokens,
        timeoutSeconds: cur.timeoutSeconds ?? merged.timeoutSeconds,
        concurrency: cur.concurrency ?? merged.concurrency,
      },
    });
  },

  clearAll: () => {
    writeSession(SS_KEY_API, "");
    writeSession(SS_KEY_GATEWAY, "");
    set({
      step: "intake",
      spec: null,
      xQuestionSet: null,
      staticDiagnostic: null,
      config: DEFAULT_CONFIG,
      costEstimate: null,
      run: { ...DEFAULT_RUN },
      result: null,
    });
  },
}));
