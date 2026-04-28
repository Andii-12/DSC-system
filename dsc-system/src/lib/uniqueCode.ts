import { PassengerModel } from "@/models/Passenger";

export async function generateUnique6DigitCode(): Promise<string> {
  // Fast path: generate random, rely on unique index + retry.
  // We still pre-check to reduce collisions under low load.
  for (let attempt = 0; attempt < 25; attempt++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const exists = await PassengerModel.exists({ uniqueCode: code });
    if (!exists) return code;
  }

  // Fallback: deterministic-ish scan if the DB is heavily populated.
  for (let codeNum = 100000; codeNum <= 999999; codeNum++) {
    const code = String(codeNum);
    const exists = await PassengerModel.exists({ uniqueCode: code });
    if (!exists) return code;
  }

  throw new Error("No available 6-digit codes remaining");
}

