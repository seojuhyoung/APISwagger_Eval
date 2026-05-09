import type {
  EndpointDescriptor,
  ParameterDescriptor,
  ParsedFunctionCall,
  TypeViolation,
} from "@/types";

/**
 * A4 — Required Args Coverage 점수 산출 + 위반 목록.
 *
 * Deterministic. 같은 입력 → 같은 출력.
 *
 * 산식:
 *   - 필수 인자 누락 1개당 30점 차감 (최소 0)
 *   - type 위반 1개당 15점 차감
 *   - enum 위반 1개당 20점 차감
 *   - format/pattern 위반 1개당 10점 차감
 *   - 모두 0이면 100점
 */

export interface ValidationOutcome {
  score: number; // 0-100 (A4)
  missingRequired: string[];
  typeViolations: TypeViolation[];
}

export function validateFunctionCallArgs(
  endpoint: EndpointDescriptor,
  args: Record<string, unknown>
): ValidationOutcome {
  const requiredParams = collectRequiredParams(endpoint);
  const missingRequired = requiredParams
    .filter((p) => !(p.name in args) || args[p.name] === undefined || args[p.name] === null)
    .map((p) => p.name);

  const typeViolations: TypeViolation[] = [];
  for (const param of endpoint.parameters) {
    if (!(param.name in args)) continue;
    const v = args[param.name];
    if (v === null || v === undefined) continue;
    const violation = checkParam(param, v);
    if (violation) typeViolations.push(violation);
  }

  let score = 100;
  score -= missingRequired.length * 30;

  for (const tv of typeViolations) {
    if (tv.violationKind === "type_mismatch") score -= 15;
    else if (tv.violationKind === "enum_violation") score -= 20;
    else score -= 10;
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    missingRequired,
    typeViolations,
  };
}

function collectRequiredParams(endpoint: EndpointDescriptor): ParameterDescriptor[] {
  const out: ParameterDescriptor[] = endpoint.parameters.filter((p) => p.required);

  // requestBody.required도 검증 대상에 포함 (POST/PUT/PATCH)
  const rb = endpoint.requestBodySchema as
    | { properties?: Record<string, unknown>; required?: string[] }
    | null
    | undefined;
  if (rb && typeof rb === "object" && Array.isArray(rb.required)) {
    for (const name of rb.required) {
      // 이미 path/query에 같은 이름이 있으면 중복 추가 X
      if (out.some((p) => p.name === name)) continue;
      const propSchemaRaw = (rb.properties?.[name] ?? {}) as Record<string, unknown>;
      out.push({
        name,
        in: "body",
        required: true,
        type: typeof propSchemaRaw.type === "string" ? (propSchemaRaw.type as string) : null,
        format: typeof propSchemaRaw.format === "string" ? (propSchemaRaw.format as string) : null,
        enum: Array.isArray(propSchemaRaw.enum) ? (propSchemaRaw.enum as unknown[]) : null,
        pattern: typeof propSchemaRaw.pattern === "string" ? (propSchemaRaw.pattern as string) : null,
        example: undefined,
        description:
          typeof propSchemaRaw.description === "string"
            ? (propSchemaRaw.description as string)
            : null,
        schemaRef: null,
      });
    }
  }
  return out;
}

function checkParam(param: ParameterDescriptor, value: unknown): TypeViolation | null {
  const expected = param.type ?? "any";

  if (expected !== "any" && !typeMatches(expected, value)) {
    return {
      paramName: param.name,
      expectedType: expected,
      actualValue: value,
      violationKind: "type_mismatch",
    };
  }

  if (param.enum && Array.isArray(param.enum) && param.enum.length > 0) {
    if (!param.enum.some((e) => e === value)) {
      return {
        paramName: param.name,
        expectedType: `enum: ${JSON.stringify(param.enum)}`,
        actualValue: value,
        violationKind: "enum_violation",
      };
    }
  }

  if (param.pattern && typeof value === "string") {
    try {
      const re = new RegExp(param.pattern);
      if (!re.test(value)) {
        return {
          paramName: param.name,
          expectedType: `pattern: ${param.pattern}`,
          actualValue: value,
          violationKind: "pattern_violation",
        };
      }
    } catch {
      /* invalid regex in spec — skip */
    }
  }

  if (param.format && typeof value === "string") {
    if (!formatMatches(param.format, value)) {
      return {
        paramName: param.name,
        expectedType: `format: ${param.format}`,
        actualValue: value,
        violationKind: "format_violation",
      };
    }
  }

  return null;
}

function typeMatches(expected: string, value: unknown): boolean {
  switch (expected) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number";
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    case "array":
      return Array.isArray(value);
    case "object":
      return typeof value === "object" && value !== null && !Array.isArray(value);
    default:
      return true;
  }
}

const FORMAT_PATTERNS: Record<string, RegExp> = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  uuid: /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
  "date-time": /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  uri: /^https?:\/\//,
  url: /^https?:\/\//,
  ipv4: /^(\d{1,3}\.){3}\d{1,3}$/,
};

function formatMatches(format: string, value: string): boolean {
  const re = FORMAT_PATTERNS[format];
  if (!re) return true; // unknown format → 통과 (감점 없음)
  return re.test(value);
}

/**
 * Parsed Function Call에 검증 결과를 채워서 ParsedFunctionCall로 만든다.
 */
export function buildParsedFunctionCall(
  expectedEndpoint: EndpointDescriptor,
  chosenEndpointId: string | null,
  rawArgs: Record<string, unknown>
): ParsedFunctionCall & { a4Score: number } {
  const validation = validateFunctionCallArgs(expectedEndpoint, rawArgs);
  return {
    chosenEndpointId,
    arguments: rawArgs,
    missingRequired: validation.missingRequired,
    typeViolations: validation.typeViolations,
    matchedExpected: chosenEndpointId === expectedEndpoint.id,
    a4Score: validation.score,
  };
}
