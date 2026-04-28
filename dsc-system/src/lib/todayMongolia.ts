/** YYYY-MM-DD in Asia/Ulaanbaatar — same “today” as server purge + flight queries. */
export function todayYYYYMMDDInMongolia() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ulaanbaatar" });
}
