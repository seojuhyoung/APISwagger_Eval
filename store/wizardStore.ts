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

const DEFAULT_CONFIG: EvaluationConfig = {
  gatewayEndpoint: "",
  apiKey: "",
  models: [],
  repetitions: 1,
  temperature: 0.1,
  maxTokens: 200,
  timeoutSeconds: 30,
  concurrency: 3,
  endpointFilter: null,
  gatewayReachable: null,
};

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
    const apiKey = readSession(SS_KEY_API);
    const gatewayEndpoint = readSession(SS_KEY_GATEWAY);
    if (apiKey || gatewayEndpoint) {
      set({
        config: {
          ...get().config,
          apiKey,
          gatewayEndpoint,
        },
      });
    }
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
