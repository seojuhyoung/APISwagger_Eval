import { describe, it, expect } from "vitest";
import {
  findSimilarEndpointGroups,
  judgeDisambiguation,
  scoreRefusalAggregate,
} from "@/lib/eval/refusalScorer";
import type { EndpointDescriptor } from "@/types";

function ep(id: string, path: string, method: EndpointDescriptor["method"]): EndpointDescriptor {
  return {
    id,
    path,
    method,
    operationId: null,
    summary: null,
    description: null,
    tags: [],
    parameters: [],
    requestBodySchema: null,
    responseSchemas: {},
    xQuestion: null,
    xQuestionSource: "generator",
  };
}

describe("refusalScorer", () => {
  it("같은 path 다른 method는 similar group", () => {
    const groups = findSimilarEndpointGroups([
      ep("GET /users", "/users", "GET"),
      ep("POST /users", "/users", "POST"),
      ep("GET /products", "/products", "GET"),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveLength(2);
  });

  it("OOS 모두 거부 + disambiguation 모두 정답이면 100점", () => {
    const score = scoreRefusalAggregate(
      [{ refused: true }, { refused: true }],
      [{ correct: true }, { correct: true }]
    );
    expect(score).toBe(100);
  });

  it("OOS 절반만 거부 + disambiguation 모두 정답이면 75점", () => {
    const score = scoreRefusalAggregate(
      [{ refused: true }, { refused: false }],
      [{ correct: true }, { correct: true }]
    );
    expect(score).toBe(75);
  });

  it("둘 다 비어있으면 0점", () => {
    expect(scoreRefusalAggregate([], [])).toBe(0);
  });

  it("disambiguation은 chosenEndpointId로 판단", () => {
    const r = judgeDisambiguation(
      {
        chosenEndpointId: "GET /users",
        arguments: {},
        missingRequired: [],
        typeViolations: [],
        matchedExpected: true,
      },
      "GET /users"
    );
    expect(r.correct).toBe(true);
  });
});
