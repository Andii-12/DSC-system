import { NextResponse } from "next/server";
import { z } from "zod";
import { connectToMongo } from "@/lib/mongodb";
import { SeatLayoutModel } from "@/models/SeatLayout";

export const runtime = "nodejs";

function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

const idSchema = z.object({ id: z.string().min(1) });
const seatPattern = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[A-Z-]+$/i, "Use letters A-Z and '-' for aisles (e.g. ABC-DEF)");

const optionalSeatPattern = z.union([seatPattern, z.literal("").transform(() => "")]).optional();

const updateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  rows: z.number().int().min(1).max(200).optional(),
  rowStart: z.number().int().min(1).max(200).optional(),
  columnsPattern: seatPattern.optional(),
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

export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  await connectToMongo();
  const params = await ctx.params;
  const p = idSchema.safeParse(params);
  if (!p.success) return NextResponse.json({ error: "Invalid id." }, { status: 400 });

  const layout = await SeatLayoutModel.findById(p.data.id).lean();
  if (!layout) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ layout });
}

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  await connectToMongo();
  const params = await ctx.params;
  const p = idSchema.safeParse(params);
  if (!p.success) return NextResponse.json({ error: "Invalid id." }, { status: 400 });

  const json = await req.json().catch(() => null);
  const parsed = updateSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload.", details: parsed.error.flatten() }, { status: 400 });
  }

  const patch: Partial<{
    name: string;
    rows: number;
    rowStart: number;
    columnsPattern: string;
    businessColumnsPattern: string;
    firstColumnsPattern: string;
    firstRows: number;
    businessRows: number;
    firstRowStart: number | null;
    firstRowEnd: number | null;
    businessRowStart: number | null;
    businessRowEnd: number | null;
    rowRanges: Array<{ start: number; end: number }>;
    disabledSeats: string[];
    notes: string;
  }> = { ...parsed.data };
  if (typeof patch.columnsPattern === "string") patch.columnsPattern = patch.columnsPattern.toUpperCase();
  if (typeof patch.businessColumnsPattern === "string") patch.businessColumnsPattern = patch.businessColumnsPattern.toUpperCase();
  if (typeof patch.firstColumnsPattern === "string") patch.firstColumnsPattern = patch.firstColumnsPattern.toUpperCase();
  if (Array.isArray(patch.disabledSeats)) patch.disabledSeats = patch.disabledSeats.map((s) => String(s).toUpperCase());

  try {
    const updated = await SeatLayoutModel.findByIdAndUpdate(p.data.id, patch, { new: true }).lean();
    if (!updated) return NextResponse.json({ error: "Not found." }, { status: 404 });
    return NextResponse.json({ layout: updated });
  } catch (e: unknown) {
    const msg = errorMessage(e);
    if (msg.includes("duplicate key") || msg.includes("E11000")) {
      return NextResponse.json({ error: "Layout name already exists." }, { status: 409 });
    }
    return NextResponse.json({ error: "Failed to update layout." }, { status: 500 });
  }
}

export async function DELETE(_: Request, ctx: { params: Promise<{ id: string }> }) {
  await connectToMongo();
  const params = await ctx.params;
  const p = idSchema.safeParse(params);
  if (!p.success) return NextResponse.json({ error: "Invalid id." }, { status: 400 });

  const deleted = await SeatLayoutModel.findByIdAndDelete(p.data.id).lean();
  if (!deleted) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}

