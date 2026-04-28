import { NextResponse } from "next/server";
import { z } from "zod";
import { connectToMongo } from "@/lib/mongodb";
import { AppSettingModel } from "@/models/AppSetting";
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

const bodySchema = z.object({
  checkinOpen: z.boolean(),
});

export async function GET(req: Request) {
  if (!(await requireAdmin(req))) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  await connectToMongo();
  const settings = await AppSettingModel.findOneAndUpdate(
    { key: "global" },
    { $setOnInsert: { key: "global", checkinOpen: true } },
    { upsert: true, new: true }
  ).lean();
  return NextResponse.json({ settings: { checkinOpen: !!(settings as { checkinOpen?: unknown })?.checkinOpen } });
}

export async function PUT(req: Request) {
  if (!(await requireAdmin(req))) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  await connectToMongo();
  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  const updated = await AppSettingModel.findOneAndUpdate(
    { key: "global" },
    { $set: { checkinOpen: parsed.data.checkinOpen }, $setOnInsert: { key: "global" } },
    { upsert: true, new: true }
  ).lean();
  return NextResponse.json({ settings: { checkinOpen: !!(updated as { checkinOpen?: unknown })?.checkinOpen } });
}

