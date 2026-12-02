import { NextRequest, NextResponse } from "next/server";

const LIVE_BACKEND_FALLBACK = "https://api.campuspulse360.com";

function getBackendOrigin(req: NextRequest): string {
  const reqHost = (req.headers.get("host") || req.nextUrl.hostname || "").split(":")[0].toLowerCase();
  const isLocalReq = reqHost === "localhost" || reqHost === "127.0.0.1";

  const serverCandidates = [process.env.BACKEND_URL, process.env.API_URL];
  for (const c of serverCandidates) {
    const trimmed = (c || "").trim().replace(/\/+$/, "");
    if (!trimmed || trimmed.startsWith("/")) continue;
    // Avoid Node.js IPv6 ::1 resolution issues on Windows/Linux when backend binds 127.0.0.1
    return trimmed.replace(/^http:\/\/localhost(?=[:/]|$)/i, "http://127.0.0.1");
  }

  const publicApi = (process.env.NEXT_PUBLIC_API_URL || "").trim().replace(/\/+$/, "");
  if (publicApi && !publicApi.startsWith("/")) {
    const isLocalCandidate = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(publicApi);
    if (isLocalReq || !isLocalCandidate) {
      return publicApi.replace(/^http:\/\/localhost(?=[:/]|$)/i, "http://127.0.0.1");
    }
  }
  return isLocalReq ? "http://127.0.0.1:8000" : LIVE_BACKEND_FALLBACK;
}

async function proxyRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path } = await context.params;
  const targetUrl = `${getBackendOrigin(req)}/${path.join("/")}${req.nextUrl.search}`;

  const forwardHeaders = new Headers();
  for (const key of ["accept", "authorization", "content-type", "cookie"]) {
    const val = req.headers.get(key);
    if (val) forwardHeaders.set(key, val);
  }

  const hasBody = !["GET", "HEAD"].includes(req.method.toUpperCase());
  const body = hasBody ? await req.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body,
      redirect: "manual",
    });

    const respHeaders = new Headers();
    const contentType = upstream.headers.get("content-type");
    if (contentType) respHeaders.set("content-type", contentType);
    const contentDisposition = upstream.headers.get("content-disposition");
    if (contentDisposition) respHeaders.set("content-disposition", contentDisposition);

    const setCookies =
      typeof upstream.headers.getSetCookie === "function"
        ? upstream.headers.getSetCookie()
        : upstream.headers.get("set-cookie")
          ? [upstream.headers.get("set-cookie") as string]
          : [];

    const isHttps = req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
    for (const rawCookie of setCookies) {
      let adjusted = rawCookie.replace(/;\s*Domain=[^;]+/gi, "");
      if (!isHttps) {
        adjusted = adjusted.replace(/;\s*Secure/gi, "").replace(/;\s*SameSite=None/gi, "; SameSite=Lax");
      }
      respHeaders.append("set-cookie", adjusted);
    }

    const respBody = upstream.status === 204 ? null : await upstream.arrayBuffer();
    return new NextResponse(respBody, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch (err) {
    return NextResponse.json(
      { detail: `Backend API unreachable (${err instanceof Error ? err.message : "connection error"})` },
      { status: 502 }
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
export const OPTIONS = proxyRequest;
