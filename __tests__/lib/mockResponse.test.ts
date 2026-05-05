import { describe, it, expect } from "vitest";
import { generateMockResponse } from "@/lib/eval/mockResponse";
import type { EndpointDescriptor } from "@/types";

function ep(responseSchemas: Record<string, unknown>): EndpointDescriptor {
  return {
    id: "GET /x",
    path: "/x",
    method: "GET",
    operationId: null,
    summary: null,
    description: null,
    tags: [],
    parameters: [],
    requestBodySchema: null,
    responseSchemas,
    xQuestion: null,
    xQuestionSource: "generator",
  };
}

describe("mockResponse.generateMockResponse", () => {
  it("response 정의가 없으면 기본 ok mock", () => {
    const m = generateMockResponse(ep({}));
    expect(m).toEqual({ ok: true, mocked: true });
  });

  it("example이 있으면 그것을 그대로 반환", () => {
    const m = generateMockResponse(
      ep({ "200": { type: "object", example: { foo: 42 } } })
    );
    expect(m).toEqual({ foo: 42 });
  });

  it("type:string + format:date-time → ISO 문자열", () => {
    const m = generateMockResponse(
      ep({ "200": { type: "string", format: "date-time" } })
    );
    expect(typeof m).toBe("string");
    expect((m as unknown as string).includes("T")).toBe(true);
  });

  it("type:object + properties → 각 속성 채움", () => {
    const m = generateMockResponse(
      ep({
        "200": {
          type: "object",
          properties: {
            id: { type: "integer" },
            name: { type: "string" },
            tags: { type: "array", items: { type: "string" } },
          },
        },
      })
    );
    expect(m).toEqual({ id: 0, name: "string", tags: ["string"] });
  });
});
