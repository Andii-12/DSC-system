import { NextResponse } from "next/server";
import { z } from "zod";
import { connectToMongo } from "@/lib/mongodb";
import { PassengerModel } from "@/models/Passenger";

export const runtime = "nodejs";

function altDateFormats(yyyyMmDd: string) {
  const m = yyyyMmDd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return [yyyyMmDd];
  const mm = String(Number(m[2]));
  const dd = String(Number(m[3]));
  return [yyyyMmDd, `${mm}/${dd}/${m[1]}`, `${m[2]}/${m[3]}/${m[1]}`];
}

function lookalikeLatinToCyrillic(s: string) {
  const map: Record<string, string> = {
    A: "А",
    B: "В",
    E: "Е",
    K: "К",
    M: "М",
    H: "Н",
    O: "О",
    P: "Р",
    C: "С",
    T: "Т",
    Y: "У",
    X: "Х",
  };
  return s.replace(/[ABEKMHOPCTYX]/g, (ch) => map[ch] ?? ch);
}

function exactRegex(s: string) {
  const esc = s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return { $regex: `^\\s*${esc}\\s*$`, $options: "i" };
}

const querySchema = z.object({
  date: z.string().min(1),
  flightNumber: z.string().min(1),
});

export async function GET(req: Request) {
  await connectToMongo();
  const url = new URL(req.url);
  const q = querySchema.parse({
    date: url.searchParams.get("date") ?? "",
    flightNumber: url.searchParams.get("flightNumber") ?? "",
  });

  const totalBooked = await PassengerModel.countDocuments({
    date: { $in: altDateFormats(q.date) },
    $or: [
      { flightNumber: exactRegex(q.flightNumber.trim().replace(/\s+/g, "").toUpperCase()) },
      {
        flightNumber: exactRegex(
          lookalikeLatinToCyrillic(q.flightNumber.trim().replace(/\s+/g, "").toUpperCase())
        ),
      },
    ],
  });

  const processed = await PassengerModel.countDocuments({
    date: { $in: altDateFormats(q.date) },
    $or: [
      { flightNumber: exactRegex(q.flightNumber.trim().replace(/\s+/g, "").toUpperCase()) },
      {
        flightNumber: exactRegex(
          lookalikeLatinToCyrillic(q.flightNumber.trim().replace(/\s+/g, "").toUpperCase())
        ),
      },
    ],
    printed: true,
  });

  return NextResponse.json({
    date: q.date,
    flightNumber: q.flightNumber,
    totalBooked,
    processed,
    remaining: Math.max(0, totalBooked - processed),
  });
}

