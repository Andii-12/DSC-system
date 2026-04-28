"use client";

import { BoardingPassBarcode } from "@/components/BoardingPassBarcode";
import { PassengerQr } from "@/components/PassengerQr";
import { todayYYYYMMDDInMongolia } from "@/lib/todayMongolia";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

const CHECKIN_FLIGHT_STORAGE_KEY = "dsc-checkin-selected-flight";
const CHECKIN_MIAT_CLASS_STORAGE_KEY = "dsc-checkin-miat-class";

type TravelClass = "economy" | "business";

function isMiat(airline: string | undefined | null) {
  const a = String(airline ?? "").toLowerCase();
  return a.includes("миат") || a.includes("miat");
}

function miatDestinationCode(destination: string | undefined | null): string | null {
  const d = String(destination ?? "").toLowerCase();
  if (d.includes("бээжин") || d.includes("beijing") || d.includes("cn")) return "CN";
  if (
    d.includes("сөүл") ||
    d.includes("seoul") ||
    d.includes("солонгос") ||
    d.includes("korea") ||
    d.includes("инчеон") ||
    d.includes("incheon") ||
    d.includes("kr")
  )
    return "KR";
  if (d.includes("токио") || d.includes("tokyo") || d.includes("jp")) return "JP";
  if (d.includes("сингапур") || d.includes("singapore") || d.includes("sg")) return "SG";
  return null;
}

const input =
  "h-7 rounded-sm border border-neutral-400 bg-white px-1.5 text-xs text-neutral-900 focus:border-neutral-600 focus:outline-none focus:ring-1 focus:ring-neutral-500";
const btn =
  "h-7 shrink-0 rounded-sm border border-neutral-500 bg-white px-2 text-xs text-neutral-800 hover:bg-neutral-100 disabled:opacity-50";
const btnPrimary =
  "h-7 shrink-0 rounded-sm border border-neutral-700 bg-neutral-800 px-2.5 text-xs text-white hover:bg-neutral-900 disabled:opacity-50";

type FlightInfo = {
  flightNumber: string;
  airline: string;
  destination: string;
  count: number;
};

type Passenger = {
  _id: string;
  date: string;
  flightNumber: string;
  airline: string;
  destination: string;
  airplane?: string;
  travelClass?: number; // 1=Economy, 2=Business, 3=First (currently used: 1/2)
  uniqueCode: string;
  firstName: string;
  lastName: string;
  time: string;
  luggageKg?: number[];
  luggage1Kg: number | null;
  luggage2Kg: number | null;
  seat?: string | null;
  checkedIn: boolean;
  boarded: boolean;
  printed: boolean;
};

type SeatLayout = {
  _id: string;
  name: string;
  rows: number;
  rowStart?: number;
  columnsPattern: string;
  businessColumnsPattern?: string;
  firstColumnsPattern?: string;
  firstRows?: number;
  businessRows?: number;
  firstRowStart?: number | null;
  firstRowEnd?: number | null;
  businessRowStart?: number | null;
  businessRowEnd?: number | null;
  rowRanges?: Array<{ start: number; end: number }>;
  disabledSeats?: string[];
  notes?: string;
};

function parseColumnsPattern(pattern: string): Array<string | null> {
  const p = String(pattern ?? "").toUpperCase().replace(/\s+/g, "");
  const out: Array<string | null> = [];
  for (const ch of p) {
    if (ch === "-") out.push(null);
    else if (/[A-Z]/.test(ch)) out.push(ch);
  }
  return out.length ? out : ["A", "B", "C", null, "D", "E", "F"];
}

function normalizeName(s: string) {
  return String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

export default function CheckinPage() {
  const [date] = useState(() => todayYYYYMMDDInMongolia());
  const [flights, setFlights] = useState<FlightInfo[]>([]);
  const [flightNumber, setFlightNumber] = useState<string>("");
  const [stats, setStats] = useState<{ totalBooked: number; remaining: number } | null>(null);

  const [code, setCode] = useState("");
  const [passenger, setPassenger] = useState<Passenger | null>(null);
  const [bags, setBags] = useState<string[]>([]);
  const [travelClass, setTravelClass] = useState<TravelClass>("economy");
  const [tariffs, setTariffs] = useState<Array<{ code: string; perKgMnt: number; active?: boolean }>>(
    []
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ticketRef = useRef<HTMLDivElement | null>(null);
  const luggageRef = useRef<HTMLDivElement | null>(null);
  const [printMode, setPrintMode] = useState<"ticket" | "luggage">("ticket");
  const [printHost, setPrintHost] = useState<HTMLElement | null>(null);

  const [seatLayouts, setSeatLayouts] = useState<SeatLayout[]>([]);
  const [seatLayoutId, setSeatLayoutId] = useState<string>("");
  const [seatBusy, setSeatBusy] = useState(false);
  const [occupiedSeats, setOccupiedSeats] = useState<Record<string, Passenger>>({});
  const seatMapOuterRef = useRef<HTMLDivElement | null>(null);
  const seatMapInnerRef = useRef<HTMLDivElement | null>(null);
  const [seatMapScale, setSeatMapScale] = useState(1);

  const selectedFlight = useMemo(
    () => flights.find((f) => f.flightNumber === flightNumber) ?? null,
    [flights, flightNumber]
  );

  const selectedSeatLayout = useMemo(
    () => seatLayouts.find((l) => l._id === seatLayoutId) ?? null,
    [seatLayouts, seatLayoutId]
  );

  const economyPattern = selectedSeatLayout?.columnsPattern ?? "ABC-DEF";
  const businessPattern = selectedSeatLayout?.businessColumnsPattern ?? "";
  const firstPattern = selectedSeatLayout?.firstColumnsPattern ?? "";
  const disabledSeatSet = useMemo(() => {
    const arr = selectedSeatLayout?.disabledSeats ?? [];
    return new Set(arr.map((s) => String(s).toUpperCase()));
  }, [selectedSeatLayout?.disabledSeats]);

  useEffect(() => {
    const outer = seatMapOuterRef.current;
    const inner = seatMapInnerRef.current;
    if (!outer || !inner) return;

    const recompute = () => {
      // Prefer the scroll width (natural content width) vs the visible client width.
      const ow = outer.clientWidth;
      const iw = inner.scrollWidth;
      if (!ow || !iw) return;
      const next = Math.min(1, ow / iw);
      setSeatMapScale((prev) => (Math.abs(prev - next) < 0.01 ? prev : next));
    };

    recompute();

    // ResizeObserver keeps it responsive to window/panel size changes.
    const ro = new ResizeObserver(() => recompute());
    ro.observe(outer);
    ro.observe(inner);

    return () => ro.disconnect();
  }, [seatLayoutId, travelClass, occupiedSeats, disabledSeatSet]);

  function cabinForRow(row: number): "first" | "business" | "economy" {
    const rowStart = selectedSeatLayout?.rowStart ?? 1;
    const firstRows = Number(selectedSeatLayout?.firstRows ?? 0) || 0;
    const businessRows = Number(selectedSeatLayout?.businessRows ?? 0) || 0;
    const firstEnd = rowStart + firstRows - 1;
    const bizStart = rowStart + firstRows;
    const bizEnd = bizStart + businessRows - 1;
    // Preferred: explicit ranges
    const fS = selectedSeatLayout?.firstRowStart ?? null;
    const fE = selectedSeatLayout?.firstRowEnd ?? null;
    const bS = selectedSeatLayout?.businessRowStart ?? null;
    const bE = selectedSeatLayout?.businessRowEnd ?? null;
    if (typeof fS === "number" && typeof fE === "number" && row >= fS && row <= fE) return "first";
    if (typeof bS === "number" && typeof bE === "number" && row >= bS && row <= bE) return "business";
    // Back-compat: counts
    if (firstRows > 0 && row >= rowStart && row <= firstEnd) return "first";
    if (businessRows > 0 && row >= bizStart && row <= bizEnd) return "business";
    return "economy";
  }

  function patternForRow(row: number) {
    const cabin = cabinForRow(row);
    if (cabin === "first") return firstPattern || economyPattern;
    if (cabin === "business") return businessPattern || economyPattern;
    return economyPattern;
  }

  const flightRows = useMemo(() => {
    if (!selectedSeatLayout) return [];
    const rr = Array.isArray(selectedSeatLayout.rowRanges) ? selectedSeatLayout.rowRanges : [];
    if (rr.length) {
      const rows: number[] = [];
      rr
        .slice()
        .sort((a, b) => a.start - b.start)
        .forEach((r) => {
          const s = Math.min(r.start, r.end);
          const e = Math.max(r.start, r.end);
          for (let x = s; x <= e; x++) rows.push(x);
        });
      return rows;
    }
    const start = selectedSeatLayout.rowStart ?? 1;
    const count = selectedSeatLayout.rows ?? 1;
    return Array.from({ length: count }, (_, i) => start + i);
  }, [selectedSeatLayout]);

  useEffect(() => {
    fetch("/api/tariffs", { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!ok) return;
        setTariffs(Array.isArray(j.tariffs) ? j.tariffs : []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/seat-layouts", { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!ok) return;
        const list: SeatLayout[] = Array.isArray(j.layouts) ? j.layouts : [];
        setSeatLayouts(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      setPrintHost(document.getElementById("print-host"));
    } catch {
      setPrintHost(null);
    }
  }, []);

  const miatRate = useMemo(() => {
    const code = miatDestinationCode(passenger?.destination);
    if (!code) return null;
    const row = tariffs.find((t) => String(t.code).toUpperCase() === code && (t.active ?? true));
    return row ? Number(row.perKgMnt) : null;
  }, [passenger?.destination, tariffs]);
  const freeBags = travelClass === "business" ? 2 : 1;
  const bagLimitKg = 23;
  const numericBags = useMemo(() => bags.map((s) => Number(String(s).trim())).filter((n) => Number.isFinite(n)), [bags]);
  const miatChargeableKg = useMemo(() => {
    if (!isMiat(passenger?.airline)) return 0;
    // Rule used:
    // - Economy: 1 bag free (up to 23kg), Business: 2 bags free (up to 23kg each)
    // - Over 23kg: charge only the exceeding kg for those free bags
    // - Extra bags beyond free allowance: charge the whole bag kg (estimate)
    let kg = 0;
    numericBags.forEach((w, idx) => {
      if (w <= 0) return;
      if (idx < freeBags) kg += Math.max(0, w - bagLimitKg);
      else kg += w;
    });
    return Math.round(kg * 10) / 10;
  }, [numericBags, freeBags, passenger?.airline]);

  const miatEstimatedFee = useMemo(() => {
    if (!isMiat(passenger?.airline)) return null;
    if (!miatRate) return null;
    return Math.round(miatChargeableKg * miatRate);
  }, [miatChargeableKg, miatRate, passenger?.airline]);

  async function loadFlights() {
    const res = await fetch(`/api/flights?date=${encodeURIComponent(date)}`, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || "Failed to load flights");
    const list: FlightInfo[] = data.flights || [];
    setFlights(list);

    setFlightNumber((prev) => {
      if (prev && list.some((f) => f.flightNumber === prev)) return prev;
      try {
        const saved = sessionStorage.getItem(CHECKIN_FLIGHT_STORAGE_KEY);
        if (saved && list.some((f) => f.flightNumber === saved)) return saved;
      } catch {
        /* private mode */
      }
      return list[0]?.flightNumber ?? "";
    });
  }

  async function loadStats(flt: string) {
    if (!flt) return;
    const res = await fetch(
      `/api/stats/remaining?date=${encodeURIComponent(date)}&flightNumber=${encodeURIComponent(flt)}`,
      { cache: "no-store" }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || "Failed to load stats");
    setStats({ totalBooked: data.totalBooked, remaining: data.remaining });
  }

  useEffect(() => {
    loadFlights().catch((e) => setError(String(e?.message || e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setError(null);
    loadStats(flightNumber).catch((e) => setError(String(e?.message || e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flightNumber]);

  useEffect(() => {
    if (!flightNumber) return;
    fetch(`/api/flights/config?date=${encodeURIComponent(date)}&flightNumber=${encodeURIComponent(flightNumber)}`, {
      cache: "no-store",
    })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!ok) return;
        const id = typeof j.seatLayoutId === "string" ? j.seatLayoutId : "";
        setSeatLayoutId(id);
      })
      .catch(() => {});
  }, [date, flightNumber]);

  useEffect(() => {
    if (!flightNumber) return;
    if (seatLayoutId) return; // already set (from config or manual)
    if (!seatLayouts.length) return;

    const choose = async () => {
      // 1) Prefer passenger airplane (from Excel import)
      const airplaneFromPassenger = String(passenger?.airplane ?? "").trim();

      // 2) Fallback: infer from any booking row for this flight (first row airplane)
      let airplaneFromBookings = "";
      if (!airplaneFromPassenger) {
        try {
          const res = await fetch(
            `/api/bookings?date=${encodeURIComponent(date)}&flightNumber=${encodeURIComponent(flightNumber)}`,
            { cache: "no-store" }
          );
          const j = await res.json().catch(() => ({}));
          const list = (Array.isArray(j?.rows) ? j.rows : Array.isArray(j?.passengers) ? j.passengers : []) as Array<{
            airplane?: unknown;
          }>;
          airplaneFromBookings = String(list?.[0]?.airplane ?? "").trim();
        } catch {
          /* ignore */
        }
      }

      const airplane = airplaneFromPassenger || airplaneFromBookings;
      if (!airplane) return;

      const target = normalizeName(airplane);
      // best match: exact name, else substring match
      const exact = seatLayouts.find((l) => normalizeName(l.name) === target);
      const includes = seatLayouts.find((l) => normalizeName(l.name).includes(target) || target.includes(normalizeName(l.name)));
      const picked = exact ?? includes ?? null;
      if (!picked?._id) return;

      setSeatLayoutId(picked._id);
      await saveSeatLayoutForFlight(picked._id);
    };

    void choose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, flightNumber, seatLayoutId, seatLayouts, passenger?.airplane]);

  useEffect(() => {
    if (!flightNumber) return;
    // Load occupied seats for the current flight (used to mark the grid).
    fetch(`/api/bookings?date=${encodeURIComponent(date)}&flightNumber=${encodeURIComponent(flightNumber)}`, {
      cache: "no-store",
    })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!ok) return;
        // Back-compat: older endpoint shape used { passengers }, current returns { rows }.
        const list: Passenger[] = Array.isArray(j.rows)
          ? j.rows
          : Array.isArray(j.passengers)
            ? j.passengers
            : [];
        const map: Record<string, Passenger> = {};
        list.forEach((p) => {
          const s = String(p.seat ?? "").trim().toUpperCase();
          if (s) map[s] = p;
        });
        setOccupiedSeats(map);
      })
      .catch(() => {});
  }, [date, flightNumber, passenger?._id]);

  async function saveSeatLayoutForFlight(nextId: string) {
    if (!flightNumber || !nextId) return;
    await fetch("/api/flights/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, flightNumber, seatLayoutId: nextId }),
    }).catch(() => {});
  }

  async function refreshSeatLayouts() {
    fetch("/api/seat-layouts", { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!ok) return;
        const list: SeatLayout[] = Array.isArray(j.layouts) ? j.layouts : [];
        setSeatLayouts(list);
      })
      .catch(() => {});
  }

  async function assignSeat(seat: string | null) {
    if (!passenger) return;
    setSeatBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/passengers/${passenger._id}/seat`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seat }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; passenger?: Passenger };
      if (!res.ok) throw new Error(data?.error || "Seat update failed");
      const p: Passenger = data.passenger as Passenger;
      setPassenger(p);
      // Update occupied map immediately.
      setOccupiedSeats((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          if (next[k]?._id === p._id) delete next[k];
        });
        const s = String(p.seat ?? "").trim().toUpperCase();
        if (s) next[s] = p;
        return next;
      });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSeatBusy(false);
    }
  }

  async function searchByCode() {
    setBusy(true);
    setError(null);
    setPassenger(null);
    try {
      const c = code.trim();
      const res = await fetch(`/api/passengers/by-code?code=${encodeURIComponent(c)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Not found");
      const p: Passenger = data.passenger;

      // Auto-detect travel class from booking data (1=Economy, 2=Business)
      const cls = p.travelClass === 2 ? "business" : "economy";
      setTravelClass(cls);
      try {
        sessionStorage.setItem(CHECKIN_MIAT_CLASS_STORAGE_KEY, cls);
      } catch {
        /* ignore */
      }
      // Auto-select passenger's flight after search
      if (p.flightNumber) {
        const flt = String(p.flightNumber);
        setFlightNumber((prev) => (prev === flt ? prev : flt));
        try {
          sessionStorage.setItem(CHECKIN_FLIGHT_STORAGE_KEY, flt);
        } catch {
          /* ignore */
        }
      }
      setPassenger(p);
      const fromArray =
        Array.isArray(p.luggageKg) && p.luggageKg.length > 0
          ? p.luggageKg.map(String)
          : [p.luggage1Kg, p.luggage2Kg].filter((v) => typeof v === "number").map((v) => String(v));
      const defaultCount = cls === "business" ? 2 : 1;
      setBags(fromArray.length ? fromArray : Array.from({ length: defaultCount }, () => ""));
    } catch (e: unknown) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  function toNumberOrNull(s: string) {
    const t = s.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }

  async function saveAllBags() {
    if (!passenger) return;
    const nums = bags.map(toNumberOrNull).filter((v): v is number => typeof v === "number");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/passengers/${passenger._id}/checkin`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ luggageKg: nums }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Save failed");
      setPassenger(data.passenger);
    } catch (e: unknown) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  function setBodyPrintMode(mode: "ticket" | "luggage" | "bundle" | null) {
    try {
      if (!document?.body) return;
      if (!mode) document.body.removeAttribute("data-print-mode");
      else document.body.setAttribute("data-print-mode", mode);
    } catch {
      /* ignore */
    }
  }

  function getPassengerBagWeights(p: Passenger | null): number[] {
    if (!p) return [];
    const arr =
      p.luggageKg && p.luggageKg.length
        ? p.luggageKg
        : [p.luggage1Kg, p.luggage2Kg].filter((v): v is number => typeof v === "number");
    return arr;
  }

  async function doPrint() {
    if (!passenger) return;
    setBusy(true);
    setError(null);
    try {
      // Ensure "printed" status is set once.
      let p = passenger;
      if (!p.printed) {
        const res = await fetch(`/api/passengers/${p._id}/print`, { method: "POST" });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Print failed");
        p = data.passenger;
        setPassenger(p);
        await loadStats(flightNumber);
      }

      // Single print: Page 1 = ticket, Page 2 = luggage tags
      // If there is no luggage, page 2 will be a small "no luggage" block.
      void getPassengerBagWeights(p);
      setPrintMode("ticket");
      setBodyPrintMode("bundle");

      // Clear print mode only after printing finishes (so CSS page breaks apply).
      const cleanup = () => setBodyPrintMode(null);
      try {
        window.addEventListener("afterprint", cleanup, { once: true });
      } catch {
        /* ignore */
      }

      window.print();

      // Fallback cleanup in case afterprint doesn't fire.
      window.setTimeout(() => setBodyPrintMode(null), 1500);
    } catch (e: unknown) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="mx-auto flex min-h-0 min-w-0 w-full max-w-[1680px] flex-1 flex-col overflow-hidden px-2 py-1.5">
        <div className="grid min-h-0 min-w-0 flex-1 grid-cols-1 gap-2 overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(260px,320px)] lg:items-stretch">
          {/* Left: operations */}
          <div className="flex min-h-0 min-w-0 flex-col gap-1 overflow-auto border border-neutral-400 bg-white p-2">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/booking"
                  className="h-7 shrink-0 rounded-sm border border-neutral-500 bg-white px-2 text-xs font-medium leading-7 text-neutral-800 hover:bg-neutral-100"
                >
                  ← Booking
                </Link>
                <h2 className="text-sm font-bold text-neutral-900">Check-in</h2>
              </div>
              <div className="text-right text-xs leading-tight">
                <div className="text-neutral-600">Өнөөдөр (UB)</div>
                <div className="font-semibold text-neutral-900">{date}</div>
              </div>
            </div>

            <div className="grid shrink-0 grid-cols-1 gap-1 sm:grid-cols-12">
              <label className="flex flex-col gap-0.5 sm:col-span-8">
                <span className="text-[11px] font-medium text-neutral-600">Нислэгийн дугаар</span>
                <select
                  value={flightNumber}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFlightNumber(v);
                    try {
                      if (v) sessionStorage.setItem(CHECKIN_FLIGHT_STORAGE_KEY, v);
                    } catch {
                      /* ignore */
                    }
                  }}
                  className={input}
                >
                  {flights.map((f, idx) => (
                    <option
                      key={`${f.flightNumber}|${f.destination}|${f.airline}|${idx}`}
                      value={f.flightNumber}
                    >
                      {f.flightNumber} — {f.destination}
                    </option>
                  ))}
                  {flights.length === 0 ? <option value="">(нислэг олдсонгүй)</option> : null}
                </select>
              </label>
              <div className="flex flex-col gap-0.5 sm:col-span-4">
                <span className="text-[11px] font-medium text-neutral-600">Үлдсэн зорчигч</span>
                <div className="flex h-7 items-center justify-between border border-neutral-400 bg-neutral-100 px-2 text-xs">
                  <span className="text-neutral-700">Нийт: {stats?.totalBooked ?? 0}</span>
                  <span className="font-bold text-neutral-900">{stats?.remaining ?? 0}</span>
                </div>
              </div>
            </div>

            {selectedFlight ? (
              <div className="shrink-0 truncate text-[11px] text-neutral-700">
                <span className="font-semibold">{selectedFlight.airline}</span> —{" "}
                {selectedFlight.destination}
              </div>
            ) : null}

            <div className="flex shrink-0 flex-wrap items-end gap-1 border-t border-neutral-300 pt-1">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-neutral-900">Код (6 орон)</div>
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
                  placeholder="123456"
                  className={`${input} mt-0.5 w-full max-w-[200px] font-mono tracking-widest`}
                />
              </div>
              <button
                disabled={busy || code.trim().length !== 6}
                onClick={searchByCode}
                className={btnPrimary}
              >
                Хайх
              </button>
            </div>

            {error ? (
              <div className="shrink-0 border border-red-400 bg-red-50 px-1.5 py-0.5 text-xs text-red-800">
                {error}
              </div>
            ) : null}

            {passenger ? (
              <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1 overflow-hidden">
                <div className="grid shrink-0 grid-cols-2 gap-x-2 gap-y-0.5 text-xs lg:grid-cols-4">
                  <div className="min-w-0">
                    <div className="text-[11px] text-neutral-600">Зорчигч</div>
                    <div className="truncate font-medium text-neutral-900">
                      {passenger.firstName} {passenger.lastName}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-neutral-600">Код</div>
                    <div className="font-mono text-neutral-900">{passenger.uniqueCode}</div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-neutral-600">Нислэг</div>
                    <div className="truncate font-medium text-neutral-900">
                      {passenger.flightNumber}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-neutral-600">Төлөв</div>
                    <div className="font-medium text-neutral-900">
                      {passenger.printed
                        ? "Хэвлэгдсэн"
                        : passenger.checkedIn
                          ? "Check-in"
                          : "Booking"}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-neutral-600">Суудал</div>
                    <div className="font-mono font-semibold text-neutral-900">{passenger.seat ?? "—"}</div>
                  </div>
                  <div className="col-span-2 min-w-0 lg:col-span-2">
                    <div className="text-[11px] text-neutral-600">Тээвэрлэгч</div>
                    <div className="truncate font-medium text-neutral-900">{passenger.airline}</div>
                  </div>
                  <div className="col-span-2 min-w-0 lg:col-span-2">
                    <div className="text-[11px] text-neutral-600">Чиглэл</div>
                    <div className="truncate font-medium text-neutral-900">{passenger.destination}</div>
                  </div>
                  <div className="col-span-2 min-w-0 lg:col-span-2">
                    <div className="text-[11px] text-neutral-600">Огноо / Цаг</div>
                    <div className="font-medium text-neutral-900">
                      {passenger.date} {passenger.time}
                    </div>
                  </div>
                  <div className="col-span-2 min-w-0 lg:col-span-2">
                    <div className="text-[11px] text-neutral-600">Class</div>
                    <div className="font-medium text-neutral-900">
                      {passenger.travelClass === 2 ? "Business" : "Economy"}
                    </div>
                  </div>
                </div>

                {/* Seat selection */}
                <div className="flex shrink-0 flex-col gap-0.5 border-t border-neutral-300 pt-1">
                  <div className="flex flex-wrap items-center gap-1">
                    <div className="min-w-[220px] flex-1">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-neutral-700">
                        Aircraft / seats
                      </div>
                      <select
                        className={`${input} mt-0.5 h-6 w-full px-1 text-[11px]`}
                        value={seatLayoutId}
                        onChange={async (e) => {
                          const next = e.target.value;
                          setSeatLayoutId(next);
                          await saveSeatLayoutForFlight(next);
                        }}
                      >
                        <option value="">(сонгох)</option>
                        {seatLayouts.map((l) => (
                          <option key={l._id} value={l._id}>
                            {l.name} — {l.rows} rows ({String(l.columnsPattern).toUpperCase()})
                          </option>
                        ))}
                      </select>
                    </div>
                    <Link
                      href="/seat-layouts"
                      className="h-6 shrink-0 rounded-sm border border-neutral-400 bg-white px-1.5 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-100"
                      title="Manage aircraft seat layouts"
                    >
                      Layouts
                    </Link>
                    <button
                      type="button"
                      className="h-6 shrink-0 rounded-sm border border-neutral-400 bg-white px-1.5 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50"
                      disabled={busy || seatBusy}
                      onClick={refreshSeatLayouts}
                    >
                      ↻
                    </button>
                    <button
                      type="button"
                      className="h-6 shrink-0 rounded-sm border border-neutral-400 bg-white px-1.5 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50"
                      disabled={busy || seatBusy || !passenger.seat}
                      onClick={() => assignSeat(null)}
                      title="Clear seat"
                    >
                      Clear
                    </button>
                  </div>

                  {selectedSeatLayout ? (
                    <div
                      ref={seatMapOuterRef}
                      className="w-full max-w-full overflow-x-hidden rounded-sm border border-neutral-300 bg-white p-1 pb-2"
                    >
                      <div className="mb-0.5 flex flex-wrap items-center gap-2 text-[10px] text-neutral-700">
                        <span className="font-semibold uppercase tracking-wide">Cabin</span>
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block h-2.5 w-2.5 rounded-sm border border-neutral-300 bg-violet-100" />
                          First
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block h-2.5 w-2.5 rounded-sm border border-neutral-300 bg-amber-100" />
                          Business
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block h-2.5 w-2.5 rounded-sm border border-neutral-300 bg-white" />
                          Economy
                        </span>
                      </div>
                      <div className="flex w-full justify-center">
                        <div
                          ref={seatMapInnerRef}
                          className="inline-flex w-max justify-center gap-2 whitespace-nowrap"
                          style={{
                            transform: seatMapScale < 1 ? `scale(${seatMapScale})` : undefined,
                            transformOrigin: "top center",
                          }}
                        >
                        {(["first", "business", "economy"] as const)
                          .map((cabin) => ({
                            cabin,
                            rows: flightRows.filter((r) => cabinForRow(r) === cabin),
                            pattern:
                              cabin === "first"
                                ? firstPattern || economyPattern
                                : cabin === "business"
                                  ? businessPattern || economyPattern
                                  : economyPattern,
                          }))
                          .filter((x) => x.rows.length > 0)
                          .map(({ cabin, rows, pattern }) => {
                            const cols = parseColumnsPattern(pattern);
                            const headerBg =
                              cabin === "first"
                                ? "bg-violet-50"
                                : cabin === "business"
                                  ? "bg-amber-50"
                                  : "bg-neutral-50";
                            const title =
                              cabin === "first" ? "FIRST" : cabin === "business" ? "BUSINESS" : "ECONOMY";
                            return (
                              <div key={cabin} className="min-w-fit shrink-0 align-top">
                                <div
                                  className={`mb-0.5 w-fit rounded-sm border border-neutral-300 ${headerBg} px-1.5 py-0.5 text-[10px] font-bold text-neutral-800`}
                                >
                                  {title}
                                </div>
                                {/* Horizontal seat map: each aircraft row is a column */}
                                <div className="flex w-max gap-0.5 text-[9px] whitespace-nowrap">
                                  {rows.map((row) => (
                                    <div
                                      key={`${cabin}-${row}`}
                                      className="flex shrink-0 flex-col items-stretch"
                                    >
                                      <div className="mb-0.5 flex h-3 items-center justify-center rounded-sm border border-neutral-300 bg-neutral-50 px-0.5 text-[7px] font-semibold text-neutral-700 leading-none">
                                        {row}
                                      </div>
                                      {cols.map((col, idx) => {
                                        if (!col)
                                          return (
                                            <div
                                              key={`${cabin}-${row}-aisle-${idx}`}
                                              className="h-2 w-full"
                                            />
                                          );
                                        const seat = `${row}${col}`;
                                        const disabled = disabledSeatSet.has(seat);
                                        const occ = occupiedSeats[seat];
                                        const isMine = occ?._id === passenger._id;
                                        const isSelected = String(passenger.seat ?? "").toUpperCase() === seat;
                                        const taken = !!occ && !isMine;
                                        const label = taken
                                          ? `${seat} — ${occ.firstName} ${occ.lastName}`
                                          : isSelected
                                            ? `${seat} — selected`
                                            : seat;
                                        return (
                                          <button
                                            key={seat}
                                            type="button"
                                            disabled={busy || seatBusy || disabled || taken}
                                            onClick={() => assignSeat(isSelected ? null : seat)}
                                            title={label}
                                            className={[
                                              "mb-0.5 h-3.5 min-w-6 rounded-sm border border-neutral-200 px-0.5 text-center font-mono text-[6px] font-semibold leading-none",
                                              disabled ? "bg-neutral-100 text-neutral-300" : "",
                                              taken ? "bg-red-50 text-red-700" : "",
                                              isSelected ? "bg-emerald-100 text-emerald-900" : "",
                                              !disabled && !taken && !isSelected
                                                ? "bg-white text-neutral-800 hover:bg-neutral-100"
                                                : "",
                                            ].join(" ")}
                                          >
                                            {seat}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-neutral-600">
                      Choose an aircraft seat layout to enable seat selection.
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1 border-t border-neutral-300 pt-1">
                  <span className="text-[11px] font-semibold text-neutral-900">Ачаа (kg)</span>
                  <span className="ml-1 text-[11px] font-medium text-neutral-700">
                    Class: {travelClass === "business" ? "Business (2)" : "Economy (1)"}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setBags((prev) => [...(prev.length ? prev : [""]), ""])}
                    className={btn}
                  >
                    Нэмэх
                  </button>
                  <button type="button" disabled={busy} onClick={saveAllBags} className={btnPrimary}>
                    Хадгалах
                  </button>
                </div>

                {/* Luggage: horizontal grid — fits one viewport band on wide screens */}
                <div className="grid shrink-0 grid-cols-2 gap-1 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8">
                  {bags.map((v, idx) => (
                    <div
                      key={idx}
                      className="flex min-w-0 items-center gap-0.5 rounded-sm border border-neutral-300 bg-neutral-50 px-1 py-0.5"
                    >
                      <span className="w-3 shrink-0 text-center text-[10px] text-neutral-600">
                        {idx + 1}
                      </span>
                      <input
                        value={v}
                        onChange={(e) =>
                          setBags((prev) =>
                            prev.map((x, i) =>
                              i === idx ? e.target.value.replace(/[^\d.]/g, "") : x
                            )
                          )
                        }
                        inputMode="decimal"
                        placeholder="kg"
                        className="h-6 min-w-0 flex-1 rounded-sm border border-neutral-400 px-1 text-xs"
                      />
                      {isMiat(passenger.airline) && Number.isFinite(Number(v)) && Number(v) > bagLimitKg ? (
                        <span className="shrink-0 rounded-sm border border-amber-400 bg-amber-50 px-1 text-[10px] font-semibold text-amber-900">
                          +{Math.round((Number(v) - bagLimitKg) * 10) / 10}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => saveAllBags()}
                        className="h-6 w-6 shrink-0 rounded-sm border border-neutral-400 bg-white text-xs font-bold hover:bg-neutral-100 disabled:opacity-50"
                        title="Хадгалах"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        disabled={busy || bags.length <= 1}
                        onClick={() => setBags((prev) => prev.filter((_, i) => i !== idx))}
                        className="h-6 w-6 shrink-0 rounded-sm border border-neutral-400 bg-white text-xs hover:bg-neutral-100 disabled:opacity-50"
                        title="Устгах"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                {isMiat(passenger.airline) ? (
                  <div className="shrink-0 rounded-sm border border-neutral-300 bg-neutral-50 px-2 py-1 text-[11px] text-neutral-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold">МИАТ дүрэм:</span>{" "}
                        {travelClass === "business" ? "2" : "1"} үнэгүй ачаа (≤ {bagLimitKg}kg),
                        илүү ачаа төлбөртэй.
                      </div>
                      <div className="text-neutral-700">
                        Тариф:{" "}
                        <span className="font-semibold">
                          {miatRate ? `${miatRate.toLocaleString()}₮/kg` : "—"}
                        </span>
                      </div>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-neutral-700">
                        Төлбөр тооцох kg (ойролцоо):{" "}
                        <span className="font-semibold">{miatChargeableKg}</span>
                      </div>
                      <div className="text-neutral-700">
                        Нийт төлбөр (ойролцоо):{" "}
                        <span className="font-bold text-neutral-900">
                          {miatEstimatedFee != null ? `${miatEstimatedFee.toLocaleString()}₮` : "—"}
                        </span>
                      </div>
                    </div>
                    {!miatRate ? (
                      <div className="mt-0.5 text-neutral-600">
                        Жишээ тариф: CN ~5,000₮/kg · KR ~8,000₮/kg · JP ~10,000₮/kg · SG ~15,600₮/kg
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="mt-auto flex shrink-0 flex-wrap items-center gap-2 border-t border-neutral-200 pt-1">
                  <button
                    disabled={busy || !passenger.checkedIn || !String(passenger.seat ?? "").trim()}
                    onClick={() => doPrint()}
                    className={btnPrimary}
                  >
                    {passenger.printed ? "Дахин хэвлэх" : "Хэвлэх"}
                  </button>
                  <span className="text-[10px] text-neutral-600">
                    Хэвлэх: boarded, үлдсэн -1
                  </span>
                </div>
              </div>
            ) : (
              <div className="min-h-0 flex-1" aria-hidden />
            )}
          </div>

          {/* Right: boarding pass preview */}
          <div className="flex min-h-0 min-w-0 flex-col overflow-hidden border border-neutral-400 bg-white p-2">
            <div className="shrink-0 text-sm font-bold text-neutral-900">Boarding pass</div>
            <p className="shrink-0 text-[10px] text-neutral-600">Зөвхөн доорх хэсэг хэвлэгдэнэ.</p>

            <div className="mt-1 flex min-h-0 min-w-0 flex-1 flex-col overflow-auto">
              <div
                className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 border border-neutral-400 bg-white p-2 text-black"
              >
                {/* Preview: Ticket / Boarding Pass */}
                <div className="flex shrink-0 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold tracking-wide">BOARDING PASS</div>
                      <div className="text-[10px] text-neutral-600">Mongolia Airport</div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[10px] text-neutral-600">Code</div>
                      <div className="flex justify-end">
                        <BoardingPassBarcode value={passenger?.uniqueCode} />
                      </div>
                    </div>
                  </div>

                {(() => {
                  const arr =
                    passenger?.luggageKg && passenger.luggageKg.length
                      ? passenger.luggageKg
                      : [passenger?.luggage1Kg, passenger?.luggage2Kg].filter(
                          (v): v is number => typeof v === "number"
                        );

                  return (
                    <div className="grid min-h-0 shrink-0 grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] leading-tight">
                      <div className="min-w-0">
                        <div className="text-neutral-600">Нэр</div>
                        <div className="truncate font-medium">
                          {passenger ? `${passenger.firstName} ${passenger.lastName}` : "-"}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-neutral-600">Нислэг</div>
                        <div className="truncate font-medium">{passenger?.flightNumber ?? "-"}</div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-neutral-600">Суудал</div>
                        <div className="truncate font-mono font-semibold">
                          {String(passenger?.seat ?? "").trim() ? String(passenger?.seat ?? "").toUpperCase() : "-"}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-neutral-600">Class</div>
                        <div className="truncate font-medium">
                          {passenger?.travelClass === 2 ? "Business" : "Economy"}
                        </div>
                      </div>
                      <div className="col-span-2 min-w-0">
                        <div className="text-neutral-600">Тээвэрлэгч</div>
                        <div className="truncate font-medium">{passenger?.airline ?? "-"}</div>
                      </div>
                      <div className="col-span-2 min-w-0">
                        <div className="text-neutral-600">Чиглэл</div>
                        <div className="truncate font-medium">{passenger?.destination ?? "-"}</div>
                      </div>
                      <div className="col-span-2 min-w-0">
                        <div className="text-neutral-600">Огноо / Цаг</div>
                        <div className="font-medium">
                          {passenger ? `${passenger.date} ${passenger.time}` : "-"}
                        </div>
                      </div>
                      <div className="col-span-2 min-w-0">
                        <div className="text-neutral-600">Ачаа</div>
                        {arr.length ? (
                          <div className="mt-0.5 grid grid-cols-2 gap-0.5">
                            {arr.map((kg, i) => (
                              <div
                                key={i}
                                className="flex items-center justify-between border border-neutral-300 bg-neutral-50 px-1 py-px"
                              >
                                <span className="text-neutral-600">Bag {i + 1}</span>
                                <span className="font-semibold text-neutral-900">{kg}kg</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span>-</span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div className="mt-auto shrink-0 border-t border-neutral-300 pt-1 text-[10px] text-neutral-600">
                  Printed: {passenger?.printed ? "YES" : "NO"} | Checked-in:{" "}
                  {passenger?.checkedIn ? "YES" : "NO"}
                </div>
                </div>

                {/* Preview: Luggage Pass / Tags */}
                <div className="flex shrink-0 flex-col gap-2">
                  {(() => {
                    const arr =
                      passenger?.luggageKg && passenger.luggageKg.length
                        ? passenger.luggageKg
                        : [passenger?.luggage1Kg, passenger?.luggage2Kg].filter(
                            (v): v is number => typeof v === "number"
                          );

                    const bagsToPrint = passenger ? (arr.length ? arr : []) : [];
                    if (!passenger) return null;

                    return (
                      <div className="flex flex-col gap-2">
                        {bagsToPrint.length === 0 ? (
                          <div className="rounded-sm border border-neutral-300 bg-neutral-50 p-2 text-[11px] text-neutral-700">
                            LUGGAGE PASS: (ачаагүй)
                          </div>
                        ) : (
                          bagsToPrint.map((kg, idx) => (
                            <div key={idx} className="rounded-sm border border-neutral-700 bg-white p-2">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[12px] font-extrabold tracking-wide">
                                    LUGGAGE PASS
                                  </div>
                                  <div className="mt-0.5 text-[10px] text-neutral-600">
                                    Bag {idx + 1} / {bagsToPrint.length}
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-start gap-2">
                                  <div className="text-right">
                                    <div className="text-[10px] text-neutral-600">Code</div>
                                    <div className="font-mono text-[12px] font-bold tracking-widest">
                                      {passenger.uniqueCode}
                                    </div>
                                  </div>
                                  <PassengerQr value={passenger.uniqueCode} size={74} />
                                </div>
                              </div>

                              <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
                                <div className="min-w-0">
                                  <div className="text-neutral-600">Нэр</div>
                                  <div className="truncate font-semibold">
                                    {passenger.lastName} {passenger.firstName}
                                  </div>
                                </div>
                                <div className="min-w-0">
                                  <div className="text-neutral-600">Нислэг</div>
                                  <div className="truncate font-semibold">{passenger.flightNumber}</div>
                                </div>
                                <div className="min-w-0">
                                  <div className="text-neutral-600">Тээвэрлэгч</div>
                                  <div className="truncate font-semibold">{passenger.airline}</div>
                                </div>
                                <div className="min-w-0">
                                  <div className="text-neutral-600">Чиглэл</div>
                                  <div className="truncate font-semibold">{passenger.destination}</div>
                                </div>
                                <div className="min-w-0">
                                  <div className="text-neutral-600">Огноо / Цаг</div>
                                  <div className="font-semibold">
                                    {passenger.date} {passenger.time}
                                  </div>
                                </div>
                                <div className="min-w-0">
                                  <div className="text-neutral-600">Kg</div>
                                  <div className="text-[14px] font-extrabold">{kg} kg</div>
                                </div>
                              </div>

                              <div className="mt-2 flex items-end justify-between gap-2 border-t border-neutral-300 pt-1">
                                <div className="text-[10px] text-neutral-600">Scan QR → passenger code</div>
                                <div className="shrink-0 font-mono text-[10px] text-neutral-700">
                                  {passenger.uniqueCode}
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            <p className="mt-1 shrink-0 text-[10px] text-neutral-600">Эхлээд зорчигч хайна уу.</p>
          </div>
        </div>
      </div>

      {/* Print-only root (rendered into body) */}
      {printHost
        ? createPortal(
            <div className="print-root hidden bg-white text-black">
              {/* Page 1: Ticket */}
              <div ref={ticketRef} className="print-page border border-neutral-300 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-extrabold tracking-wide">BOARDING PASS</div>
                    <div className="text-[10px] text-neutral-600">Mongolia Airport</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[10px] text-neutral-600">Code</div>
                    <div className="flex justify-end">
                      <BoardingPassBarcode value={passenger?.uniqueCode} />
                    </div>
                  </div>
                </div>

                {passenger ? (
                  (() => {
                    const arr =
                      passenger.luggageKg && passenger.luggageKg.length
                        ? passenger.luggageKg
                        : [passenger.luggage1Kg, passenger.luggage2Kg].filter(
                            (v): v is number => typeof v === "number"
                          );

                    return (
                      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                        <div>
                          <div className="text-neutral-600">Нэр</div>
                          <div className="font-semibold">
                            {passenger.lastName} {passenger.firstName}
                          </div>
                        </div>
                        <div>
                          <div className="text-neutral-600">Нислэг</div>
                          <div className="font-semibold">{passenger.flightNumber}</div>
                        </div>
                        <div>
                          <div className="text-neutral-600">Суудал</div>
                          <div className="font-mono font-bold">
                            {String(passenger.seat ?? "").trim() ? String(passenger.seat ?? "").toUpperCase() : "-"}
                          </div>
                        </div>
                        <div>
                          <div className="text-neutral-600">Class</div>
                          <div className="font-semibold">
                            {passenger.travelClass === 2 ? "Business" : "Economy"}
                          </div>
                        </div>
                        <div>
                          <div className="text-neutral-600">Тээвэрлэгч</div>
                          <div className="font-semibold">{passenger.airline}</div>
                        </div>
                        <div>
                          <div className="text-neutral-600">Чиглэл</div>
                          <div className="font-semibold">{passenger.destination}</div>
                        </div>
                        <div>
                          <div className="text-neutral-600">Огноо / Цаг</div>
                          <div className="font-semibold">
                            {passenger.date} {passenger.time}
                          </div>
                        </div>
                        <div>
                          <div className="text-neutral-600">Ачаа</div>
                          {arr.length ? (
                            <div className="mt-0.5 grid grid-cols-2 gap-1">
                              {arr.map((kg, i) => (
                                <div
                                  key={i}
                                  className="flex items-center justify-between border border-neutral-300 px-1 py-0.5"
                                >
                                  <span className="text-neutral-600">Bag {i + 1}</span>
                                  <span className="font-semibold">{kg}kg</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div>-</div>
                          )}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="mt-3 text-[11px] text-neutral-600">-</div>
                )}
              </div>

              {/* Pages 2..N: Luggage tags (one per page) */}
              <div ref={luggageRef}>
                {(() => {
                  if (!passenger) return null;
                  const arr =
                    passenger.luggageKg && passenger.luggageKg.length
                      ? passenger.luggageKg
                      : [passenger.luggage1Kg, passenger.luggage2Kg].filter(
                          (v): v is number => typeof v === "number"
                        );
                  const bagsToPrint = arr.length ? arr : [];
                  return bagsToPrint.length ? (
                    bagsToPrint.map((kg, idx) => (
                      <div key={idx} className="print-page border border-neutral-300 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[12px] font-extrabold tracking-wide">LUGGAGE PASS</div>
                            <div className="mt-0.5 text-[10px] text-neutral-600">
                              Bag {idx + 1} / {bagsToPrint.length}
                            </div>
                          </div>
                          <div className="flex items-start gap-3">
                            <div className="text-right">
                              <div className="text-[10px] text-neutral-600">Code</div>
                              <div className="font-mono text-[12px] font-bold tracking-widest">
                                {passenger.uniqueCode}
                              </div>
                            </div>
                            <PassengerQr value={passenger.uniqueCode} size={80} />
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                          <div>
                            <div className="text-neutral-600">Нэр</div>
                            <div className="font-semibold">
                              {passenger.lastName} {passenger.firstName}
                            </div>
                          </div>
                          <div>
                            <div className="text-neutral-600">Нислэг</div>
                            <div className="font-semibold">{passenger.flightNumber}</div>
                          </div>
                          <div>
                            <div className="text-neutral-600">Тээвэрлэгч</div>
                            <div className="font-semibold">{passenger.airline}</div>
                          </div>
                          <div>
                            <div className="text-neutral-600">Чиглэл</div>
                            <div className="font-semibold">{passenger.destination}</div>
                          </div>
                          <div>
                            <div className="text-neutral-600">Огноо / Цаг</div>
                            <div className="font-semibold">
                              {passenger.date} {passenger.time}
                            </div>
                          </div>
                          <div>
                            <div className="text-neutral-600">Kg</div>
                            <div className="text-[16px] font-extrabold">{kg} kg</div>
                          </div>
                        </div>

                        <div className="mt-4 border-t border-neutral-300 pt-1 text-[10px] text-neutral-600">
                          Scan QR → passenger code:{" "}
                          <span className="font-mono">{passenger.uniqueCode}</span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="print-page border border-neutral-300 p-4 text-[11px] text-neutral-700">
                      LUGGAGE PASS: (ачаагүй)
                    </div>
                  );
                })()}
              </div>
            </div>,
            printHost
          )
        : null}
    </div>
  );
}
