"use client";

// @TASK P2 - ConfigSection
// @SPEC specs/screens/wizard-config.yaml

import React, { useState } from "react";
import { Eye, EyeOff, Lock, ChevronDown, ChevronUp, X, Plus } from "lucide-react";
import { useWizardStore } from "@/store/wizardStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { EstimatedCostBanner } from "./EstimatedCostBanner";
import { cn } from "@/lib/utils";

const PRESET_MODELS = ["gpt-4", "gpt-4-turbo", "claude-3-sonnet", "claude-3-opus"];
const REPETITION_OPTIONS = [
  { value: 1 as const, label: "빠름", sub: "1회" },
  { value: 3 as const, label: "표준", sub: "3회" },
  { value: 5 as const, label: "상세", sub: "5회" },
];
const CONCURRENCY_OPTIONS = [1, 3, 5] as const;

export function ConfigSection() {
  const config = useWizardStore((s) => s.config);
  const setConfig = useWizardStore((s) => s.setConfig);
  const setStep = useWizardStore((s) => s.setStep);

  const [showApiKey, setShowApiKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [customModelInput, setCustomModelInput] = useState("");
  const [endpointError, setEndpointError] = useState<string | null>(null);

  function validateEndpoint(url: string) {
    if (!url) return null;
    try {
      const u = new URL(url);
      if (!u.protocol.startsWith("https")) return "https:// URL만 허용됩니다";
      return null;
    } catch {
      return "유효한 URL 형식이 아닙니다";
    }
  }

  function handleEndpointChange(value: string) {
    setConfig({ gatewayEndpoint: value });
    setEndpointError(validateEndpoint(value));
  }

  function handleModelToggle(model: string) {
    const selected = config.models;
    if (selected.includes(model)) {
      setConfig({ models: selected.filter((m) => m !== model) });
    } else {
      if (selected.length >= 5) return;
      setConfig({ models: [...selected, model] });
    }
  }

  function handleAddCustomModel() {
    const trimmed = customModelInput.trim();
    if (!trimmed || config.models.includes(trimmed) || config.models.length >= 5) return;
    setConfig({ models: [...config.models, trimmed] });
    setCustomModelInput("");
  }

  const canProceed =
    !endpointError &&
    config.gatewayEndpoint.startsWith("https://") &&
    config.apiKey.length > 0 &&
    config.models.length >= 1;

  return (
    <section aria-label="설정" className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">2. 설정</h2>
        <p className="mt-1 text-sm text-muted-foreground">LLM 평가 파라미터를 설정합니다</p>
      </div>

      {/* LLM Endpoint */}
      <div className="space-y-1.5">
        <Label htmlFor="gateway-endpoint">LLM 게이트웨이 엔드포인트</Label>
        <Input
          id="gateway-endpoint"
          type="url"
          placeholder="https://llm-api.company.com/v1/chat/completions"
          value={config.gatewayEndpoint}
          onChange={(e) => handleEndpointChange(e.target.value)}
          aria-describedby={endpointError ? "endpoint-error" : undefined}
          aria-invalid={!!endpointError}
          className={cn(endpointError && "border-destructive")}
        />
        {endpointError && (
          <p id="endpoint-error" className="text-xs text-destructive" role="alert">
            {endpointError}
          </p>
        )}
      </div>

      {/* API Key */}
      <div className="space-y-1.5">
        <Label htmlFor="api-key">
          API 키
          <span className="ml-2 inline-flex items-center gap-1 text-xs font-normal text-muted-foreground">
            <Lock className="h-3 w-3" />
            세션 동안만 저장 (sessionStorage)
          </span>
        </Label>
        <div className="relative">
          <Input
            id="api-key"
            type={showApiKey ? "text" : "password"}
            placeholder="sk-..."
            value={config.apiKey}
            onChange={(e) => setConfig({ apiKey: e.target.value })}
            className="pr-10"
            autoComplete="off"
          />
          <button
            type="button"
            onClick={() => setShowApiKey((v) => !v)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
            aria-label={showApiKey ? "API 키 숨기기" : "API 키 표시"}
          >
            {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Model Multi-select */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>모델 선택 (최대 5개)</Label>
          <span className="text-xs text-muted-foreground">{config.models.length}/5</span>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="모델 선택">
          {PRESET_MODELS.map((model) => {
            const selected = config.models.includes(model);
            const disabled = !selected && config.models.length >= 5;
            return (
              <button
                key={model}
                type="button"
                onClick={() => handleModelToggle(model)}
                disabled={disabled}
                aria-pressed={selected}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-muted",
                  disabled && "pointer-events-none opacity-40"
                )}
              >
                {model}
              </button>
            );
          })}
        </div>
        {/* Custom model chips */}
        {config.models.filter((m) => !PRESET_MODELS.includes(m)).map((m) => (
          <div key={m} className="inline-flex items-center gap-1 rounded-full border border-primary bg-primary/10 px-3 py-1 text-sm">
            {m}
            <button
              type="button"
              onClick={() => handleModelToggle(m)}
              className="ml-1 rounded-full hover:bg-destructive/20"
              aria-label={`${m} 제거`}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
        {/* Custom add */}
        {config.models.length < 5 && (
          <div className="flex gap-2">
            <Input
              placeholder="커스텀 모델 ID 추가..."
              value={customModelInput}
              onChange={(e) => setCustomModelInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddCustomModel()}
              className="h-9 max-w-xs text-sm"
              aria-label="커스텀 모델 입력"
            />
            <Button size="sm" variant="outline" onClick={handleAddCustomModel} disabled={!customModelInput.trim()}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {/* Repetition picker */}
      <div className="space-y-2">
        <Label>반복 횟수</Label>
        <div className="flex gap-2" role="group" aria-label="반복 횟수 선택">
          {REPETITION_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setConfig({ repetitions: opt.value })}
              aria-pressed={config.repetitions === opt.value}
              className={cn(
                "flex flex-col items-center rounded-md border px-4 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                config.repetitions === opt.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:bg-muted"
              )}
            >
              <span className="font-semibold">{opt.label}</span>
              <span className="text-xs opacity-70">{opt.sub}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Estimated cost */}
      <EstimatedCostBanner />

      {/* Advanced options toggle */}
      <div className="rounded-md border">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          aria-expanded={showAdvanced}
          className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
        >
          <span>고급 옵션</span>
          {showAdvanced ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {showAdvanced && (
          <div className="space-y-5 border-t px-4 py-4">
            {/* Temperature */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="temperature">Temperature</Label>
                <span className="text-sm font-mono">{config.temperature.toFixed(1)}</span>
              </div>
              <Slider
                value={[config.temperature]}
                min={0}
                max={2}
                step={0.1}
                onValueChange={([v]) => setConfig({ temperature: v })}
                aria-label="Temperature 슬라이더"
              />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>0 (결정적)</span>
                <span>2 (창의적)</span>
              </div>
            </div>

            {/* Max tokens */}
            <div className="space-y-1.5">
              <Label htmlFor="max-tokens">Max Tokens</Label>
              <Input
                id="max-tokens"
                type="number"
                min={50}
                value={config.maxTokens}
                onChange={(e) => setConfig({ maxTokens: Math.max(50, parseInt(e.target.value) || 50) })}
                className="max-w-[160px]"
              />
            </div>

            {/* Timeout */}
            <div className="space-y-1.5">
              <Label htmlFor="timeout">타임아웃 (초)</Label>
              <Input
                id="timeout"
                type="number"
                min={5}
                value={config.timeoutSeconds}
                onChange={(e) => setConfig({ timeoutSeconds: Math.max(5, parseInt(e.target.value) || 5) })}
                className="max-w-[160px]"
              />
            </div>

            {/* Concurrency */}
            <div className="space-y-2">
              <Label>동시 호출 수</Label>
              <div className="flex gap-2" role="group" aria-label="동시 호출 수 선택">
                {CONCURRENCY_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setConfig({ concurrency: opt })}
                    aria-pressed={config.concurrency === opt}
                    className={cn(
                      "rounded-md border px-4 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      config.concurrency === opt
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background hover:bg-muted"
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <div className="flex justify-between pt-2">
        <Button variant="outline" onClick={() => setStep("intake")}>
          ← 뒤로
        </Button>
        <Button disabled={!canProceed} onClick={() => setStep("run")}>
          다음: 실행 →
        </Button>
      </div>
    </section>
  );
}
