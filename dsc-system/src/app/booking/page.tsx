"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Passenger = {
  _id: string;
  date: string;
  flightNumber: string;
  airline: string;
  destination: string;
  travelClass?: number;
  uniqueCode: string;
  firstName: string;
  lastName: string;
  time: string;
  airplane?: string;
};

function todayYYYYMMDD() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

const input =
  "h-8 rounded-sm border border-neutral-400 bg-white px-2 text-sm text-neutral-900 focus:border-neutral-600 focus:outline-none focus:ring-1 focus:ring-neutral-500";
const btn =
  "h-8 rounded-sm border border-neutral-500 bg-white px-3 text-sm text-neutral-800 hover:bg-neutral-100 disabled:opacity-50";
export default function BookingPage() {
  const [date, setDate] = useState<string>("");
  const [flightNumber, setFlightNumber] = useState("");
  const [rows, setRows] = useState<Passenger[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const query = useMemo(() => {
    const sp = new URLSearchParams();
    if (date) sp.set("date", date);
    if (flightNumber.trim()) sp.set("flightNumber", flightNumber.trim());
    return sp.toString();
  }, [date, flightNumber]);

  async function load() {
    setError(null);
    const res = await fetch(`/api/bookings?${query}`, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || "Failed to load bookings");
    setRows(data.rows || []);
  }

  useEffect(() => {
    load().catch((e) => setError(String(e?.message || e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  async function deleteAllBookings() {
    if (
      !confirm(
        "Бүх захиалгын мэдээллийг устгах уу? Энэ үйлдлийг буцаах боломжгүй."
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Устгахад алдаа гарлаа");
      await load();
    } catch (e: unknown) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  async function onUpload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/bookings/import", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Import failed");
      await load();
    } catch (e: unknown) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mx-auto flex min-h-0 w-full max-w-[1680px] flex-1 flex-col px-3 py-2">
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div className="shrink-0 border border-neutral-400 bg-white p-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <h2 className="text-base font-bold text-neutral-900">Booking</h2>
                  <p className="text-xs text-neutral-600">Excel импорт</p>
                </div>
                <Link
                  href="/checkin"
                  className="h-8 shrink-0 rounded-sm border border-neutral-600 bg-neutral-100 px-3 text-sm font-medium leading-8 text-neutral-900 hover:bg-neutral-200"
                >
                  Check-in →
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={deleteAllBookings}
                  className={`${btn} border-red-600 text-red-800 hover:bg-red-50`}
                >
                  Бүх мэдээллийг устгах
                </button>
                <label className="inline-flex items-center gap-2 text-sm">
                  <span className="font-medium text-neutral-700">Insert</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUpload(f);
                      e.currentTarget.value = "";
                    }}
                    className={`${input} max-w-[220px] py-1 file:mr-2 file:rounded-sm file:border-0 file:bg-neutral-800 file:px-2 file:py-1 file:text-xs file:text-white`}
                  />
                </label>
              </div>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-12">
              <label className="flex flex-col gap-0.5 sm:col-span-3">
                <span className="text-xs font-medium text-neutral-600">Огноо</span>
                <input
                  value={date || ""}
                  onChange={(e) => setDate(e.target.value)}
                  type="date"
                  className={input}
                />
              </label>
              <label className="flex flex-col gap-0.5 sm:col-span-6">
                <span className="text-xs font-medium text-neutral-600">Нислэгийн дугаар</span>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={flightNumber}
                    onChange={(e) => setFlightNumber(e.target.value)}
                    placeholder="Жишээ: OM301"
                    className={`${input} min-w-[140px] flex-1`}
                  />
                  <button type="button" onClick={() => setDate(todayYYYYMMDD())} className={btn}>
                    Өнөөдөр
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDate("");
                      setFlightNumber("");
                    }}
                    className={btn}
                  >
                    Бүгд
                  </button>
                </div>
              </label>
            </div>

            {error ? (
              <div className="mt-2 border border-red-400 bg-red-50 px-2 py-1.5 text-sm text-red-800">
                {error}
              </div>
            ) : null}
          </div>

          <div className="flex min-h-0 flex-1 flex-col border border-neutral-400 bg-white">
            <div className="flex shrink-0 items-center justify-between border-b border-neutral-400 bg-neutral-200 px-2 py-1.5 text-sm">
              <span className="font-semibold text-neutral-800">Захиалгын жагсаалт</span>
              <span className="text-neutral-700">Нийт: {rows.length}</span>
            </div>

            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead className="sticky top-0 z-10 bg-neutral-300 text-neutral-900">
                  <tr>
                    <th className="border border-neutral-400 px-2 py-1 font-semibold">Огноо</th>
                    <th className="border border-neutral-400 px-2 py-1 font-semibold">Нислэг</th>
                    <th className="border border-neutral-400 px-2 py-1 font-semibold">Тээвэрлэгч</th>
                    <th className="border border-neutral-400 px-2 py-1 font-semibold">Чиглэл</th>
                    <th className="border border-neutral-400 px-2 py-1 font-semibold">Class</th>
                    <th className="border border-neutral-400 px-2 py-1 font-semibold">Code</th>
                    <th className="border border-neutral-400 px-2 py-1 font-semibold">Нэр</th>
                    <th className="border border-neutral-400 px-2 py-1 font-semibold">Овог</th>
                    <th className="border border-neutral-400 px-2 py-1 font-semibold">Цаг</th>
                    <th className="border border-neutral-400 px-2 py-1 font-semibold">Airplane</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr
                      key={r._id}
                      className={i % 2 === 0 ? "bg-white" : "bg-neutral-50"}
                    >
                      <td className="border border-neutral-300 px-2 py-0.5">{r.date}</td>
                      <td className="border border-neutral-300 px-2 py-0.5 font-medium">
                        {r.flightNumber}
                      </td>
                      <td className="border border-neutral-300 px-2 py-0.5">{r.airline}</td>
                      <td className="border border-neutral-300 px-2 py-0.5">{r.destination}</td>
                      <td className="border border-neutral-300 px-2 py-0.5 text-center font-medium">
                        {r.travelClass ?? 1}
                      </td>
                      <td className="border border-neutral-300 px-2 py-0.5 font-mono text-xs">
                        {r.uniqueCode}
                      </td>
                      <td className="border border-neutral-300 px-2 py-0.5">{r.firstName}</td>
                      <td className="border border-neutral-300 px-2 py-0.5">{r.lastName}</td>
                      <td className="border border-neutral-300 px-2 py-0.5">{r.time}</td>
                      <td className="border border-neutral-300 px-2 py-0.5">{r.airplane || "—"}</td>
                    </tr>
                  ))}
                  {rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="border border-neutral-300 px-2 py-6 text-center text-neutral-500"
                      >
                        Мэдээлэл алга. Excel импорт эсвэл шүүлт шалгана уу.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
