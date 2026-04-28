import { Schema, model, models, type InferSchemaType } from "mongoose";

/**
 * Seat layout stored as an Excel-like grid definition.
 *
 * `columnsPattern` examples:
 * - "ABC-DEF" (aisle between C and D)
 * - "AB-CD-EF" (two aisles)
 *
 * Seats are derived as rowNumber + columnLetter (e.g. "12A").
 */
const SeatLayoutSchema = new Schema(
  {
    name: { type: String, required: true, unique: true, index: true },
    rows: { type: Number, required: true, min: 1, max: 200 },
    rowStart: { type: Number, default: 1, min: 1, max: 200 },
    // Economy/default seat pattern (used when cabin-specific pattern not provided)
    columnsPattern: { type: String, required: true }, // e.g. "ABC-DEF"
    // Optional cabin-specific patterns:
    businessColumnsPattern: { type: String, default: "" }, // e.g. "AB-DE"
    firstColumnsPattern: { type: String, default: "" }, // e.g. "A-D"
    // Cabin zones by rows (starting from `rowStart`):
    // firstRows: first class row count, then businessRows, then the rest is economy.
    firstRows: { type: Number, default: 0, min: 0, max: 200 },
    businessRows: { type: Number, default: 0, min: 0, max: 200 },
    // Preferred: explicit cabin row ranges (inclusive). When set, these override *_Rows counts.
    firstRowStart: { type: Number, default: null, min: 1, max: 200 },
    firstRowEnd: { type: Number, default: null, min: 1, max: 200 },
    businessRowStart: { type: Number, default: null, min: 1, max: 200 },
    businessRowEnd: { type: Number, default: null, min: 1, max: 200 },
    // Optional: non-contiguous row blocks (inclusive). If provided, these define which rows exist.
    // Example: [{start:1,end:8},{start:31,end:61}]
    rowRanges: {
      type: [
        {
          start: { type: Number, required: true, min: 1, max: 200 },
          end: { type: Number, required: true, min: 1, max: 200 },
        },
      ],
      default: [],
    },
    disabledSeats: { type: [String], default: [] }, // optional list like ["1A","1B"]
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

export type SeatLayout = InferSchemaType<typeof SeatLayoutSchema> & { _id: string };

if (process.env.NODE_ENV === "development") {
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete (models as unknown as Record<string, unknown>).SeatLayout;
}

export const SeatLayoutModel = model("SeatLayout", SeatLayoutSchema);

