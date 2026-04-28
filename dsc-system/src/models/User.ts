import { Schema, model, models, type InferSchemaType } from "mongoose";

const UserSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, index: true },
    passwordHash: { type: String, required: true },
    role: { type: String, required: true, enum: ["admin", "user"], default: "user", index: true },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export type User = InferSchemaType<typeof UserSchema> & { _id: string };

if (process.env.NODE_ENV === "development") {
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete (models as unknown as Record<string, unknown>).User;
}

export const UserModel = model("User", UserSchema);

