import { NextResponse } from "next/server";
import { z } from "zod";
import { connectToMongo } from "@/lib/mongodb";
import { SeatLayoutModel } from "@/models/SeatLayout";

export const runtime = "nodejs";

function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

const seatPattern = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[A-Z-]+$/i, "Use letters A-Z and '-' for aisles (e.g. ABC-DEF)");

const optionalSeatPattern = z.union([seatPattern, z.literal("").transform(() => "")]).optional();

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  rows: z.number().int().min(1).max(200),
  rowStart: z.number().int().min(1).max(200).optional(),
  columnsPattern: seatPattern,
  businessColumnsPattern: optionalSeatPattern,
  firstColumnsPattern: optionalSeatPattern,
  firstRows: z.number().int().min(0).max(200).optional(),
  businessRows: z.number().int().min(0).max(200).optional(),
  firstRowStart: z.number().int().min(1).max(200).optional().nullable(),
  firstRowEnd: z.number().int().min(1).max(200).optional().nullable(),
  businessRowStart: z.number().int().min(1).max(200).optional().nullable(),
  businessRowEnd: z.number().int().min(1).max(200).optional().nullable(),
  rowRanges: z
    .array(z.object({ start: z.number().int().min(1).max(200), end: z.number().int().min(1).max(200) }))
    .optional(),
  disabledSeats: z.array(z.string().trim().toUpperCase()).optional(),
  notes: z.string().max(500).optional(),
});

export async function GET() {
  await connectToMongo();
  const layouts = await SeatLayoutModel.find({})
    .select({
      name: 1,
      rows: 1,
      rowStart: 1,
      columnsPattern: 1,
      businessColumnsPattern: 1,
      firstColumnsPattern: 1,
      firstRows: 1,
      businessRows: 1,
      firstRowStart: 1,
      firstRowEnd: 1,
      businessRowStart: 1,
      businessRowEnd: 1,
      rowRanges: 1,
      disabledSeats: 1,
      notes: 1,
    })
    .sort({ name: 1 })
    .lean();
  return NextResponse.json({ layouts });
}

export async function POST(req: Request) {
  await connectToMongo();
  const json = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload.", details: parsed.error.flatten() }, { status: 400 });
  }

  const payload = parsed.data;
  try {
    const created = await SeatLayoutModel.create({
      name: payload.name,
      rows: payload.rows,
      rowStart: payload.rowStart ?? 1,
      columnsPattern: String(payload.columnsPattern).toUpperCase(),
      businessColumnsPattern: String(payload.businessColumnsPattern ?? "").toUpperCase(),
      firstColumnsPattern: String(payload.firstColumnsPattern ?? "").toUpperCase(),
      firstRows: payload.firstRows ?? 0,
      businessRows: payload.businessRows ?? 0,
      firstRowStart: payload.firstRowStart ?? null,
      firstRowEnd: payload.firstRowEnd ?? null,
      businessRowStart: payload.businessRowStart ?? null,
      businessRowEnd: payload.businessRowEnd ?? null,
      rowRanges: Array.isArray(payload.rowRanges) ? payload.rowRanges : [],
      disabledSeats: (payload.disabledSeats ?? []).map((s) => String(s).toUpperCase()),
      notes: payload.notes ?? "",
    });
    return NextResponse.json({ layout: created.toObject() }, { status: 201 });
  } catch (e: unknown) {
    const msg = errorMessage(e);
    if (msg.includes("duplicate key") || msg.includes("E11000")) {
      return NextResponse.json({ error: "Layout name already exists." }, { status: 409 });
    }
    return NextResponse.json({ error: "Failed to create layout." }, { status: 500 });
  }
}

