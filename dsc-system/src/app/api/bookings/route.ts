import { NextResponse } from "next/server";
import { z } from "zod";
import { connectToMongo } from "@/lib/mongodb";
import { purgeBookingsBeforeToday } from "@/lib/purgeOldBookings";
import { PassengerModel } from "@/models/Passenger";
import { FlightSeatConfigModel } from "@/models/FlightSeatConfig";
import { SeatLayoutModel } from "@/models/SeatLayout";

export const runtime = "nodejs";

function altDateFormats(yyyyMmDd: string) {
  // Input expected: YYYY-MM-DD
  const m = yyyyMmDd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return [yyyyMmDd];
  const mm = String(Number(m[2])); // remove leading zero
  const dd = String(Number(m[3]));
  return [yyyyMmDd, `${mm}/${dd}/${m[1]}`, `${m[2]}/${m[3]}/${m[1]}`];
}

function lookalikeLatinToCyrillic(s: string) {
  // For matching older imports like "ОМ903" when user types "OM903"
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

function exactRegex(s: string) {
  const esc = s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return { $regex: `^\\s*${esc}\\s*$`, $options: "i" };
}

function containsRegex(s: string) {
  const esc = s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return { $regex: esc, $options: "i" };
}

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
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }
  return s;
}

function normalizeFlightNumber(s: string) {
  return lookalikeCyrillicToLatin(String(s ?? "").trim().replace(/\s+/g, "")).toUpperCase();
}

const querySchema = z.object({
  date: z.string().optional(),
  flightNumber: z.string().optional(),
});

export async function GET(req: Request) {
  await connectToMongo();
  await purgeBookingsBeforeToday();

  const url = new URL(req.url);
  const q = querySchema.parse({
    date: url.searchParams.get("date") ?? undefined,
    flightNumber: url.searchParams.get("flightNumber") ?? undefined,
  });

  const filter: Record<string, unknown> = {};
  if (q.date) filter.date = { $in: altDateFormats(q.date) };
  if (q.flightNumber) {
    const raw = q.flightNumber.trim().replace(/\s+/g, "");
    const latin = lookalikeCyrillicToLatin(raw).toUpperCase();
    const cyr = lookalikeLatinToCyrillic(latin);
    // Use "contains" match so staff can type partial (e.g. "903" or "OM")
    const ors = [{ flightNumber: containsRegex(latin) }];
    if (cyr !== latin) ors.push({ flightNumber: containsRegex(cyr) });
    // Also try exact, for safety (some DB rows might include spaces)
    ors.push({ flightNumber: exactRegex(raw) });
    filter.$or = ors;
  }

  const rows = await PassengerModel.find(filter)
    .sort({ date: -1, time: 1, lastName: 1, firstName: 1 })
    .lean();

  // Attach airplane/aircraft name based on selected seat layout for that flight.
  const keys = Array.from(
    new Set(
      rows.map((r) => {
        const d = toYYYYMMDD(String((r as { date?: unknown }).date ?? ""));
        const fn = normalizeFlightNumber(String((r as { flightNumber?: unknown }).flightNumber ?? ""));
        return `${d}::${fn}`;
      })
    )
  ).filter((k) => {
    const [d, fn] = k.split("::");
    return Boolean(d && fn);
  });

  const byKey = new Map<string, string>();
  if (keys.length) {
    const pairs = keys
      .map((k) => {
        const [date, flightNumber] = k.split("::");
        return { date, flightNumber };
      })
      .filter((p) => p.date && p.flightNumber);

    const cfgs = await FlightSeatConfigModel.find({
      $or: pairs,
    })
      .select({ date: 1, flightNumber: 1, seatLayoutId: 1 })
      .lean();

    const layoutIds = Array.from(
      new Set(cfgs.map((c) => String((c as { seatLayoutId?: unknown }).seatLayoutId ?? "")).filter(Boolean))
    );
    const layouts = layoutIds.length
      ? await SeatLayoutModel.find({ _id: { $in: layoutIds } }).select({ name: 1 }).lean()
      : [];
    const layoutNameById = new Map(layouts.map((l) => [String((l as { _id?: unknown })._id), String((l as { name?: unknown }).name ?? "")]));

    for (const c of cfgs) {
      const d = String((c as { date?: unknown }).date ?? "");
      const fn = String((c as { flightNumber?: unknown }).flightNumber ?? "");
      const id = String((c as { seatLayoutId?: unknown }).seatLayoutId ?? "");
      const nm = layoutNameById.get(id) ?? "";
      if (d && fn && nm) byKey.set(`${d}::${fn}`, nm);
    }
  }

  const withAirplane = rows.map((r) => {
    const d = toYYYYMMDD(String((r as { date?: unknown }).date ?? ""));
    const fn = normalizeFlightNumber(String((r as { flightNumber?: unknown }).flightNumber ?? ""));
    const derived = byKey.get(`${d}::${fn}`) ?? "";
    const stored = String((r as { airplane?: unknown }).airplane ?? "").trim();
    const airplane = stored || derived;
    return { ...r, airplane };
  });

  return NextResponse.json({ rows: withAirplane });
}

export async function DELETE() {
  await connectToMongo();
  const result = await PassengerModel.deleteMany({});
  return NextResponse.json({ deletedCount: result.deletedCount });
}

