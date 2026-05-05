import { describe, it, expect } from "vitest";
import {
  averageEndpointSelection,
  scoreEndpointSelection,
} from "@/lib/eval/endpointSelection";

describe("endpointSelection.scoreEndpointSelection", () => {
  it("정답이면 100점", () => {
    expect(scoreEndpointSelection("GET /users", "GET /users")).toBe(100);
  });
  it("다른 endpoint이면 0점", () => {
    expect(scoreEndpointSelection("GET /users", "POST /users")).toBe(0);
  });
  it("호출 안 하면 0점", () => {
    expect(scoreEndpointSelection(null, "POST /users")).toBe(0);
  });
});

describe("endpointSelection.averageEndpointSelection", () => {
  it("빈 배열이면 0", () => {
    expect(averageEndpointSelection([])).toBe(0);
  });
  it("100/0/100 평균은 ~66.67", () => {
    expect(averageEndpointSelection([100, 0, 100])).toBeCloseTo(66.67, 1);
  });
});
