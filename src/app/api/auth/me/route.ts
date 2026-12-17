import { NextResponse } from "next/server";
import {
  INTERNAL_API_BASE,
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
  getSessionToken,
} from "@/lib/server-api";

export async function GET() {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ detail: "Not authenticated" }, { status: 401 });
  }

  try {
    const backendRes = await fetch(`${INTERNAL_API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const data = await backendRes.json().catch(() => ({}));

    if (!backendRes.ok) {
      const res = NextResponse.json(
        { detail: data?.detail || "Session expired" },
        { status: backendRes.status }
      );
      if (backendRes.status === 401 || backendRes.status === 403) {
        res.cookies.set(SESSION_COOKIE_NAME, "", getSessionCookieOptions(0));
      }
      return res;
    }

    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { detail: "Unable to verify session" },
      { status: 502 }
    );
  }
}
