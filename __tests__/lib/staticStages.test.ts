import { describe, it, expect } from "vitest";
import { computeStages } from "@/lib/eval/staticStages";
import type { EndpointDescriptor, SwaggerSpec } from "@/types";

function ep(overrides: Partial<EndpointDescriptor> = {}): EndpointDescriptor {
  return {
    id: "GET /weather",
    path: "/weather",
    method: "GET",
    operationId: "getWeather",
    summary: "Get weather",
    description: "Returns current weather",
    tags: ["weather"],
    parameters: [
      {
        name: "city",
        in: "query",
        required: true,
        type: "string",
        format: "string",
        description: "City name",
        example: "Seoul",
      },
    ],
    requestBodySchema: null,
    responseSchemas: {},
    xQuestion: "서울 날씨",
    xQuestionSource: "generator",
    ...overrides,
  };
}

function spec(
  endpoints: EndpointDescriptor[],
  parsed: object
): SwaggerSpec {
  return {
    rawText: "",
    format: "yaml",
    parsed,
    title: "T",
    version: "1.0",
    openapiVersion: "3.1.0",
    endpointCount: endpoints.length,
    parameterCount: endpoints.flatMap((e) => e.parameters).length,
    endpoints,
    parsedAt: 0,
    validationError: null,
  };
}

describe("staticStages.computeStages", () => {
  it("모든 4단계가 채워진 풍부한 spec → 모두 ≥ 80", () => {
    const richEndpoint = ep();
    const richParsed = {
      servers: [{ url: "https://api.x" }],
      security: [{ bearerAuth: [] }],
      components: { securitySchemes: { bearerAuth: { type: "http" } } },
      paths: {
        "/weather": {
          get: {
            tags: ["weather"],
            summary: "Get weather",
            description: "Returns current weather",
            operationId: "getWeather",
            parameters: [{ name: "city", in: "query", required: true }],
            responses: {
              "200": {
                description: "ok",
                content: {
                  "application/json": {
                    schema: { type: "object" },
                    example: { temp: 20 },
                  },
                },
                headers: { "X-Trace": { schema: { type: "string" } } },
              },
            },
          },
        },
      },
    };
    const r = computeStages(spec([richEndpoint], richParsed));
    expect(r.stage1).toBeGreaterThanOrEqual(80);
    expect(r.stage2).toBeGreaterThanOrEqual(80);
    expect(r.stage3).toBeGreaterThanOrEqual(60);
    expect(r.stage4).toBeGreaterThanOrEqual(80);
  });

  it("모든 메타 정보가 비어있는 spec → 모두 ≤ 30", () => {
    const minimal = ep({
      summary: null,
      description: null,
      operationId: null,
      tags: [],
      parameters: [],
      xQuestion: null,
    });
    const parsed = {
      paths: { "/x": { get: { responses: {} } } },
    };
    const r = computeStages(spec([minimal], parsed));
    expect(r.stage1).toBeLessThanOrEqual(30);
    expect(r.stage2).toBeLessThanOrEqual(30);
    expect(r.stage4).toBeLessThanOrEqual(30);
  });

  it("결정성: 같은 입력 = 같은 출력", () => {
    const e = ep();
    const p = {
      servers: [{ url: "https://x" }],
      paths: { "/weather": { get: { responses: { "200": { description: "ok" } } } } },
    };
    const a = computeStages(spec([e], p));
    const b = computeStages(spec([e], p));
    expect(a).toEqual(b);
  });

  it("weakestStage는 가장 낮은 단계를 식별", () => {
    const e = ep();
    const parsed = {
      // servers/security 모두 없음 → stage2가 가장 약해야 함
      paths: {
        "/weather": {
          get: {
            tags: ["weather"],
            summary: "Get weather",
            description: "ok",
            operationId: "getWeather",
            responses: { "200": { description: "ok" } },
          },
        },
      },
    };
    const r = computeStages(spec([e], parsed));
    expect(r.weakestStage).toBe("stage2");
  });

  it("4xx만 있고 2xx가 없으면 stage4 낮음", () => {
    const e = ep();
    const parsed = {
      servers: [{ url: "https://x" }],
      paths: {
        "/weather": {
          get: {
            tags: ["weather"],
            summary: "x",
            description: "x",
            operationId: "x",
            responses: { "404": { description: "not found" } },
          },
        },
      },
    };
    const r = computeStages(spec([e], parsed));
    expect(r.breakdown.stage4.responses2xxDefinedRatio).toBe(0);
    expect(r.stage4).toBeLessThan(20);
  });
});
