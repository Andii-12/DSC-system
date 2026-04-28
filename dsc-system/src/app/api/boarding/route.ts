import { NextResponse } from "next/server";
import { z } from "zod";
import { connectToMongo } from "@/lib/mongodb";
import { PassengerModel } from "@/models/Passenger";

export const runtime = "nodejs";

const querySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  flightNumber: z.string().min(1),
});

export async function GET(req: Request) {
  await connectToMongo();

  const url = new URL(req.url);
  const parsed = querySchema.safeParse({
    date: url.searchParams.get("date") ?? "",
    flightNumber: url.searchParams.get("flightNumber") ?? "",
  });

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid date/flightNumber." }, { status: 400 });
  }

  const { date, flightNumber } = parsed.data;

  const total = await PassengerModel.countDocuments({ date, flightNumber });

  const notBoardedQuery = {
    date,
    flightNumber,
    checkedIn: true,
    printed: true,
    boarded: false,
  } as const;

  const boardedQuery = {
    date,
    flightNumber,
    checkedIn: true,
    printed: true,
    boarded: true,
  } as const;

  const [notBoardedCount, boardedCount, notBoarded, boarded] = await Promise.all([
    PassengerModel.countDocuments(notBoardedQuery),
    PassengerModel.countDocuments(boardedQuery),
    PassengerModel.find(notBoardedQuery)
      .sort({ lastName: 1, firstName: 1, time: 1 })
      .select({ firstName: 1, lastName: 1, uniqueCode: 1, time: 1, airline: 1, destination: 1 })
      .lean(),
    PassengerModel.find(boardedQuery)
      .sort({ updatedAt: -1 })
      .select({ firstName: 1, lastName: 1, uniqueCode: 1, time: 1, airline: 1, destination: 1 })
      .lean(),
  ]);

  return NextResponse.json({
    date,
    flightNumber,
    total,
    counts: { notBoarded: notBoardedCount, boarded: boardedCount },
    lists: { notBoarded, boarded },
  });
}

