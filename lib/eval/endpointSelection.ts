/**
 * A3 — Endpoint Selection 점수.
 *
 * Deterministic.
 *   - chosenEndpointId === expectedEndpointId → 100
 *   - 다른 endpoint 호출 → 0
 *   - 함수 호출 자체 안 함 (refusal) → 0 (단, OOS 시드일 때는 A6에서 처리하므로 이 함수는 일반 케이스 전용)
 */
export function scoreEndpointSelection(
  chosenEndpointId: string | null,
  expectedEndpointId: string
): number {
  if (!chosenEndpointId) return 0;
  return chosenEndpointId === expectedEndpointId ? 100 : 0;
}

/**
 * 여러 호출(반복)에 대한 평균.
 */
export function averageEndpointSelection(scores: number[]): number {
  if (scores.length === 0) return 0;
  return scores.reduce((a, b) => a + b, 0) / scores.length;
}
