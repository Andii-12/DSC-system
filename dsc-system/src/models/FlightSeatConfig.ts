import { Schema, model, models, type InferSchemaType } from "mongoose";

/**
 * Associates a flight (date + flightNumber) with a seat layout.
 * This is how different aircraft types are selected per flight.
 */
const FlightSeatConfigSchema = new Schema(
  {
    date: { type: String, required: true }, // YYYY-MM-DD
    flightNumber: { type: String, required: true },
    seatLayoutId: { type: Schema.Types.ObjectId, ref: "SeatLayout", required: true, index: true },
  },
  { timestamps: true }
);

FlightSeatConfigSchema.index({ date: 1, flightNumber: 1 }, { unique: true });

export type FlightSeatConfig = InferSchemaType<typeof FlightSeatConfigSchema> & { _id: string };

if (process.env.NODE_ENV === "development") {
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete (models as unknown as Record<string, unknown>).FlightSeatConfig;
}

export const FlightSeatConfigModel = model("FlightSeatConfig", FlightSeatConfigSchema);

