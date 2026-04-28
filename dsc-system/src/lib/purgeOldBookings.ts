import { todayYYYYMMDDInMongolia } from "@/lib/todayMongolia";
import { PassengerModel } from "@/models/Passenger";

/**
 * Remove booking rows whose `date` is strictly before today.
 * Assumes stored dates are normalized to YYYY-MM-DD (lexicographic compare works).
 */
export async function purgeBookingsBeforeToday() {
  const today = todayYYYYMMDDInMongolia();
  const result = await PassengerModel.deleteMany({ date: { $lt: today } });
  return { today, deletedCount: result.deletedCount };
}
