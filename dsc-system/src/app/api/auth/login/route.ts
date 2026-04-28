import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { connectToMongo } from "@/lib/mongodb";
import { UserModel } from "@/models/User";
import { signSession } from "@/lib/auth";

export const runtime = "nodejs";

const bodySchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  const AUTH_SECRET = process.env.AUTH_SECRET ?? "";
  const BOOTSTRAP_USER = process.env.AUTH_USERNAME ?? "";
  const BOOTSTRAP_PASS = process.env.AUTH_PASSWORD ?? "";
  if (!AUTH_SECRET) {
    return NextResponse.json({ error: "Missing AUTH_SECRET in environment." }, { status: 500 });
  }

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  await connectToMongo();
  const username = String(parsed.data.username).trim();
  const password = String(parsed.data.password);

  // Bootstrap: if no users exist yet, allow env credentials to create the first admin.
  const count = await UserModel.countDocuments({});
  if (count === 0) {
    if (!BOOTSTRAP_USER || !BOOTSTRAP_PASS) {
      return NextResponse.json(
        { error: "No users exist. Set AUTH_USERNAME and AUTH_PASSWORD to bootstrap the first admin." },
        { status: 500 }
      );
    }
    if (username !== BOOTSTRAP_USER || password !== BOOTSTRAP_PASS) {
      return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    await UserModel.create({ username, passwordHash, role: "admin", active: true });
  }

  const user = await UserModel.findOne({ username, active: true }).lean();
  if (!user) return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
  const ok = await bcrypt.compare(password, String((user as { passwordHash?: unknown }).passwordHash ?? ""));
  if (!ok) return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });

  const token = await signSession(
    { u: username, r: (user as { role?: "admin" | "user" }).role === "admin" ? "admin" : "user", exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12 },
    AUTH_SECRET
  );

  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    name: "dsc_auth",
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12, // 12 hours
  });
  return res;
}

