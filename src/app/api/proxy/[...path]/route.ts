import { NextRequest, NextResponse } from "next/server";
import {
  INTERNAL_API_BASE,
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
  getSessionToken,
} from "@/lib/server-api";

async function handleProxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> | { path: string[] } }
) {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ detail: "Not authenticated" }, { status: 401 });
  }

  const resolvedParams = await context.params;
  const pathSegments = resolvedParams.path || [];
  const targetUrl = new URL(`${INTERNAL_API_BASE}/${pathSegments.join("/")}`);
  targetUrl.search = request.nextUrl.search;

  const headers = new Headers();
  headers.set("Authorization", `Bearer ${token}`);
  const contentType = request.headers.get("content-type");
  if (contentType) {
    headers.set("Content-Type", contentType);
  }

  const hasBody = !["GET", "HEAD"].includes(request.method.toUpperCase());
  const bodyBuffer = hasBody ? await request.arrayBuffer() : undefined;

  try {
    const backendRes = await fetch(targetUrl.toString(), {
      method: request.method,
      headers,
      body: bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
      cache: "no-store",
    });

    const responseHeaders = new Headers();
    const resContentType = backendRes.headers.get("content-type");
    if (resContentType) responseHeaders.set("Content-Type", resContentType);
    const disposition = backendRes.headers.get("content-disposition");
    if (disposition) responseHeaders.set("Content-Disposition", disposition);

    const payload = await backendRes.arrayBuffer();
    const response = new NextResponse(payload, {
      status: backendRes.status,
      headers: responseHeaders,
    });

    if (backendRes.status === 401) {
      response.cookies.set(SESSION_COOKIE_NAME, "", getSessionCookieOptions(0));
    }

    return response;
  } catch {
    return NextResponse.json(
      { detail: "Backend API is unreachable" },
      { status: 502 }
    );
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> | { path: string[] } }
) {
  return handleProxy(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> | { path: string[] } }
) {
  return handleProxy(request, context);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> | { path: string[] } }
) {
  return handleProxy(request, context);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> | { path: string[] } }
) {
  return handleProxy(request, context);
}
