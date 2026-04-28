import { NextResponse } from "next/server";
import { connectToMongo } from "@/lib/mongodb";
import { purgeBookingsBeforeToday } from "@/lib/purgeOldBookings";
import { PassengerModel } from "@/models/Passenger";

export const runtime = "nodejs";

function altDateFormats(yyyyMmDd: string) {
  const m = yyyyMmDd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return [yyyyMmDd];
  const mm = String(Number(m[2]));
  const dd = String(Number(m[3]));
  return [yyyyMmDd, `${mm}/${dd}/${m[1]}`, `${m[2]}/${m[3]}/${m[1]}`];
}

export async function GET(req: Request) {
  await connectToMongo();
  await purgeBookingsBeforeToday();
  const url = new URL(req.url);
  const date = url.searchParams.get("date");

  const match: Record<string, unknown> = {};
  if (date) match.date = { $in: altDateFormats(date) };

  const flights = await PassengerModel.aggregate([
    { $match: match },
    {
      $group: {
        _id: { flightNumber: "$flightNumber", airline: "$airline", destination: "$destination" },
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        flightNumber: "$_id.flightNumber",
        airline: "$_id.airline",
        destination: "$_id.destination",
        count: 1,
      },
    },
    { $sort: { flightNumber: 1 } },
  ]);

  const rows = flights.map((row) => ({
    flightNumber: String(row.flightNumber ?? "")
      .replace(/\s+/g, "")
      .toUpperCase(),
    airline: String(row.airline ?? ""),
    destination: String(row.destination ?? ""),
    count: row.count as number,
  })).filter((r) => r.flightNumber);

  // Stable order before merge (Mongo $group order for same flight can vary between requests).
  rows.sort((a, b) => {
    const fn = a.flightNumber.localeCompare(b.flightNumber);
    if (fn !== 0) return fn;
    const dest = a.destination.localeCompare(b.destination, "mn");
    if (dest !== 0) return dest;
    return a.airline.localeCompare(b.airline, "mn");
  });

  // Merge same flight number: sum passengers; show airline/destination of the largest segment (stable tie-break).
  const merged = new Map<
    string,
    {
      flightNumber: string;
      airline: string;
      destination: string;
      total: number;
      best: { airline: string; destination: string; count: number };
    }
  >();

  for (const row of rows) {
    const cur = merged.get(row.flightNumber);
    if (!cur) {
      merged.set(row.flightNumber, {
        flightNumber: row.flightNumber,
        airline: row.airline,
        destination: row.destination,
        total: row.count,
        best: { airline: row.airline, destination: row.destination, count: row.count },
      });
      continue;
    }
    cur.total += row.count;
    if (row.count > cur.best.count) {
      cur.best = { airline: row.airline, destination: row.destination, count: row.count };
    } else if (row.count === cur.best.count) {
      const cmp = row.destination.localeCompare(cur.best.destination, "mn");
      if (cmp < 0 || (cmp === 0 && row.airline.localeCompare(cur.best.airline, "mn") < 0)) {
        cur.best = { airline: row.airline, destination: row.destination, count: row.count };
      }
    }
  }

  const deduped = Array.from(merged.values())
    .map((v) => ({
      flightNumber: v.flightNumber,
      airline: v.best.airline,
      destination: v.best.destination,
      count: v.total,
    }))
    .sort((a, b) => a.flightNumber.localeCompare(b.flightNumber));

  return NextResponse.json({ flights: deduped });
}

