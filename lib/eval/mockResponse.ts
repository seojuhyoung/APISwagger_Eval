import type { EndpointDescriptor } from "@/types";

/**
 * OpenAPI responses 정의에서 가짜 응답을 생성한다.
 * 실제 API 호출 없이도 multi-step 평가를 끊김 없이 진행하기 위함.
 */
export function generateMockResponse(endpoint: EndpointDescriptor): unknown {
  const ok =
    endpoint.responseSchemas?.["200"] ??
    endpoint.responseSchemas?.["201"] ??
    endpoint.responseSchemas?.["default"];
  if (!ok) {
    return { ok: true, mocked: true };
  }
  const m = materializeSchema(ok);
  return m === null || m === undefined ? { ok: true, mocked: true } : m;
}

function materializeSchema(node: unknown): unknown {
  if (!node || typeof node !== "object") return null;
  const schema = node as Record<string, unknown>;

  if ("example" in schema && schema.example !== undefined) {
    return schema.example;
  }

  const type = schema.type as string | undefined;
  switch (type) {
    case "string":
      if (schema.enum && Array.isArray(schema.enum) && schema.enum.length > 0) {
        return schema.enum[0];
      }
      if (schema.format === "date-time") return "2026-05-05T00:00:00Z";
      if (schema.format === "uuid") return "00000000-0000-0000-0000-000000000000";
      return "string";
    case "number":
    case "integer":
      return 0;
    case "boolean":
      return true;
    case "array": {
      const item = materializeSchema(schema.items) ?? null;
      return item === null ? [] : [item];
    }
    case "object": {
      const props = (schema.properties as Record<string, unknown>) ?? {};
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(props)) {
        out[k] = materializeSchema(v);
      }
      return out;
    }
    default:
      // 타입 없는 객체 — properties 기반 시도
      if (schema.properties) {
        const props = schema.properties as Record<string, unknown>;
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(props)) {
          out[k] = materializeSchema(v);
        }
        return out;
      }
      return null;
  }
}
