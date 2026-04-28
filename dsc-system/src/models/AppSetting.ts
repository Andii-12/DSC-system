import { Schema, model, models, type InferSchemaType } from "mongoose";

const AppSettingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, index: true },
    checkinOpen: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export type AppSetting = InferSchemaType<typeof AppSettingSchema> & { _id: string };

if (process.env.NODE_ENV === "development") {
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete (models as unknown as Record<string, unknown>).AppSetting;
}

export const AppSettingModel = model("AppSetting", AppSettingSchema);

