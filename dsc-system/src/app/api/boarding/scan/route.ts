import { NextResponse } from "next/server";
import { z } from "zod";
import { connectToMongo } from "@/lib/mongodb";
import { PassengerModel } from "@/models/Passenger";

export const runtime = "nodejs";

const bodySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  flightNumber: z.string().min(1),
  code: z.string().regex(/^\d{6}$/),
});

export async function POST(req: Request) {
  await connectToMongo();
  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const { date, flightNumber, code } = parsed.data;

  const updated = await PassengerModel.findOneAndUpdate(
    {
      date,
      flightNumber,
      uniqueCode: code,
      printed: true,
      boarded: false,
    },
    { boarded: true },
    { new: true }
  ).lean();

  if (!updated) {
    const exists = await PassengerModel.findOne({
      date,
      flightNumber,
      uniqueCode: code,
    })
      .select({ boarded: 1, printed: 1, checkedIn: 1 })
      .lean();

    return NextResponse.json(
      {
        error:
          !exists
            ? "АЛДАА – ЗОРЧИГЧ ОЛДСОНГҮЙ ЭСВЭЛ УЖЕ СУУСАН"
            : exists.boarded
              ? "АЛДАА – ЗОРЧИГЧ ОЛДСОНГҮЙ ЭСВЭЛ УЖЕ СУУСАН"
              : !exists.printed
                ? "АЛДАА – ХЭВЛЭГДЭЭГҮЙ ЗОРЧИГЧ"
                : !exists.checkedIn
                  ? "АЛДАА – CHECK-IN ХИЙГДЭЭГҮЙ"
                  : "АЛДАА – ЗОРЧИГЧ ОЛДСОНГҮЙ ЭСВЭЛ УЖЕ СУУСАН",
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ passenger: updated });
}

