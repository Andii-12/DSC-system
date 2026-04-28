import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { z } from "zod";
import { connectToMongo } from "@/lib/mongodb";
import { PassengerModel } from "@/models/Passenger";
import { generateUnique6DigitCode } from "@/lib/uniqueCode";

export const runtime = "nodejs";

function normalizeHeader(h: unknown) {
  return String(h ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

const rowSchema = z.object({
  date: z.string().min(1),
  flightNumber: z.string().min(1),
  airline: z.string().min(1),
  destination: z.string().min(1),
  airplane: z.string().optional(),
  travelClass: z.number().int().min(1).max(3).optional(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  time: z.string().min(1),
});

function excelValueToString(v: unknown) {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
}

function lookalikeCyrillicToLatin(s: string) {
  // Handles common Cyrillic letters that look like Latin (e.g. "ОМ903" -> "OM903")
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

function toYYYYMMDD(input: string) {
  const s = input.trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // Handle common Excel string formats like M/D/YYYY or MM/DD/YYYY (also with '-')
  const mdy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (mdy) {
    const mm = mdy[1].padStart(2, "0");
    const dd = mdy[2].padStart(2, "0");
    const yyyy = mdy[3];
    return `${yyyy}-${mm}-${dd}`;
  }

  // Fallback: Date parse (best effort)
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  return s;
}

function mapRow(obj: Record<string, unknown>) {
  const byHeader: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) byHeader[normalizeHeader(k)] = v;

  // Support Mongolian + English header variants
  const date =
    byHeader["огноо"] ??
    byHeader["date"] ??
    byHeader["огноо (date)"] ??
    byHeader["огноо (огноо)"];
  const flightNumber =
    byHeader["нисэлгийн дугаар"] ??
    byHeader["нисэлгийн дугаар "] ??
    byHeader["нислэгийн дугаар"] ??
    byHeader["flight number"] ??
    byHeader["flightnumber"];
  const airline =
    byHeader["агаарын тээвэрлэгч"] ??
    byHeader["airline carrier"] ??
    byHeader["airline"] ??
    byHeader["carrier"];
  const airplane =
    byHeader["airplane"] ??
    byHeader["aircraft"] ??
    byHeader["aircraft type"] ??
    byHeader["equipment"] ??
    byHeader["онгоц"] ??
    byHeader["нисэх онгоц"];
  const destination =
    byHeader["чиглэл"] ??
    byHeader["route / destination"] ??
    byHeader["destination"] ??
    byHeader["route"];
  const firstName = byHeader["нэр"] ?? byHeader["first name"] ?? byHeader["firstname"];
  const lastName = byHeader["овог"] ?? byHeader["last name"] ?? byHeader["lastname"];
  const time = byHeader["цаг"] ?? byHeader["time"];
  const travelClass =
    byHeader["class"] ??
    byHeader["travel class"] ??
    byHeader["ангилал"] ??
    byHeader["анги"] ??
    byHeader["класс"];

  const clsRaw = excelValueToString(travelClass);
  const clsNum = Number(clsRaw);
  const cls = Number.isFinite(clsNum) ? Math.trunc(clsNum) : undefined;

  return {
    date: toYYYYMMDD(excelValueToString(date)),
    flightNumber: lookalikeCyrillicToLatin(
      excelValueToString(flightNumber).replace(/\s+/g, "").toUpperCase()
    ),
    airline: excelValueToString(airline),
    destination: excelValueToString(destination),
    ...(excelValueToString(airplane) ? { airplane: excelValueToString(airplane) } : {}),
    ...(cls && cls >= 1 && cls <= 3 ? { travelClass: cls } : {}),
    firstName: excelValueToString(firstName),
    lastName: excelValueToString(lastName),
    time: excelValueToString(time),
  };
}

export async function POST(req: Request) {
  await connectToMongo();

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Missing file (field name must be 'file')." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return NextResponse.json({ error: "Excel file has no sheets." }, { status: 400 });
  }

  const sheet = workbook.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: false,
  });

  const parsedRows = [];
  for (const r of json) {
    const mapped = mapRow(r);
    const parsed = rowSchema.safeParse(mapped);
    if (!parsed.success) continue;
    parsedRows.push(parsed.data);
  }

  if (parsedRows.length === 0) {
    return NextResponse.json(
      { error: "No valid rows found. Ensure headers and required fields exist." },
      { status: 400 }
    );
  }

  const created = [];
  for (const row of parsedRows) {
    // retry on duplicate uniqueCode collisions
    for (let attempt = 0; attempt < 25; attempt++) {
      const uniqueCode = await generateUnique6DigitCode();
      try {
        const doc = await PassengerModel.create({
          ...row,
          uniqueCode,
          checkedIn: false,
          boarded: false,
          printed: false,
        });
        created.push(doc);
        break;
      } catch (e: unknown) {
        const code = (typeof e === "object" && e !== null && "code" in e ? (e as { code?: unknown }).code : undefined);
        if (code === 11000) continue;
        throw e;
      }
    }
  }

  // return latest inserted rows (sorted)
  const lastDate = created[0]?.date;
  const lastFlight = created[0]?.flightNumber;
  const rows =
    lastDate && lastFlight
      ? await PassengerModel.find({ date: lastDate, flightNumber: lastFlight })
          .sort({ time: 1, lastName: 1, firstName: 1 })
          .lean()
      : created;

  return NextResponse.json({
    inserted: created.length,
    rows,
  });
}

