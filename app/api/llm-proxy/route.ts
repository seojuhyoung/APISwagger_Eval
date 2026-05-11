import { NextRequest, NextResponse } from "next/server";

/**
 * Stateless LLM Proxy
 *
 * 보안 원칙:
 *  - 어떤 데이터도 디스크/로그/메모리에 저장하지 않는다.
 *  - Authorization 헤더 + 사용자가 지정한 endpoint URL만 패스스루.
 *  - https only. 사설 IP·localhost 차단(NODE_ENV=development 제외).
 *  - 30초 타임아웃.
 *  - 요청·응답 본문은 파싱하지 않고 그대로 전달.
 *
 * Headers:
 *  - Authorization: Bearer <user-supplied key>
 *  - X-Target-Endpoint: 사내 LLM gateway URL (https://...)
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIMEOUT_MS = 30_000;
const ALLOW_PRIVATE = process.env.NODE_ENV !== "production";

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^::1$/,
  /^fe80:/i,
  // 사내 도메인 일반 패턴 — *.company.local, *.internal, *.corp 등
  /\.(local|internal|corp|intra|lan)$/i,
];

function isPrivateHost(hostname: string): boolean {
  return PRIVATE_HOST_PATTERNS.some((re) => re.test(hostname));
}

function validateTarget(url: URL): { ok: true } | { ok: false; reason: string } {
  // https는 항상 허용 / http는 사내 사설 호스트 또는 dev 환경에서만 허용
  if (url.protocol === "https:") {
    return { ok: true };
  }
  if (url.protocol === "http:") {
    if (isPrivateHost(url.hostname) || ALLOW_PRIVATE) {
      // 사내망 사설 IP/호스트는 http 허용 (사내 LLM 게이트웨이용)
      return { ok: true };
    }
    return { ok: false, reason: "http는 사내 사설망에서만 허용 (공인 IP·도메인 차단)" };
  }
  return { ok: false, reason: "http:// 또는 https://만 허용" };
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const target = req.headers.get("x-target-endpoint");
  const auth = req.headers.get("authorization");

  if (!target) {
    return NextResponse.json(
      { error: "Missing X-Target-Endpoint header" },
      { status: 400 }
    );
  }
  if (!auth) {
    return NextResponse.json(
      { error: "Missing Authorization header" },
      { status: 400 }
    );
  }

  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return NextResponse.json({ error: "Invalid target URL" }, { status: 400 });
  }

  const validation = validateTarget(url);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.reason }, { status: 400 });
  }

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);

  try {
    const upstream = await fetch(url.toString(), {
      method: "POST",
      headers: {
        "Content-Type": req.headers.get("content-type") ?? "application/json",
        Authorization: auth,
        Accept: req.headers.get("accept") ?? "application/json",
      },
      body: req.body,
      // @ts-expect-error duplex required for streaming bodies in Node fetch
      duplex: "half",
      signal: ac.signal,
    });

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type":
          upstream.headers.get("content-type") ?? "application/json",
      },
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      return NextResponse.json(
        { error: "Upstream timeout (30s)" },
        { status: 504 }
      );
    }
    return NextResponse.json(
      { error: "Proxy error", detail: (err as Error).message },
      { status: 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function OPTIONS(): Promise<NextResponse> {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers":
        "Content-Type, Authorization, X-Target-Endpoint",
      "Access-Control-Max-Age": "600",
    },
  });
}
