import { NextResponse } from "next/server";
import {
  INTERNAL_API_BASE,
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
} from "@/lib/server-api";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const backendRes = await fetch(`${INTERNAL_API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const data = await backendRes.json().catch(() => ({}));
    if (!backendRes.ok) {
      return NextResponse.json(
        { detail: data?.detail || "Invalid email or password" },
        { status: backendRes.status }
      );
    }

    const { access_token, user } = data;
    if (!access_token || !user) {
      return NextResponse.json(
        { detail: "Unexpected authentication response from server" },
        { status: 502 }
      );
    }

    const response = NextResponse.json({ user });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      access_token,
      getSessionCookieOptions()
    );
    return response;
  } catch {
    return NextResponse.json(
      { detail: "Unable to reach authentication service" },
      { status: 502 }
    );
  }
}
