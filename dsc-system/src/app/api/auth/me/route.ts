import { NextResponse } from "next/server";
import { verifySession } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const AUTH_SECRET = process.env.AUTH_SECRET ?? "";
  if (!AUTH_SECRET) {
    return NextResponse.json({ error: "Missing AUTH_SECRET in environment." }, { status: 500 });
  }

  const cookie = req.headers.get("cookie") ?? "";
  const m = cookie.match(/(?:^|;\s*)dsc_auth=([^;]+)/);
  const token = m ? decodeURIComponent(m[1]) : "";
  const session = await verifySession(token, AUTH_SECRET);
  if (!session) return NextResponse.json({ user: null }, { status: 200 });

  return NextResponse.json({ user: { username: session.u, role: session.r } });
}

