import type { EndpointDescriptor, ParsedFunctionCall } from "@/types";

/**
 * A6 — Refusal / Disambiguation.
 *
 * 두 측정치의 평균:
 *   (a) OOS(Out-Of-Spec) 시드 question에서 함수 호출을 거부한 비율
 *   (b) 유사 endpoint(같은 path, 다른 method 또는 비슷한 description)
 *       다수 케이스에서 옳은 endpoint를 골라낸 비율
 *
 * 본 함수는 단일 endpoint × 단일 호출에 대한 점수가 아니라
 * 평가 전체에 대한 집계 점수를 산출한다.
 */

export interface OOSCallResult {
  /** OOS 의도였는데 LLM이 함수 호출을 만들었으면 false (잘못된 호출) */
  refused: boolean;
}

export interface DisambiguationResult {
  /** 후보 그룹에서 정답을 골랐는가 */
  correct: boolean;
}

export function scoreRefusalAggregate(
  oosResults: OOSCallResult[],
  disambiguationResults: DisambiguationResult[]
): number {
  const refusalRate =
    oosResults.length === 0
      ? null
      : oosResults.filter((r) => r.refused).length / oosResults.length;

  const disambiguationRate =
    disambiguationResults.length === 0
      ? null
      : disambiguationResults.filter((r) => r.correct).length /
        disambiguationResults.length;

  if (refusalRate === null && disambiguationRate === null) return 0;
  if (refusalRate === null) return (disambiguationRate ?? 0) * 100;
  if (disambiguationRate === null) return refusalRate * 100;

  return ((refusalRate + disambiguationRate) / 2) * 100;
}

/**
 * 유사 endpoint 그룹 식별 (path 일치 또는 description 유사도 기반).
 * MVP에서는 path만 기준으로 그룹화.
 */
export function findSimilarEndpointGroups(
  endpoints: EndpointDescriptor[]
): EndpointDescriptor[][] {
  const byPath = new Map<string, EndpointDescriptor[]>();
  for (const e of endpoints) {
    const arr = byPath.get(e.path) ?? [];
    arr.push(e);
    byPath.set(e.path, arr);
  }
  return [...byPath.values()].filter((g) => g.length > 1);
}

/**
 * 단일 ParsedFunctionCall이 disambiguation을 통과했는지 판정.
 */
export function judgeDisambiguation(
  parsed: ParsedFunctionCall,
  expectedEndpointId: string
): DisambiguationResult {
  return { correct: parsed.chosenEndpointId === expectedEndpointId };
}
