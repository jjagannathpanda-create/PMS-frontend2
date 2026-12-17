import { cookies } from "next/headers";
import type { User } from "@/lib/types";

export const INTERNAL_API_BASE = (
  process.env.INTERNAL_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "http://localhost:8000/api"
).replace(/\/+$/, "");

export const SESSION_COOKIE_NAME =
  process.env.SESSION_COOKIE_NAME || "pharmacy_session";

export function getSessionCookieOptions(maxAgeSeconds = 60 * 60 * 8) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export async function getSessionToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
}

/**
 * Fetch the authenticated user on the server using the httpOnly session cookie.
 */
export async function getServerUser(): Promise<User | null> {
  const token = await getSessionToken();
  if (!token) return null;

  try {
    const res = await fetch(`${INTERNAL_API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as User;
  } catch {
    return null;
  }
}
