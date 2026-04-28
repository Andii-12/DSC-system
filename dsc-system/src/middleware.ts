import { NextResponse, type NextRequest } from "next/server";
import { verifySession } from "@/lib/auth";

const COOKIE_NAME = "dsc_auth";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Allow public assets and auth endpoints.
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon.ico") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/api/auth")
  ) {
    return NextResponse.next();
  }

  const AUTH_SECRET = process.env.AUTH_SECRET ?? "";
  const token = req.cookies.get(COOKIE_NAME)?.value ?? "";
  const session = AUTH_SECRET ? await verifySession(token, AUTH_SECRET) : null;

  if (!session) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  const isAdminArea = pathname.startsWith("/admin") || pathname.startsWith("/api/admin");
  const isSeatLayoutsAdminUi = pathname.startsWith("/seat-layouts");
  const isAdminApiWrite =
    (pathname.startsWith("/api/seat-layouts") && req.method !== "GET") ||
    (pathname.startsWith("/api/flights/config") && req.method !== "GET") ||
    (pathname.startsWith("/api/tariffs") && req.method !== "GET") ||
    pathname.startsWith("/api/bookings/import") ||
    (pathname === "/api/bookings" && req.method === "DELETE");

  if ((isAdminArea || isSeatLayoutsAdminUi || isAdminApiWrite) && session.r !== "admin") {
    if (pathname.startsWith("/api")) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};

