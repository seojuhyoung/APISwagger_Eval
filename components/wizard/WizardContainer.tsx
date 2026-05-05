"use client";

/**
 * 임시 placeholder. /auto-orchestrate가 wizard.yaml + sub-section YAML을
 * 기반으로 실제 구현을 채운다.
 */
export function WizardContainer() {
  return (
    <main className="container mx-auto py-8">
      <header className="mb-8 border-b pb-4">
        <h1 className="text-2xl font-semibold">
          Swagger LLM 친화성 평가 도구
        </h1>
        <p className="text-sm text-muted-foreground">
          OpenAPI 3.1 → 6축 다차원 평가 (정적 2 + 동적 4)
        </p>
      </header>
      <section className="text-muted-foreground">
        <p>스킬 셋업 직후의 placeholder입니다.</p>
        <p>
          docs/planning/06-tasks.md에 정의된 P0~P6 태스크를 /auto-orchestrate가
          순차 구현합니다.
        </p>
      </section>
    </main>
  );
}
