// @TASK P2-INTAKE - Swagger spec parser (OpenAPI 3.1 only)
// @SPEC docs/planning/05-features.md#2-f1-spec-intake
// @TEST __tests__/lib/parseSwagger.test.ts

import { dereference } from "@scalar/openapi-parser";
import type {
  EndpointDescriptor,
  ParameterDescriptor,
  SwaggerSpec,
  XQuestionSet,
} from "@/types";

export type ParseSwaggerResult =
  | { ok: true; spec: SwaggerSpec; xq: XQuestionSet }
  | { ok: false; error: string };

const HTTP_METHODS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
] as const;
type HttpMethod = (typeof HTTP_METHODS)[number];

function detectFormat(rawText: string): "yaml" | "json" {
  const trimmed = rawText.trimStart();
  return trimmed.startsWith("{") || trimmed.startsWith("[") ? "json" : "yaml";
}

interface AnyParam {
  name?: unknown;
  in?: unknown;
  required?: unknown;
  description?: unknown;
  example?: unknown;
  schema?: {
    type?: unknown;
    format?: unknown;
    enum?: unknown;
    pattern?: unknown;
    example?: unknown;
    $ref?: unknown;
  };
  $ref?: unknown;
}

function toParameter(raw: AnyParam): ParameterDescriptor {
  const schema = (raw.schema ?? {}) as NonNullable<AnyParam["schema"]>;
  const inField = typeof raw.in === "string" ? raw.in : "query";
  const allowedIn = ["query", "path", "header", "cookie", "body"] as const;
  const inValue = (allowedIn as readonly string[]).includes(inField)
    ? (inField as ParameterDescriptor["in"])
    : "query";
  return {
    name: typeof raw.name === "string" ? raw.name : "",
    in: inValue,
    required: raw.required === true,
    type: typeof schema.type === "string" ? schema.type : null,
    format: typeof schema.format === "string" ? schema.format : null,
    enum: Array.isArray(schema.enum) ? (schema.enum as unknown[]) : null,
    pattern: typeof schema.pattern === "string" ? schema.pattern : null,
    example:
      raw.example !== undefined
        ? (raw.example as unknown)
        : schema.example !== undefined
          ? (schema.example as unknown)
          : null,
    description: typeof raw.description === "string" ? raw.description : null,
    schemaRef:
      typeof schema.$ref === "string"
        ? schema.$ref
        : typeof raw.$ref === "string"
          ? raw.$ref
          : null,
  };
}

interface AnyOperation {
  operationId?: unknown;
  summary?: unknown;
  description?: unknown;
  tags?: unknown;
  parameters?: unknown;
  requestBody?: { content?: Record<string, { schema?: unknown }> };
  responses?: Record<string, { content?: Record<string, { schema?: unknown }> }>;
  "x-question"?: unknown;
}

function toEndpoint(
  method: HttpMethod,
  path: string,
  op: AnyOperation
): EndpointDescriptor {
  const params = Array.isArray(op.parameters) ? (op.parameters as AnyParam[]) : [];
  const responseSchemas: Record<string, unknown> = {};
  if (op.responses && typeof op.responses === "object") {
    for (const [status, body] of Object.entries(op.responses)) {
      const schema = body?.content?.["application/json"]?.schema;
      if (schema !== undefined) responseSchemas[status] = schema;
    }
  }
  const requestBodySchema =
    op.requestBody?.content?.["application/json"]?.schema ?? null;

  return {
    id: `${method} ${path}`,
    path,
    method,
    operationId: typeof op.operationId === "string" ? op.operationId : null,
    summary: typeof op.summary === "string" ? op.summary : null,
    description: typeof op.description === "string" ? op.description : null,
    tags: Array.isArray(op.tags) ? op.tags.filter((t): t is string => typeof t === "string") : [],
    parameters: params.map(toParameter),
    requestBodySchema: requestBodySchema as unknown,
    responseSchemas,
    xQuestion: typeof op["x-question"] === "string" ? (op["x-question"] as string) : null,
    xQuestionSource: "generator",
  };
}

function buildXQuestionSet(endpoints: EndpointDescriptor[]): XQuestionSet {
  const total = endpoints.length;
  const filledList = endpoints.filter((e) => typeof e.xQuestion === "string" && e.xQuestion.length > 0);
  const missingList = endpoints.filter((e) => !(typeof e.xQuestion === "string" && e.xQuestion.length > 0));
  const filled = filledList.length;
  const missing = missingList.length;
  const coveragePercent = total === 0 ? 0 : (filled / total) * 100;
  return {
    total,
    filled,
    missing,
    coveragePercent,
    missingEndpoints: missingList.map((e) => e.id),
    autofillCandidates: [],
    approvalState: "idle",
  };
}

export async function parseSwagger(rawText: string): Promise<ParseSwaggerResult> {
  if (typeof rawText !== "string" || rawText.trim().length === 0) {
    return { ok: false, error: "Empty input" };
  }

  const format = detectFormat(rawText);

  let derefResult: Awaited<ReturnType<typeof dereference>>;
  try {
    derefResult = await dereference(rawText);
  } catch (err) {
    return {
      ok: false,
      error: `Failed to parse spec: ${(err as Error).message}`,
    };
  }

  const spec = derefResult.specification as
    | { openapi?: string; swagger?: string; info?: { title?: string; version?: string }; paths?: Record<string, Record<string, AnyOperation>> }
    | undefined;

  if (!spec || typeof spec !== "object") {
    return { ok: false, error: "Invalid spec: not an object" };
  }

  const openapiVersion =
    typeof spec.openapi === "string"
      ? spec.openapi
      : typeof spec.swagger === "string"
        ? spec.swagger
        : "";

  if (!openapiVersion) {
    return { ok: false, error: "Missing openapi/swagger version field" };
  }

  if (!openapiVersion.startsWith("3.1")) {
    return {
      ok: false,
      error: `OpenAPI 3.1 only — detected ${openapiVersion}`,
    };
  }

  if (derefResult.errors && derefResult.errors.length > 0) {
    const fatal = derefResult.errors.find((e) => /openapi|version/i.test(e.message));
    if (fatal) {
      return { ok: false, error: fatal.message };
    }
  }

  const endpoints: EndpointDescriptor[] = [];
  const paths = spec.paths ?? {};
  for (const [path, pathItem] of Object.entries(paths)) {
    if (!pathItem || typeof pathItem !== "object") continue;
    for (const method of HTTP_METHODS) {
      const lowered = method.toLowerCase();
      const op = (pathItem as Record<string, unknown>)[lowered] as
        | AnyOperation
        | undefined;
      if (!op || typeof op !== "object") continue;
      endpoints.push(toEndpoint(method, path, op));
    }
  }

  const parameterCount = endpoints.reduce((acc, e) => acc + e.parameters.length, 0);

  const swaggerSpec: SwaggerSpec = {
    rawText,
    format,
    parsed: spec,
    title: spec.info?.title ?? "(untitled)",
    version: spec.info?.version ?? "0.0.0",
    openapiVersion,
    endpointCount: endpoints.length,
    parameterCount,
    endpoints,
    parsedAt: Date.now(),
    validationError: null,
  };

  const xq = buildXQuestionSet(endpoints);

  return { ok: true, spec: swaggerSpec, xq };
}
