import { Schema, model, models, type InferSchemaType } from "mongoose";

const TariffSchema = new Schema(
  {
    code: { type: String, required: true, unique: true }, // e.g. CN, KR, JP, SG
    label: { type: String, required: true }, // e.g. Бээжин
    perKgMnt: { type: Number, required: true, min: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export type Tariff = InferSchemaType<typeof TariffSchema> & { _id: string };

if (process.env.NODE_ENV === "development") {
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete (models as unknown as Record<string, unknown>).Tariff;
}

export const TariffModel = model("Tariff", TariffSchema);

