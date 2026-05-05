import { describe, it, expect } from "vitest";
import { parseSwagger } from "@/lib/parser/parseSwagger";

const VALID_OPENAPI_31_YAML = `
openapi: 3.1.0
info:
  title: Test API
  version: 1.0.0
paths:
  /users:
    get:
      summary: List users
      description: Returns a list of all users.
      x-question: 사용자 목록을 보여줘
      parameters:
        - name: limit
          in: query
          required: false
          schema:
            type: integer
            example: 10
      responses:
        "200":
          description: OK
    post:
      summary: Create user
      description: Create a new user.
      parameters:
        - name: name
          in: query
          required: true
          schema:
            type: string
      responses:
        "201":
          description: Created
  /users/{id}:
    get:
      summary: Get user by id
      x-question: id가 5인 사용자를 조회해줘
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: integer
      responses:
        "200":
          description: OK
`.trim();

const VALID_OPENAPI_31_JSON = JSON.stringify({
  openapi: "3.1.0",
  info: { title: "JSON API", version: "0.1.0" },
  paths: {
    "/ping": {
      get: {
        summary: "ping",
        "x-question": "ping",
        responses: { "200": { description: "OK" } },
      },
    },
  },
});

const OPENAPI_30_YAML = `
openapi: 3.0.3
info:
  title: Old API
  version: 1.0.0
paths:
  /foo:
    get:
      summary: foo
      responses:
        "200":
          description: OK
`.trim();

describe("parseSwagger", () => {
  it("parses a valid OpenAPI 3.1 YAML and extracts endpoints + x-question", async () => {
    const result = await parseSwagger(VALID_OPENAPI_31_YAML);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.spec.format).toBe("yaml");
    expect(result.spec.openapiVersion.startsWith("3.1")).toBe(true);
    expect(result.spec.title).toBe("Test API");
    expect(result.spec.endpointCount).toBe(3);

    const ids = result.spec.endpoints.map((e) => e.id).sort();
    expect(ids).toEqual([
      "GET /users",
      "GET /users/{id}",
      "POST /users",
    ]);

    const getUsers = result.spec.endpoints.find((e) => e.id === "GET /users");
    expect(getUsers?.xQuestion).toBe("사용자 목록을 보여줘");
    expect(getUsers?.parameters[0]?.name).toBe("limit");
    expect(getUsers?.parameters[0]?.type).toBe("integer");
    expect(getUsers?.parameters[0]?.example).toBe(10);

    const postUsers = result.spec.endpoints.find((e) => e.id === "POST /users");
    expect(postUsers?.xQuestion ?? null).toBeNull();

    expect(result.xq.total).toBe(3);
    expect(result.xq.filled).toBe(2);
    expect(result.xq.missing).toBe(1);
    expect(Math.round(result.xq.coveragePercent)).toBe(67);
    expect(result.xq.missingEndpoints).toEqual(["POST /users"]);
  });

  it("parses a valid OpenAPI 3.1 JSON (auto-detect)", async () => {
    const result = await parseSwagger(VALID_OPENAPI_31_JSON);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.spec.format).toBe("json");
    expect(result.spec.endpointCount).toBe(1);
  });

  it("rejects OpenAPI 3.0 with an explicit error", async () => {
    const result = await parseSwagger(OPENAPI_30_YAML);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.toLowerCase()).toContain("openapi 3.1");
  });

  it("returns parse error for malformed YAML", async () => {
    const broken = "::: not: valid:::\n  - x\nmore: : :";
    const result = await parseSwagger(broken);
    expect(result.ok).toBe(false);
  });
});
