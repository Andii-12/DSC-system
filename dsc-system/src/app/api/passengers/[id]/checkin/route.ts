import { NextResponse } from "next/server";
import { z } from "zod";
import { connectToMongo } from "@/lib/mongodb";
import { PassengerModel } from "@/models/Passenger";
import { AppSettingModel } from "@/models/AppSetting";

export const runtime = "nodejs";

const bodySchema = z.object({
  luggageKg: z.array(z.number().min(0).max(200)).max(20).optional(),
  luggage1Kg: z.number().min(0).max(200).nullable().optional(),
  luggage2Kg: z.number().min(0).max(200).nullable().optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  await connectToMongo();
  const settings = await AppSettingModel.findOneAndUpdate(
    { key: "global" },
    { $setOnInsert: { key: "global", checkinOpen: true } },
    { upsert: true, new: true }
  ).lean();
  if (settings && (settings as { checkinOpen?: unknown }).checkinOpen === false) {
    return NextResponse.json({ error: "Check-in is currently closed." }, { status: 403 });
  }
  const { id } = await params;
  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const updated = await PassengerModel.findByIdAndUpdate(
    id,
    {
      ...parsed.data,
      ...(parsed.data.luggageKg
        ? {
            luggageKg: parsed.data.luggageKg,
            // keep legacy fields in sync (first two items)
            luggage1Kg: parsed.data.luggageKg[0] ?? null,
            luggage2Kg: parsed.data.luggageKg[1] ?? null,
          }
        : {}),
      checkedIn: true,
    },
    { new: true }
  ).lean();

  if (!updated) {
    return NextResponse.json({ error: "Passenger not found." }, { status: 404 });
  }

  return NextResponse.json({ passenger: updated });
}

