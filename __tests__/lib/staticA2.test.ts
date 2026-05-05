import { describe, it, expect } from "vitest";
import { computeStaticA2 } from "@/lib/eval/staticA2";
import type { EndpointDescriptor } from "@/types";

function endpoint(partial: Partial<EndpointDescriptor>): EndpointDescriptor {
  return {
    id: partial.id ?? "GET /x",
    path: partial.path ?? "/x",
    method: partial.method ?? "GET",
    operationId: null,
    summary: null,
    description: null,
    tags: [],
    parameters: partial.parameters ?? [],
    requestBodySchema: null,
    responseSchemas: {},
    xQuestion: null,
    xQuestionSource: "generator",
  };
}

const FULL_QUALITY: EndpointDescriptor[] = [
  endpoint({
    id: "GET /users",
    path: "/users",
    method: "GET",
    parameters: [
      {
        name: "role",
        in: "query",
        required: true,
        type: "string",
        format: null,
        enum: ["admin", "user"],
        pattern: null,
        example: "admin",
        description: "user role",
        schemaRef: "#/components/schemas/Role",
      },
      {
        name: "limit",
        in: "query",
        required: true,
        type: "integer",
        format: "int32",
        enum: null,
        pattern: null,
        example: 10,
        description: "limit",
        schemaRef: "#/components/schemas/Limit",
      },
    ],
  }),
  endpoint({
    id: "GET /users/{id}",
    path: "/users/{id}",
    method: "GET",
    parameters: [
      {
        name: "id",
        in: "path",
        required: true,
        type: "integer",
        format: "int64",
        enum: null,
        pattern: "^[0-9]+$",
        example: 1,
        description: "id",
        schemaRef: "#/components/schemas/Id",
      },
    ],
  }),
];

const EMPTY_QUALITY: EndpointDescriptor[] = [
  endpoint({
    id: "GET /a",
    parameters: [
      {
        name: "p",
        in: "query",
        required: false,
        type: null,
        format: null,
        enum: null,
        pattern: null,
        example: null,
        description: null,
        schemaRef: null,
      },
    ],
  }),
  endpoint({
    id: "GET /b",
    parameters: [
      {
        name: "q",
        in: "query",
        required: false,
        type: null,
        format: null,
        enum: null,
        pattern: null,
        example: null,
        description: null,
        schemaRef: null,
      },
    ],
  }),
];

describe("computeStaticA2", () => {
  it("is deterministic — same input yields same score", () => {
    const r1 = computeStaticA2(FULL_QUALITY);
    const r2 = computeStaticA2(FULL_QUALITY);
    expect(r1.score).toBe(r2.score);
    expect(r1.breakdown).toEqual(r2.breakdown);
  });

  it("scores >= 90 when type/required/constraint coverage is 100%", () => {
    const { score, breakdown } = computeStaticA2(FULL_QUALITY);
    expect(score).toBeGreaterThanOrEqual(90);
    expect(breakdown.typeRatio).toBe(1);
    expect(breakdown.requiredRatio).toBe(1);
    expect(breakdown.constraintRatio).toBe(1);
  });

  it("scores <= 30 when all parameters are empty", () => {
    const { score } = computeStaticA2(EMPTY_QUALITY);
    expect(score).toBeLessThanOrEqual(30);
  });

  it("returns neutral 50 for empty endpoint list", () => {
    const { score } = computeStaticA2([]);
    expect(score).toBe(50);
  });
});
