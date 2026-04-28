import { NextResponse } from "next/server";
import { z } from "zod";
import { connectToMongo } from "@/lib/mongodb";
import { PassengerModel } from "@/models/Passenger";

export const runtime = "nodejs";

const paramsSchema = z.object({ id: z.string().min(1) });
const bodySchema = z.object({
  seat: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^\d{1,3}[A-Z]$/, "Seat must look like 12A")
    .nullable(),
});

function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connectToMongo();
  const params = await ctx.params;
  const p = paramsSchema.safeParse(params);
  if (!p.success) return NextResponse.json({ error: "Invalid id." }, { status: 400 });

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid payload." }, { status: 400 });

  const seat = parsed.data.seat;

  try {
    const updated = await PassengerModel.findByIdAndUpdate(
      p.data.id,
      { $set: { seat } },
      { new: true }
    ).lean();
    if (!updated) return NextResponse.json({ error: "Passenger not found." }, { status: 404 });
    return NextResponse.json({ passenger: updated });
  } catch (e: unknown) {
    const msg = errorMessage(e);
    if (msg.includes("E11000") || msg.includes("duplicate key")) {
      return NextResponse.json({ error: "Seat already taken for this flight." }, { status: 409 });
    }
    return NextResponse.json({ error: "Failed to update seat." }, { status: 500 });
  }
}

