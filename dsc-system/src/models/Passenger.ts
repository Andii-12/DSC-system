import { Schema, model, models, type InferSchemaType } from "mongoose";

const PassengerSchema = new Schema(
  {
    date: { type: String, required: true }, // YYYY-MM-DD
    flightNumber: { type: String, required: true, index: true },
    airline: { type: String, required: true },
    destination: { type: String, required: true },
    airplane: { type: String, default: "" }, // e.g. "MIAT Boeing 767"
    travelClass: { type: Number, default: 1, min: 1, max: 3, index: true }, // 1=Economy, 2=Business, 3=First
    uniqueCode: { type: String, required: true, unique: true, index: true }, // 6-digit
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    time: { type: String, required: true }, // HH:mm

    // New dynamic luggage list (kg). Keep luggage1Kg/2Kg for backwards compatibility.
    luggageKg: { type: [Number], default: [] },
    luggage1Kg: { type: Number, default: null },
    luggage2Kg: { type: Number, default: null },

    seat: { type: String, default: null, index: true }, // e.g. "12A"

    checkedIn: { type: Boolean, default: false, index: true },
    boarded: { type: Boolean, default: false, index: true },
    printed: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

PassengerSchema.index({ date: 1, flightNumber: 1 });
PassengerSchema.index(
  { date: 1, flightNumber: 1, seat: 1 },
  {
    unique: true,
    partialFilterExpression: { seat: { $type: "string" } },
  }
);

export type Passenger = InferSchemaType<typeof PassengerSchema> & {
  _id: string;
};

// In Next.js dev mode with HMR, Mongoose can keep an old compiled model,
// which prevents schema changes (like `luggageKg`) from being applied.
// Re-register the model in development to keep schema in sync.
if (process.env.NODE_ENV === "development") {
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete (models as unknown as Record<string, unknown>).Passenger;
}

export const PassengerModel = model("Passenger", PassengerSchema);

