import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { connectToMongo } from "@/lib/mongodb";
import { UserModel } from "@/models/User";
import { verifySession } from "@/lib/auth";

export const runtime = "nodejs";

async function requireAdmin(req: Request) {
  const AUTH_SECRET = process.env.AUTH_SECRET ?? "";
  const cookie = req.headers.get("cookie") ?? "";
  const m = cookie.match(/(?:^|;\s*)dsc_auth=([^;]+)/);
  const token = m ? decodeURIComponent(m[1]) : "";
  const session = AUTH_SECRET ? await verifySession(token, AUTH_SECRET) : null;
  return session?.r === "admin";
}

const createSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
  password: z.string().min(4).max(200),
  role: z.enum(["admin", "user"]).default("user"),
});

export async function GET(req: Request) {
  if (!(await requireAdmin(req))) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  await connectToMongo();
  const users = await UserModel.find({}).select({ username: 1, role: 1, active: 1, createdAt: 1 }).sort({ username: 1 }).lean();
  return NextResponse.json({ users });
}

export async function POST(req: Request) {
  if (!(await requireAdmin(req))) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  await connectToMongo();
  const json = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid payload." }, { status: 400 });

  const exists = await UserModel.findOne({ username: parsed.data.username }).select({ _id: 1 }).lean();
  if (exists) return NextResponse.json({ error: "Username already exists." }, { status: 409 });

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const created = await UserModel.create({
    username: parsed.data.username,
    passwordHash,
    role: parsed.data.role,
    active: true,
  });
  return NextResponse.json({ user: { _id: created._id, username: created.username, role: created.role, active: created.active } }, { status: 201 });
}

