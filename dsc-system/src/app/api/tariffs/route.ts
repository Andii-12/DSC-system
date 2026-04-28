import { NextResponse } from "next/server";
import { z } from "zod";
import { connectToMongo } from "@/lib/mongodb";
import { TariffModel } from "@/models/Tariff";

export const runtime = "nodejs";

const DEFAULTS = [
  { code: "CN", label: "Бээжин (China)", perKgMnt: 5000, active: true },
  { code: "KR", label: "Сөүл / Инчеон (Korea)", perKgMnt: 8000, active: true },
  { code: "JP", label: "Токио (Japan)", perKgMnt: 10000, active: true },
  { code: "SG", label: "Сингапур (Singapore)", perKgMnt: 15600, active: true },
] as const;

const upsertSchema = z.object({
  tariffs: z
    .array(
      z.object({
        code: z.string().min(2).max(8),
        label: z.string().min(1).max(80),
        perKgMnt: z.number().min(0).max(1_000_000),
        active: z.boolean().optional(),
      })
    )
    .min(1)
    .max(50),
});

async function ensureDefaults() {
  const count = await TariffModel.countDocuments({});
  if (count > 0) return;
  await TariffModel.insertMany(DEFAULTS);
}

export async function GET() {
  await connectToMongo();
  await ensureDefaults();

  const rows = await TariffModel.find({})
    .sort({ code: 1 })
    .select({ code: 1, label: 1, perKgMnt: 1, active: 1 })
    .lean();

  return NextResponse.json({ tariffs: rows });
}

export async function PUT(req: Request) {
  await connectToMongo();
  const json = await req.json().catch(() => null);
  const parsed = upsertSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const seen = new Set<string>();
  for (const t of parsed.data.tariffs) {
    const code = t.code.toUpperCase().trim();
    if (seen.has(code)) {
      return NextResponse.json({ error: "Duplicate code." }, { status: 400 });
    }
    seen.add(code);
  }

  await Promise.all(
    parsed.data.tariffs.map((t) =>
      TariffModel.updateOne(
        { code: t.code.toUpperCase().trim() },
        {
          $set: {
            code: t.code.toUpperCase().trim(),
            label: t.label.trim(),
            perKgMnt: t.perKgMnt,
            active: t.active ?? true,
          },
        },
        { upsert: true }
      )
    )
  );

  const rows = await TariffModel.find({})
    .sort({ code: 1 })
    .select({ code: 1, label: 1, perKgMnt: 1, active: 1 })
    .lean();

  return NextResponse.json({ tariffs: rows });
}

