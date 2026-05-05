import { describe, it, expect, vi, beforeEach } from "vitest";
import type { EndpointDescriptor, EvaluationConfig } from "@/types";

vi.mock("@/lib/llmClient", () => {
  return {
    callLLM: vi.fn(),
    LLMError: class LLMError extends Error {
      kind: string;
      constructor(message: string, kind: string) {
        super(message);
        this.kind = kind;
      }
    },
  };
});

import { callLLM } from "@/lib/llmClient";
import { generateXQuestionAutofill } from "@/lib/eval/xQuestionAutofill";

const mockedCallLLM = callLLM as unknown as ReturnType<typeof vi.fn>;

function endpoint(partial: Partial<EndpointDescriptor>): EndpointDescriptor {
  return {
    id: partial.id ?? "GET /x",
    path: partial.path ?? "/x",
    method: partial.method ?? "GET",
    operationId: null,
    summary: partial.summary ?? null,
    description: partial.description ?? null,
    tags: [],
    parameters: partial.parameters ?? [],
    requestBodySchema: null,
    responseSchemas: {},
    xQuestion: null,
    xQuestionSource: "generator",
  };
}

const cfg: Pick<EvaluationConfig, "gatewayEndpoint" | "apiKey" | "timeoutSeconds"> = {
  gatewayEndpoint: "https://example.com/v1",
  apiKey: "test-key",
  timeoutSeconds: 30,
};

describe("generateXQuestionAutofill", () => {
  beforeEach(() => {
    mockedCallLLM.mockReset();
  });

  it("returns one autofill candidate per missing endpoint", async () => {
    const missing: EndpointDescriptor[] = [
      endpoint({ id: "GET /users", path: "/users", method: "GET", summary: "List users" }),
      endpoint({ id: "POST /users", path: "/users", method: "POST", summary: "Create user" }),
      endpoint({ id: "DELETE /users/{id}", path: "/users/{id}", method: "DELETE", summary: "Delete user" }),
    ];

    const responses = [
      "사용자 목록을 보여줘",
      "새 사용자를 만들어줘",
      "id가 5인 사용자를 삭제해줘",
    ];

    let i = 0;
    mockedCallLLM.mockImplementation(async () => {
      const content = responses[i++] ?? "";
      return {
        model: "test-model",
        choices: [{ index: 0, message: { role: "assistant", content } }],
      };
    });

    const candidates = await generateXQuestionAutofill(missing, cfg, "test-model");

    expect(candidates).toHaveLength(3);
    expect(candidates[0]?.endpointId).toBe("GET /users");
    expect(candidates[0]?.suggested).toBe("사용자 목록을 보여줘");
    expect(candidates[0]?.confidence).toBeCloseTo(0.7);
    expect(candidates[0]?.status).toBe("pending");

    expect(candidates[1]?.suggested).toBe("새 사용자를 만들어줘");
    expect(candidates[2]?.suggested).toBe("id가 5인 사용자를 삭제해줘");

    expect(mockedCallLLM).toHaveBeenCalledTimes(3);
  });

  it("returns empty array when missing list is empty", async () => {
    const result = await generateXQuestionAutofill([], cfg, "test-model");
    expect(result).toEqual([]);
    expect(mockedCallLLM).not.toHaveBeenCalled();
  });
});
