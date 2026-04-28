import { NextResponse } from "next/server";
import { connectToMongo } from "@/lib/mongodb";
import { PassengerModel } from "@/models/Passenger";

export const runtime = "nodejs";

function toYYYYMMDD(input: string) {
  const s = String(input ?? "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const mdy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (mdy) {
    const mm = mdy[1].padStart(2, "0");
    const dd = mdy[2].padStart(2, "0");
    const yyyy = mdy[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  // Handle short year: M/D/YY
  const mdy2 = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2})$/);
  if (mdy2) {
    const mm = mdy2[1].padStart(2, "0");
    const dd = mdy2[2].padStart(2, "0");
    const yyyy = `20${mdy2[3]}`;
    return `${yyyy}-${mm}-${dd}`;
  }
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }
  return s;
}

function lookalikeCyrillicToLatin(s: string) {
  const map: Record<string, string> = {
    А: "A",
    В: "B",
    Е: "E",
    К: "K",
    М: "M",
    Н: "H",
    О: "O",
    Р: "P",
    С: "C",
    Т: "T",
    У: "Y",
    Х: "X",
  };
  return s.replace(/[АВЕКМНОРСТУХ]/g, (ch) => map[ch] ?? ch);
}

function normalizeFlightNumber(s: string) {
  return lookalikeCyrillicToLatin(String(s ?? "").replace(/\s+/g, "").toUpperCase());
}

export async function POST(req: Request) {
  await connectToMongo();
  const url = new URL(req.url);
  const dryRun = url.searchParams.get("dryRun") === "1";

  const docs = await PassengerModel.find({}, { _id: 1, date: 1, flightNumber: 1 })
    .lean()
    .exec();

  const ops = [];
  let changed = 0;

  type LeanPassengerLite = { _id: unknown; date?: unknown; flightNumber?: unknown };

  for (const d of docs) {
    const dd = d as unknown as LeanPassengerLite;
    const newDate = toYYYYMMDD(String(dd.date ?? ""));
    const newFlight = normalizeFlightNumber(String(dd.flightNumber ?? ""));
    const needs =
      newDate !== String(dd.date ?? "") || newFlight !== String(dd.flightNumber ?? "");
    if (!needs) continue;
    changed++;
    ops.push({
      updateOne: {
        filter: { _id: dd._id },
        update: { $set: { date: newDate, flightNumber: newFlight } },
      },
    });
  }

  if (!dryRun && ops.length) {
    await PassengerModel.bulkWrite(ops, { ordered: false });
  }

  return NextResponse.json({
    dryRun,
    scanned: docs.length,
    wouldChange: changed,
    updated: dryRun ? 0 : changed,
  });
}

