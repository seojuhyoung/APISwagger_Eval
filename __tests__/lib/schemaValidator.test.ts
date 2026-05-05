import { describe, it, expect } from "vitest";
import { validateFunctionCallArgs } from "@/lib/eval/schemaValidator";
import type { EndpointDescriptor } from "@/types";

const baseEndpoint: EndpointDescriptor = {
  id: "GET /weather",
  path: "/weather",
  method: "GET",
  operationId: "getWeather",
  summary: null,
  description: null,
  tags: [],
  parameters: [
    { name: "city", in: "query", required: true, type: "string" },
    {
      name: "unit",
      in: "query",
      required: false,
      type: "string",
      enum: ["metric", "imperial"],
    },
  ],
  requestBodySchema: null,
  responseSchemas: {},
  xQuestion: "현재 도시 날씨 알려줘",
  xQuestionSource: "generator",
};

describe("schemaValidator.validateFunctionCallArgs", () => {
  it("모든 필수 인자가 채워지고 타입 일치하면 100점", () => {
    const r = validateFunctionCallArgs(baseEndpoint, { city: "Seoul", unit: "metric" });
    expect(r.score).toBe(100);
    expect(r.missingRequired).toEqual([]);
    expect(r.typeViolations).toEqual([]);
  });

  it("필수 인자 누락은 30점 차감", () => {
    const r = validateFunctionCallArgs(baseEndpoint, {});
    expect(r.missingRequired).toContain("city");
    expect(r.score).toBe(70);
  });

  it("타입 불일치는 15점 차감", () => {
    const r = validateFunctionCallArgs(baseEndpoint, { city: 123 as unknown as string });
    expect(r.typeViolations).toHaveLength(1);
    expect(r.typeViolations[0]?.violationKind).toBe("type_mismatch");
    expect(r.score).toBe(85);
  });

  it("enum 위반은 20점 차감", () => {
    const r = validateFunctionCallArgs(baseEndpoint, {
      city: "Seoul",
      unit: "celsius",
    });
    expect(r.typeViolations[0]?.violationKind).toBe("enum_violation");
    expect(r.score).toBe(80);
  });

  it("결정성 — 같은 입력은 같은 출력", () => {
    const a = validateFunctionCallArgs(baseEndpoint, { city: "Seoul" });
    const b = validateFunctionCallArgs(baseEndpoint, { city: "Seoul" });
    expect(a).toEqual(b);
  });
});
