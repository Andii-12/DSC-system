import { NextResponse } from "next/server";
import { z } from "zod";
import { connectToMongo } from "@/lib/mongodb";
import { FlightSeatConfigModel } from "@/models/FlightSeatConfig";

export const runtime = "nodejs";

const querySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  flightNumber: z.string().min(1),
});

const bodySchema = querySchema.extend({
  seatLayoutId: z.string().min(1),
});

export async function GET(req: Request) {
  await connectToMongo();
  const url = new URL(req.url);
  const q = querySchema.safeParse({
    date: url.searchParams.get("date") ?? "",
    flightNumber: url.searchParams.get("flightNumber") ?? "",
  });
  if (!q.success) {
    return NextResponse.json({ error: "Invalid query." }, { status: 400 });
  }

  const cfg = await FlightSeatConfigModel.findOne({
    date: q.data.date,
    flightNumber: q.data.flightNumber,
  })
    .select({ seatLayoutId: 1 })
    .lean();

  return NextResponse.json({ seatLayoutId: cfg?.seatLayoutId ?? null });
}

export async function PUT(req: Request) {
  await connectToMongo();
  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const { date, flightNumber, seatLayoutId } = parsed.data;
  await FlightSeatConfigModel.updateOne(
    { date, flightNumber },
    { $set: { seatLayoutId } },
    { upsert: true }
  );

  return NextResponse.json({ ok: true });
}

