"use client";

import { todayYYYYMMDDInMongolia } from "@/lib/todayMongolia";
import { useEffect, useMemo, useRef, useState } from "react";

type FlightInfo = {
  flightNumber: string;
  airline: string;
  destination: string;
  count: number;
};

type PassengerLite = {
  _id: string;
  uniqueCode: string;
  firstName: string;
  lastName: string;
  time: string;
  airline: string;
  destination: string;
};

type BoardingData = {
  date: string;
  flightNumber: string;
  total: number;
  counts: { notBoarded: number; boarded: number };
  lists: { notBoarded: PassengerLite[]; boarded: PassengerLite[] };
};

const BOARDING_FLIGHT_STORAGE_KEY = "dsc-boarding-selected-flight";

const input =
  "h-8 rounded-sm border border-neutral-400 bg-white px-2 text-sm text-neutral-900 focus:border-neutral-600 focus:outline-none focus:ring-1 focus:ring-neutral-500";
const btn =
  "h-8 rounded-sm border border-neutral-500 bg-white px-3 text-sm text-neutral-800 hover:bg-neutral-100 disabled:opacity-50";
const panel = "border border-neutral-400 bg-white";

export default function BoardingPage() {
  const [date] = useState(() => todayYYYYMMDDInMongolia());
  const [flights, setFlights] = useState<FlightInfo[]>([]);
  const [flightNumber, setFlightNumber] = useState<string>("");
  const [data, setData] = useState<BoardingData | null>(null);

  const [scan, setScan] = useState("");
  const scanRef = useRef<HTMLInputElement | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [flash, setFlash] = useState<
    | null
    | { kind: "ok"; title: string; sub: string }
    | { kind: "err"; title: string; sub: string }
  >(null);

  const selectedFlight = useMemo(
    () => flights.find((f) => f.flightNumber === flightNumber) ?? null,
    [flights, flightNumber]
  );

  async function loadFlights() {
    const res = await fetch(`/api/flights?date=${encodeURIComponent(date)}`, { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error || "Failed to load flights");
    const list: FlightInfo[] = json.flights || [];
    setFlights(list);

    setFlightNumber((prev) => {
      if (prev && list.some((f) => f.flightNumber === prev)) return prev;
      try {
        const saved = sessionStorage.getItem(BOARDING_FLIGHT_STORAGE_KEY);
        if (saved && list.some((f) => f.flightNumber === saved)) return saved;
      } catch {
        /* ignore */
      }
      return list[0]?.flightNumber ?? "";
    });
  }

  async function loadBoarding(flt: string) {
    if (!flt) {
      setData(null);
      return;
    }
    const res = await fetch(
      `/api/boarding?date=${encodeURIComponent(date)}&flightNumber=${encodeURIComponent(flt)}`,
      { cache: "no-store" }
    );
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error || "Failed to load boarding data");
    setData(json);
  }

  useEffect(() => {
    loadFlights().catch((e) => setError(String(e?.message || e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  useEffect(() => {
    setError(null);
    if (!flightNumber) return;
    loadBoarding(flightNumber).catch((e) => setError(String(e?.message || e)));
    try {
      sessionStorage.setItem(BOARDING_FLIGHT_STORAGE_KEY, flightNumber);
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flightNumber, date]);

  // live updates
  useEffect(() => {
    if (!flightNumber) return;
    const id = window.setInterval(() => {
      loadBoarding(flightNumber).catch(() => {});
    }, 1500);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flightNumber, date]);

  useEffect(() => {
    scanRef.current?.focus();
  }, [flightNumber]);

  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 2500);
    return () => window.clearTimeout(t);
  }, [flash]);

  async function submitScan() {
    const code = scan.replace(/[^\d]/g, "").slice(0, 6);
    if (code.length !== 6 || !flightNumber) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/boarding/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, flightNumber, code }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Scan failed");

      const p: PassengerLite = json.passenger;
      setFlash({
        kind: "ok",
        title: "ОНГОЦОНД СУУСАН",
        sub: `${p.lastName} ${p.firstName} — ${flightNumber}`,
      });
      setScan("");
      await loadBoarding(flightNumber);
    } catch (e: unknown) {
      const msg = String(e instanceof Error ? e.message : e);
      setFlash({
        kind: "err",
        title: "АЛДАА – ЗОРЧИГЧ ОЛДСОНГҮЙ ЭСВЭЛ УЖЕ СУУСАН",
        sub: msg,
      });
      setScan("");
    } finally {
      setBusy(false);
      scanRef.current?.focus();
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="mx-auto flex min-h-0 w-full max-w-[1680px] flex-1 flex-col overflow-hidden px-3 py-2">
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden lg:grid-cols-12">
          {/* Top / left column */}
          <div className="flex min-h-0 flex-col gap-2 overflow-hidden lg:col-span-5">
            <div className={`${panel} shrink-0 p-3`}>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-neutral-900">Boarding</h2>
                  <p className="text-xs text-neutral-600">Хэвлэсний дараа энд гарна (Gate scan)</p>
                </div>
                <div className="text-right text-xs leading-tight">
                  <div className="text-neutral-600">Өнөөдөр (UB)</div>
                  <div className="font-semibold text-neutral-900">{date}</div>
                </div>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-12">
                <label className="flex flex-col gap-0.5 sm:col-span-7">
                  <span className="text-xs font-medium text-neutral-600">Нислэгийн дугаар</span>
                  <select
                    value={flightNumber}
                    onChange={(e) => setFlightNumber(e.target.value)}
                    className={input}
                  >
                    {flights.map((f, idx) => (
                      <option key={`${f.flightNumber}|${f.destination}|${f.airline}|${idx}`} value={f.flightNumber}>
                        {f.flightNumber} — {f.destination}
                      </option>
                    ))}
                    {flights.length === 0 ? <option value="">(нислэг олдсонгүй)</option> : null}
                  </select>
                </label>

                <div className="sm:col-span-5">
                  <div className="text-xs font-medium text-neutral-600">Нийт зорчигч</div>
                  <div className="mt-1 flex items-center justify-between rounded-sm border border-neutral-400 bg-neutral-50 px-2 py-1.5 text-sm">
                    <span className="text-neutral-700">
                      {selectedFlight ? `${selectedFlight.airline} → ${selectedFlight.destination}` : "-"}
                    </span>
                    <span className="font-bold text-neutral-900">{data?.total ?? 0}</span>
                  </div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-sm border border-red-400 bg-red-50 p-3">
                  <div className="text-xs font-semibold text-red-800">Онгоцонд суугаагүй</div>
                  <div className="mt-1 text-3xl font-extrabold text-red-900">
                    {data?.counts.notBoarded ?? 0}
                  </div>
                </div>
                <div className="rounded-sm border border-emerald-400 bg-emerald-50 p-3">
                  <div className="text-xs font-semibold text-emerald-800">Онгоцонд суусан</div>
                  <div className="mt-1 text-3xl font-extrabold text-emerald-900">
                    {data?.counts.boarded ?? 0}
                  </div>
                </div>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-12">
                <label className="flex flex-col gap-0.5 sm:col-span-8">
                  <span className="text-xs font-medium text-neutral-600">Barcode / Code (6 орон)</span>
                  <input
                    ref={scanRef}
                    value={scan}
                    onChange={(e) => setScan(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") submitScan();
                    }}
                    placeholder="Scanner input…"
                    className={`${input} font-mono`}
                    inputMode="numeric"
                    autoComplete="off"
                  />
                </label>
                <div className="flex items-end gap-2 sm:col-span-4">
                  <button type="button" disabled={busy || scan.length !== 6} className={btn} onClick={submitScan}>
                    Scan
                  </button>
                  <button
                    type="button"
                    className={btn}
                    onClick={() => {
                      setScan("");
                      scanRef.current?.focus();
                    }}
                  >
                    Clear
                  </button>
                </div>
              </div>

              {error ? (
                <div className="mt-3 border border-red-400 bg-red-50 px-2 py-1.5 text-sm text-red-800">
                  {error}
                </div>
              ) : null}
            </div>

            <div className={`${panel} flex min-h-0 flex-1 flex-col overflow-hidden`}>
              <div className="shrink-0 border-b border-neutral-400 bg-neutral-200 px-2 py-1.5 text-sm font-semibold text-neutral-800">
                Суугаагүй зорчигч
              </div>
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full border-collapse text-sm">
                  <thead className="sticky top-0 bg-white">
                    <tr className="text-left">
                      <th className="border-b border-neutral-300 px-2 py-1">Огноо</th>
                      <th className="border-b border-neutral-300 px-2 py-1">Нислэг</th>
                      <th className="border-b border-neutral-300 px-2 py-1">Тээвэрлэгч</th>
                      <th className="border-b border-neutral-300 px-2 py-1">Чиглэл</th>
                      <th className="border-b border-neutral-300 px-2 py-1">Code</th>
                      <th className="border-b border-neutral-300 px-2 py-1">Нэр</th>
                      <th className="border-b border-neutral-300 px-2 py-1">Цаг</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.lists.notBoarded ?? []).map((p) => (
                      <tr key={p._id} className="hover:bg-neutral-50">
                        <td className="border-b border-neutral-200 px-2 py-1">{data?.date ?? date}</td>
                        <td className="border-b border-neutral-200 px-2 py-1 font-mono">
                          {data?.flightNumber ?? flightNumber}
                        </td>
                        <td className="border-b border-neutral-200 px-2 py-1">{p.airline}</td>
                        <td className="border-b border-neutral-200 px-2 py-1">{p.destination}</td>
                        <td className="border-b border-neutral-200 px-2 py-1 font-mono">{p.uniqueCode}</td>
                        <td className="border-b border-neutral-200 px-2 py-1">
                          {p.lastName} {p.firstName}
                        </td>
                        <td className="border-b border-neutral-200 px-2 py-1">{p.time}</td>
                      </tr>
                    ))}
                    {(data?.lists.notBoarded ?? []).length === 0 ? (
                      <tr>
                        <td className="px-2 py-4 text-center text-neutral-600" colSpan={7}>
                          (хоосон)
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right column */}
          <div className="flex min-h-0 flex-col gap-2 overflow-hidden lg:col-span-7">
            <div className={`${panel} flex min-h-0 flex-1 flex-col overflow-hidden`}>
              <div className="shrink-0 border-b border-neutral-400 bg-neutral-200 px-2 py-1.5 text-sm font-semibold text-neutral-800">
                Суусан зорчигч
              </div>
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full border-collapse text-sm">
                  <thead className="sticky top-0 bg-white">
                    <tr className="text-left">
                      <th className="border-b border-neutral-300 px-2 py-1">Огноо</th>
                      <th className="border-b border-neutral-300 px-2 py-1">Нислэг</th>
                      <th className="border-b border-neutral-300 px-2 py-1">Тээвэрлэгч</th>
                      <th className="border-b border-neutral-300 px-2 py-1">Чиглэл</th>
                      <th className="border-b border-neutral-300 px-2 py-1">Code</th>
                      <th className="border-b border-neutral-300 px-2 py-1">Нэр</th>
                      <th className="border-b border-neutral-300 px-2 py-1">Цаг</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.lists.boarded ?? []).map((p) => (
                      <tr key={p._id} className="hover:bg-neutral-50">
                        <td className="border-b border-neutral-200 px-2 py-1">{data?.date ?? date}</td>
                        <td className="border-b border-neutral-200 px-2 py-1 font-mono">
                          {data?.flightNumber ?? flightNumber}
                        </td>
                        <td className="border-b border-neutral-200 px-2 py-1">{p.airline}</td>
                        <td className="border-b border-neutral-200 px-2 py-1">{p.destination}</td>
                        <td className="border-b border-neutral-200 px-2 py-1 font-mono">{p.uniqueCode}</td>
                        <td className="border-b border-neutral-200 px-2 py-1">
                          {p.lastName} {p.firstName}
                        </td>
                        <td className="border-b border-neutral-200 px-2 py-1">{p.time}</td>
                      </tr>
                    ))}
                    {(data?.lists.boarded ?? []).length === 0 ? (
                      <tr>
                        <td className="px-2 py-4 text-center text-neutral-600" colSpan={7}>
                          (хоосон)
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

      {flash ? (
        <div className="pointer-events-none fixed inset-x-0 top-14 z-50 mx-auto w-full max-w-[1200px] px-3">
          <div
            className={`rounded-sm border p-3 shadow-lg ${
              flash.kind === "ok"
                ? "border-emerald-500 bg-emerald-50 text-emerald-950"
                : "border-red-500 bg-red-50 text-red-950"
            }`}
          >
            <div className="text-center text-xl font-extrabold tracking-wide">{flash.title}</div>
            <div className="mt-0.5 text-center text-xs font-semibold">{flash.sub}</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

