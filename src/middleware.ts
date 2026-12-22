// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import { auth } from "@/auth";
import { NextResponse, type NextRequest } from "next/server";
import { isLocalMode } from "@/lib/storage/mode";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// Local mode: no sign-in, but only answer requests addressed to this machine.
// The Host check stops a web page from reaching the vault via DNS rebinding.
function localMiddleware(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
  if (!LOCAL_HOSTS.has(host)) {
    return new NextResponse("Cavafy local mode only accepts requests to localhost.", { status: 403 });
  }
  const { pathname } = req.nextUrl;
  if (pathname === "/" || pathname === "/login" || pathname === "/drive-open") {
    return NextResponse.redirect(new URL("/projects", req.url));
  }
  return NextResponse.next();
}

const hostedMiddleware = auth((req) => {
  const isLoggedIn = !!req.auth;
  const hasRefreshError = (req.auth as { error?: string } | null)?.error === "RefreshTokenError";
  const { pathname } = req.nextUrl;

  const publicPaths = ["/", "/login", "/privacy", "/terms", "/drive-open", "/api/auth"];
  const isPublic = publicPaths.some((p) => pathname === p || pathname.startsWith(p + "/"));

  // Expired token: force re-login even if technically "authenticated"
  if (hasRefreshError && !isPublic) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("error", "session_expired");
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (!isLoggedIn && !isPublic) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isLoggedIn && !hasRefreshError && pathname === "/login") {
    return NextResponse.redirect(new URL("/projects", req.url));
  }

  return NextResponse.next();
});

export default function middleware(req: NextRequest, ctx: { params: Promise<Record<string, string>> }) {
  if (isLocalMode()) return localMiddleware(req);
  return hostedMiddleware(req, ctx);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest\\.json|.*\\.png$|.*\\.svg$).*)"],
};
