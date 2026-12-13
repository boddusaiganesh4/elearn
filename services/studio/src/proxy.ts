import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/cookie";

/**
 * "/" is the classes page for someone who is signed in, and the public home page for everyone else. This only picks
 * the page: who may read what is still decided by the API.
 */
export function proxy(req: NextRequest) {
  if (req.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL("/welcome", req.url));
}

export const config = { matcher: "/" };
