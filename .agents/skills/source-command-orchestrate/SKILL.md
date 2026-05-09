---
name: "source-command-orchestrate"
description: "docs/planning/06-tasks.md의 태스크들을 의존성 순서로 자동 실행하는 오케스트레이터"
---

# source-command-orchestrate

Use this skill when the user asks to run the migrated source command `orchestrate`.

## Command Template

# /orchestrate 커맨드

`docs/planning/06-tasks.md`를 파싱하여 R → S → V 순서로 태스크를 실행한다.

## 흐름

1. 06-tasks.md를 읽고 모든 태스크 추출 (id, dependencies, parallel_group, files)
2. P0 → P6 Phase 순회
3. 각 Phase 내에서:
   - parallel_group이 같은 R 태스크들은 동시 실행 가능
   - S 태스크는 의존하는 R 태스크 완료 후
   - V 태스크는 같은 Phase의 모든 R+S 완료 후
4. 각 태스크는 `acceptance` bullet 100% 통과해야 완료
5. 실패 시 해당 태스크 재시도 (최대 2회), 그 후 사용자에게 보고

## 에이전트 위임 규칙

| 태스크 유형 | 위임 대상 |
|------------|----------|
| P0-T0.x (Setup) | backend-specialist (lib 구조), frontend-specialist (UI shell) |
| Px-Rx (Resource — lib/) | backend-specialist (도메인 로직), test-specialist (RED 단계) |
| Px-Rx (LLM Proxy) | backend-specialist + security-specialist 리뷰 |
| Px-Sx (Screen) | frontend-specialist + test-specialist (RED 단계) |
| Px-V (Verification) | test-specialist |
| P6-T5 (Security) | security-specialist |
| P6-T1, T2 (a11y/responsive) | frontend-specialist |

## 강제 규칙

- TDD: 항상 RED → GREEN → REFACTOR
- 의존성 미달 시 태스크 시작 금지
- 모든 acceptance bullet 통과 후에만 완료
- 점수 산출 코드는 결정성 검증 필수
