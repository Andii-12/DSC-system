import { NextResponse } from "next/server";
import { z } from "zod";
import { connectToMongo } from "@/lib/mongodb";
import { PassengerModel } from "@/models/Passenger";

export const runtime = "nodejs";

const querySchema = z.object({
  code: z.string().regex(/^\d{6}$/),
});

export async function GET(req: Request) {
  await connectToMongo();
  const url = new URL(req.url);
  const q = querySchema.safeParse({ code: url.searchParams.get("code") ?? "" });
  if (!q.success) {
    return NextResponse.json({ error: "Invalid code (must be 6 digits)." }, { status: 400 });
  }

  const passenger = await PassengerModel.findOne({ uniqueCode: q.data.code }).lean();
  if (!passenger) {
    return NextResponse.json({ error: "Passenger not found." }, { status: 404 });
  }

  // Back-compat: if older records only have luggage1Kg/2Kg, expose luggageKg as well.
  const legacy1 = (passenger as unknown as { luggage1Kg?: unknown }).luggage1Kg;
  const legacy2 = (passenger as unknown as { luggage2Kg?: unknown }).luggage2Kg;
  const legacy = [
    typeof legacy1 === "number" ? legacy1 : null,
    typeof legacy2 === "number" ? legacy2 : null,
  ].filter((v) => typeof v === "number");
  const list = (passenger as unknown as { luggageKg?: unknown }).luggageKg;
  const luggageKg =
    Array.isArray(list) && list.length > 0
      ? list
      : legacy;

  return NextResponse.json({ passenger: { ...passenger, luggageKg } });
}

