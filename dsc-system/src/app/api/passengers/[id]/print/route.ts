import { NextResponse } from "next/server";
import { connectToMongo } from "@/lib/mongodb";
import { PassengerModel } from "@/models/Passenger";

export const runtime = "nodejs";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  await connectToMongo();
  const { id } = await params;

  const updated = await PassengerModel.findByIdAndUpdate(
    id,
    {
      printed: true,
    },
    { new: true }
  ).lean();

  if (!updated) {
    return NextResponse.json({ error: "Passenger not found." }, { status: 404 });
  }

  return NextResponse.json({ passenger: updated });
}

