"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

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

const input =
  "h-7 rounded-sm border border-neutral-300 bg-white px-2 text-[11px] text-neutral-900 shadow-[inset_0_1px_0_rgba(0,0,0,0.03)] focus:border-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-200";
const btn =
  "h-7 shrink-0 rounded-sm border border-neutral-300 bg-white px-2 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50";
const btnPrimary =
  "h-7 shrink-0 rounded-sm border border-neutral-800 bg-neutral-900 px-2.5 text-[11px] font-semibold text-white hover:bg-black disabled:opacity-50";
const btnDanger =
  "h-7 shrink-0 rounded-sm border border-red-600 bg-white px-2 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50";
const mono = "font-mono text-[10px]";

type Preset = { id: string; label: string; rows: number; rowStart: number; segments: string[] };
const PRESETS: Preset[] = [
  { id: "A320", label: "A320 / A321 (ABC-DEF)", rows: 30, rowStart: 1, segments: ["ABC", "DEF"] },
  { id: "B737", label: "B737 (ABC-DEF)", rows: 31, rowStart: 1, segments: ["ABC", "DEF"] },
  { id: "ATR72", label: "ATR72 (AB-CD)", rows: 18, rowStart: 1, segments: ["AB", "CD"] },
  { id: "E190", label: "E190 (AB-CD)", rows: 28, rowStart: 1, segments: ["AB", "CD"] },
  { id: "WIDE_2_4_2", label: "Widebody (AB-CD-EFGH)", rows: 45, rowStart: 1, segments: ["AB", "CD", "EFGH"] },
];

function normalizeLetters(v: string) {
  const s = String(v ?? "").toUpperCase().replace(/[^A-Z]/g, "");
  // de-dupe while preserving order
  const seen = new Set<string>();
  const out: string[] = [];
  for (const ch of s) {
    if (seen.has(ch)) continue;
    seen.add(ch);
    out.push(ch);
  }
  return out.join("");
}

function segmentsToPattern(segments: string[]) {
  const clean = segments.map(normalizeLetters).filter((x) => x.length > 0);
  return clean.join("-");
}

function parseColumnsPattern(pattern: string): Array<string | null> {
  const p = String(pattern ?? "").toUpperCase().replace(/\s+/g, "");
  const out: Array<string | null> = [];
  for (const ch of p) {
    if (ch === "-") out.push(null);
    else if (/[A-Z]/.test(ch)) out.push(ch);
  }
  return out.length ? out : ["A", "B", "C", null, "D", "E", "F"];
}

export default function SeatLayoutsPage() {
  const [layouts, setLayouts] = useState<SeatLayout[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const selected = useMemo(
    () => layouts.find((l) => l._id === selectedId) ?? null,
    [layouts, selectedId]
  );

  const [form, setForm] = useState<{
    name: string;
    rowStart: string;
    rowEnd: string;
    rowRanges: string;
    firstRowStart: string;
    firstRowEnd: string;
    businessRowStart: string;
    businessRowEnd: string;
    notes: string;
  }>({
    name: "",
    rowStart: "1",
    rowEnd: "30",
    rowRanges: "",
    firstRowStart: "",
    firstRowEnd: "",
    businessRowStart: "",
    businessRowEnd: "",
    notes: "",
  });

  const [presetId, setPresetId] = useState<string>("");
  const [economySegments, setEconomySegments] = useState<string[]>(["ABC", "DEF"]);
  const [businessSegments, setBusinessSegments] = useState<string[]>(["AB", "DE"]);
  const [firstSegments, setFirstSegments] = useState<string[]>(["A", "D"]);
  const [disabledSet, setDisabledSet] = useState<Set<string>>(() => new Set());
  const [showAllRows, setShowAllRows] = useState<boolean>(true);
  const previewWrapRef = useRef<HTMLDivElement | null>(null);
  const previewInnerRef = useRef<HTMLDivElement | null>(null);
  const [previewScale, setPreviewScale] = useState(1);
  const [rowMapDraft, setRowMapDraft] = useState<{ from: string; to: string }>({ from: "", to: "" });
  const [rowMap, setRowMap] = useState<Array<{ from: number; to: number }>>([]);

  const economyPattern = useMemo(() => segmentsToPattern(economySegments), [economySegments]);
  const businessPattern = useMemo(() => segmentsToPattern(businessSegments), [businessSegments]);
  const firstPattern = useMemo(() => segmentsToPattern(firstSegments), [firstSegments]);

  async function load() {
    setError(null);
    const res = await fetch("/api/seat-layouts", { cache: "no-store" });
    const data = (await res.json().catch(() => ({}))) as { layouts?: SeatLayout[]; error?: string };
    if (!res.ok) throw new Error(data?.error || "Failed to load seat layouts");
    const list = Array.isArray(data.layouts) ? data.layouts : [];
    setLayouts(list);
    setSelectedId((prev) => (prev && list.some((x) => x._id === prev) ? prev : list[0]?._id ?? ""));
  }

  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    if (!selected) return;
    const rs = Number(selected.rowStart ?? 1) || 1;
    const cnt = Number(selected.rows ?? 1) || 1;
    const re = rs + cnt - 1;
    setForm({
      name: selected.name ?? "",
      rowStart: String(rs),
      rowEnd: String(re),
      rowRanges:
        Array.isArray(selected.rowRanges) && selected.rowRanges.length
          ? selected.rowRanges.map((r) => `${r.start}-${r.end}`).join(",")
          : "",
      firstRowStart: selected.firstRowStart ? String(selected.firstRowStart) : "",
      firstRowEnd: selected.firstRowEnd ? String(selected.firstRowEnd) : "",
      businessRowStart: selected.businessRowStart ? String(selected.businessRowStart) : "",
      businessRowEnd: selected.businessRowEnd ? String(selected.businessRowEnd) : "",
      notes: selected.notes ?? "",
    });
    setEconomySegments(String(selected.columnsPattern ?? "ABC-DEF").split("-").filter(Boolean));
    setBusinessSegments(String(selected.businessColumnsPattern ?? "").split("-").filter(Boolean));
    setFirstSegments(String(selected.firstColumnsPattern ?? "").split("-").filter(Boolean));
    setDisabledSet(new Set((selected.disabledSeats ?? []).map((s) => String(s).toUpperCase())));
    setPresetId("");
  }, [selected]); // keep form in sync with selection

  useEffect(() => {
    if (!presetId) return;
    const p = PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setEconomySegments(p.segments);
    setForm((prev) => ({
      ...prev,
      rowStart: prev.rowStart ? prev.rowStart : String(p.rowStart),
      rowEnd: prev.rowEnd ? prev.rowEnd : String(p.rowStart + p.rows - 1),
    }));
  }, [presetId]);

  const rowStartNum = Math.max(1, Number(form.rowStart || 1) || 1);
  const rowEndNum = Math.max(rowStartNum, Number(form.rowEnd || rowStartNum) || rowStartNum);
  const rowsNum = Math.max(1, rowEndNum - rowStartNum + 1);

  function parseRowRangesText(text: string): Array<{ start: number; end: number }> {
    const raw = String(text ?? "").trim();
    if (!raw) return [];
    const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
    const out: Array<{ start: number; end: number }> = [];
    for (const p of parts) {
      const m = p.match(/^(\d{1,3})\s*-\s*(\d{1,3})$/);
      if (!m) continue;
      const s = Number(m[1]);
      const e = Number(m[2]);
      if (!Number.isFinite(s) || !Number.isFinite(e)) continue;
      if (s <= 0 || e <= 0) continue;
      out.push({ start: Math.min(s, e), end: Math.max(s, e) });
    }
    out.sort((a, b) => a.start - b.start);
    const merged: Array<{ start: number; end: number }> = [];
    for (const r of out) {
      const last = merged[merged.length - 1];
      if (!last || r.start > last.end + 1) merged.push({ ...r });
      else last.end = Math.max(last.end, r.end);
    }
    return merged;
  }

  function applyRowMapping(pairs: Array<{ from: number; to: number }>) {
    const mapping = new Map<number, number>();
    for (const p of pairs) mapping.set(p.from, p.to);

    const currentRanges = parseRowRangesText(form.rowRanges);
    const baseRanges = currentRanges.length ? currentRanges : [{ start: rowStartNum, end: rowEndNum }];
    const baseRows: number[] = [];
    for (const r of baseRanges) for (let x = r.start; x <= r.end; x++) baseRows.push(x);

    const mappedRows = baseRows.map((r) => mapping.get(r) ?? r);
    mappedRows.sort((a, b) => a - b);
    const merged: Array<{ start: number; end: number }> = [];
    for (const row of mappedRows) {
      const last = merged[merged.length - 1];
      if (!last || row > last.end + 1) merged.push({ start: row, end: row });
      else last.end = row;
    }

    const mapSeat = (seat: string) => {
      const m = String(seat).toUpperCase().match(/^(\d{1,3})([A-Z]+)$/);
      if (!m) return String(seat).toUpperCase();
      const row = Number(m[1]);
      const col = m[2];
      if (!Number.isFinite(row)) return String(seat).toUpperCase();
      const newRow = mapping.get(row) ?? row;
      return `${newRow}${col}`;
    };

    const mapRowField = (v: string) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return v;
      const mapped = mapping.get(n);
      return typeof mapped === "number" ? String(mapped) : v;
    };

    setForm((p) => ({
      ...p,
      rowRanges: merged.map((r) => `${r.start}-${r.end}`).join(","),
      firstRowStart: p.firstRowStart ? mapRowField(p.firstRowStart) : p.firstRowStart,
      firstRowEnd: p.firstRowEnd ? mapRowField(p.firstRowEnd) : p.firstRowEnd,
      businessRowStart: p.businessRowStart ? mapRowField(p.businessRowStart) : p.businessRowStart,
      businessRowEnd: p.businessRowEnd ? mapRowField(p.businessRowEnd) : p.businessRowEnd,
    }));
    setDisabledSet((prev) => new Set(Array.from(prev.values()).map(mapSeat)));
  }

  const effectiveRowRanges = useMemo(() => {
    const rr = parseRowRangesText(form.rowRanges);
    return rr.length ? rr : [{ start: rowStartNum, end: rowEndNum }];
  }, [form.rowRanges, rowStartNum, rowEndNum]);

  const allRows = useMemo(() => {
    const rows: number[] = [];
    effectiveRowRanges.forEach((r) => {
      for (let x = r.start; x <= r.end; x++) rows.push(x);
    });
    return rows;
  }, [effectiveRowRanges]);

  const firstStartNum = form.firstRowStart ? Number(form.firstRowStart) : null;
  const firstEndNum = form.firstRowEnd ? Number(form.firstRowEnd) : null;
  const bizStartNum = form.businessRowStart ? Number(form.businessRowStart) : null;
  const bizEndNum = form.businessRowEnd ? Number(form.businessRowEnd) : null;
  const previewRows = showAllRows ? allRows.length : 16;
  const previewList = useMemo(() => {
    if (showAllRows) return allRows;
    return allRows.slice(0, 16);
  }, [allRows, showAllRows]);

  useEffect(() => {
    // When row range changes, scroll preview to the top so it starts at Row start.
    try {
      previewWrapRef.current?.scrollTo({ top: 0 });
    } catch {
      // ignore
    }
  }, [rowStartNum, rowEndNum, economyPattern, businessPattern, firstPattern]);

  useEffect(() => {
    const outer = previewWrapRef.current;
    const inner = previewInnerRef.current;
    if (!outer || !inner) return;

    const recompute = () => {
      const ow = outer.clientWidth;
      const iw = inner.scrollWidth;
      if (!ow || !iw) return;
      const next = Math.min(1, ow / iw);
      setPreviewScale((prev) => (Math.abs(prev - next) < 0.01 ? prev : next));
    };

    recompute();
    const ro = new ResizeObserver(() => recompute());
    ro.observe(outer);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [showAllRows, rowStartNum, rowEndNum, economyPattern, businessPattern, firstPattern, form.rowRanges]);

  useEffect(() => {
    // If the seat pattern/range changes, drop disabled seats that no longer exist.
    const valid = new Set<string>();
    for (let row = rowStartNum; row <= rowEndNum; row++) {
      const cabin = cabinForRow(row);
      const pat = patternForCabin(cabin);
      const cols = parseColumnsPattern(pat);
      for (const c of cols) {
        if (!c) continue;
        valid.add(`${row}${c}`);
      }
    }
    setDisabledSet((prev) => {
      let changed = false;
      const next = new Set<string>();
      prev.forEach((s) => {
        const seat = String(s).toUpperCase();
        if (!valid.has(seat)) {
          changed = true;
          return;
        }
        next.add(seat);
      });
      return changed ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowStartNum, rowEndNum, economyPattern, businessPattern, firstPattern, form.firstRowStart, form.firstRowEnd, form.businessRowStart, form.businessRowEnd]);

  function patternForCabin(cabin: "first" | "business" | "economy") {
    if (cabin === "first") return firstPattern || economyPattern;
    if (cabin === "business") return businessPattern || economyPattern;
    return economyPattern;
  }

  function cabinForRow(row: number): "first" | "business" | "economy" {
    const first = normalizeCabinRange(firstStartNum, firstEndNum);
    const biz = normalizeCabinRange(bizStartNum, bizEndNum);
    if (first && row >= first.start && row <= first.end) return "first";
    if (biz && row >= biz.start && row <= biz.end) return "business";
    return "economy";
  }

  /**
   * Accepts either:
   * - Absolute row numbers (e.g. 31–38), or
   * - Relative row numbers within the layout (e.g. 1–8), which map to rowStart.. rowStart+N-1
   */
  function normalizeCabinRange(start: number | null, end: number | null): { start: number; end: number } | null {
    if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
    const s = start as number;
    const e = end as number;
    if (s <= 0 || e <= 0) return null;
    if (e < s) return null;

    // If explicit rowRanges are provided (non-contiguous layouts), we treat cabin ranges as absolute.
    // Otherwise, allow relative entry (1..N) mapping onto rowStart.. rowStart+N-1.
    if (!form.rowRanges.trim()) {
      // Disambiguation:
      // - If the user typed values that fit the actual row numbers (rowStart..rowEnd), treat as absolute.
      // - Else if the user typed 1..N, treat as relative.
      const fitsAbsolute = s >= rowStartNum && e <= rowEndNum;
      if (!fitsAbsolute && s >= 1 && e <= rowsNum) return { start: rowStartNum + s - 1, end: rowStartNum + e - 1 };
    }
    return { start: s, end: e };
  }

  async function createLayout() {
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const name = String(form.name).trim();
      const rowStart = Number(form.rowStart);
      const rowEnd = Number(form.rowEnd);
      if (!name) throw new Error("Name is required.");
      if (!Number.isFinite(rowStart) || rowStart <= 0) throw new Error("Row start must be a positive number.");
      if (!Number.isFinite(rowEnd) || rowEnd < rowStart) throw new Error("Row end must be >= row start.");
      if (!economyPattern) throw new Error("Economy pattern is required (e.g. ABC-DEF).");

      const firstAbs = normalizeCabinRange(
        form.firstRowStart ? Number(form.firstRowStart) : null,
        form.firstRowEnd ? Number(form.firstRowEnd) : null
      );
      const bizAbs = normalizeCabinRange(
        form.businessRowStart ? Number(form.businessRowStart) : null,
        form.businessRowEnd ? Number(form.businessRowEnd) : null
      );

      const rowsCount = Math.floor(rowEnd - rowStart + 1);
      const rowRanges = parseRowRangesText(form.rowRanges);
      const body: Record<string, unknown> = {
        name,
        rows: rowsCount,
        rowStart: Math.floor(rowStart),
        columnsPattern: economyPattern,
        rowRanges,
        firstRowStart: firstAbs?.start ?? null,
        firstRowEnd: firstAbs?.end ?? null,
        businessRowStart: bizAbs?.start ?? null,
        businessRowEnd: bizAbs?.end ?? null,
        disabledSeats: Array.from(disabledSet.values()).sort(),
        notes: String(form.notes ?? ""),
      };
      if (String(businessPattern ?? "").trim()) body.businessColumnsPattern = businessPattern;
      if (String(firstPattern ?? "").trim()) body.firstColumnsPattern = firstPattern;

      const res = await fetch("/api/seat-layouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { layout?: SeatLayout; error?: string };
      if (!res.ok) throw new Error(data?.error || "Failed to create layout.");
      await load();
      if (data.layout?._id) setSelectedId(data.layout._id);
      setOkMsg("Layout created.");
    } finally {
      setBusy(false);
    }
  }

  async function saveLayout() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const rowStart = Number(form.rowStart);
      const rowEnd = Number(form.rowEnd);
      if (!Number.isFinite(rowStart) || rowStart <= 0) throw new Error("Row start must be a positive number.");
      if (!Number.isFinite(rowEnd) || rowEnd < rowStart) throw new Error("Row end must be >= row start.");
      const rowsCount = Math.floor(rowEnd - rowStart + 1);
      const rowRanges = parseRowRangesText(form.rowRanges);

      const firstAbs = normalizeCabinRange(
        form.firstRowStart ? Number(form.firstRowStart) : null,
        form.firstRowEnd ? Number(form.firstRowEnd) : null
      );
      const bizAbs = normalizeCabinRange(
        form.businessRowStart ? Number(form.businessRowStart) : null,
        form.businessRowEnd ? Number(form.businessRowEnd) : null
      );

      const res = await fetch(`/api/seat-layouts/${encodeURIComponent(selected._id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.name).trim(),
          rows: rowsCount,
          rowStart: Math.floor(rowStart),
          columnsPattern: economyPattern,
          ...(String(businessPattern ?? "").trim() ? { businessColumnsPattern: businessPattern } : {}),
          ...(String(firstPattern ?? "").trim() ? { firstColumnsPattern: firstPattern } : {}),
          rowRanges,
          firstRowStart: firstAbs?.start ?? null,
          firstRowEnd: firstAbs?.end ?? null,
          businessRowStart: bizAbs?.start ?? null,
          businessRowEnd: bizAbs?.end ?? null,
          disabledSeats: Array.from(disabledSet.values()).sort(),
          notes: String(form.notes ?? ""),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { layout?: SeatLayout; error?: string };
      if (!res.ok) throw new Error(data?.error || "Failed to save layout.");
      await load();
      setOkMsg("Saved.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteLayout() {
    if (!selected) return;
    const confirmText = window.prompt(`Type the layout name to delete:\n\n${selected.name}`);
    if (String(confirmText ?? "").trim() !== String(selected.name ?? "").trim()) return;
    setBusy(true);
    setError(null);
    setOkMsg(null);
    try {
      const res = await fetch(`/api/seat-layouts/${encodeURIComponent(selected._id)}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data?.error || "Failed to delete layout.");
      await load();
      setOkMsg("Deleted.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto bg-[var(--background)]">
      <div className="mx-auto flex w-full max-w-[1520px] flex-1 flex-col gap-2 px-2 py-2">
        <div className="sticky top-0 z-20 -mx-2 border-b border-neutral-200 bg-white/85 px-2 py-2 backdrop-blur">
          <div>
            <div className="text-[13px] font-bold tracking-tight text-neutral-900">Aircraft seat layouts</div>
            <div className="text-[11px] text-neutral-600">
              Create and manage multiple aircraft configurations. Then select one during Check-in.
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1">
            <Link href="/checkin" className={btn} title="Back to Check-in">
              ← Check-in
            </Link>
            <button
              className={btn}
              type="button"
              disabled={busy}
              onClick={() => load().catch((e) => setError(String(e)))}
            >
              Refresh
            </button>
            <div className="ml-auto text-[11px] text-neutral-600">
              Total: <span className="font-semibold text-neutral-900">{layouts.length}</span>
            </div>
          </div>
        </div>

        {error ? (
          <div className="rounded-sm border border-red-300 bg-red-50 px-2 py-1.5 text-[11px] font-semibold text-red-900">
            {error}
          </div>
        ) : null}
        {okMsg ? (
          <div className="rounded-sm border border-emerald-300 bg-emerald-50 px-2 py-1.5 text-[11px] font-semibold text-emerald-900">
            {okMsg}
          </div>
        ) : null}

        <div className="grid gap-2 lg:grid-cols-2">
          <div className="rounded-sm border border-neutral-200 bg-white">
            <div className="flex items-end justify-between gap-2 border-b border-neutral-200 px-2 py-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-neutral-800">Layouts</div>
              <div className="text-[11px] text-neutral-600">Select one to edit</div>
            </div>
            <div className="max-h-[70vh] overflow-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="sticky top-0 bg-neutral-50 text-[10px] font-bold uppercase tracking-wide text-neutral-600">
                    <th className="border-b border-neutral-200 px-2 py-1 text-left">Name</th>
                    <th className="border-b border-neutral-200 px-2 py-1 text-left">Rows</th>
                    <th className="border-b border-neutral-200 px-2 py-1 text-left">Pattern</th>
                    <th className="border-b border-neutral-200 px-2 py-1 text-left"> </th>
                  </tr>
                </thead>
                <tbody>
                  {layouts.map((l) => {
                    const active = l._id === selectedId;
                    return (
                      <tr
                        key={l._id}
                        className={[
                          active ? "bg-amber-50" : "bg-white",
                          "border-b border-neutral-100 hover:bg-neutral-50",
                        ].join(" ")}
                      >
                        <td className="px-2 py-1">
                          <button
                            type="button"
                            className="text-left font-semibold text-neutral-900 hover:underline"
                            onClick={() => setSelectedId(l._id)}
                          >
                            {l.name}
                          </button>
                        </td>
                        <td className="px-2 py-1 text-neutral-800">{l.rows}</td>
                        <td className={`px-2 py-1 text-neutral-800 ${mono}`}>{l.columnsPattern}</td>
                        <td className="px-2 py-1 text-right">
                          <button type="button" className={btn} onClick={() => setSelectedId(l._id)} disabled={busy}>
                            Open
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {layouts.length === 0 ? (
                    <tr>
                      <td className="px-2 py-3 text-neutral-600" colSpan={4}>
                        No layouts yet. Create one on the right.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-sm border border-neutral-200 bg-white">
            <div className="flex items-end justify-between gap-2 border-b border-neutral-200 px-2 py-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-neutral-800">
                {selected ? "Edit layout" : "Create layout"}
              </div>
              <div className="text-[10px] text-neutral-600">
                Economy: <span className={mono}>{economyPattern || "—"}</span>
                {businessPattern ? (
                  <>
                    {" "}
                    · Business: <span className={mono}>{businessPattern}</span>
                  </>
                ) : null}
                {firstPattern ? (
                  <>
                    {" "}
                    · First: <span className={mono}>{firstPattern}</span>
                  </>
                ) : null}
                {" "}
                · Disabled:{" "}
                <span className={mono}>{disabledSet.size}</span>
              </div>
            </div>

            <div className="px-2 py-2">
            <div className="flex flex-wrap items-end gap-2 rounded-sm border border-neutral-200 bg-neutral-50 px-2 py-2">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Preset</span>
                <select className={input} value={presetId} onChange={(e) => setPresetId(e.target.value)}>
                  <option value="">(choose)</option>
                  {PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-1 flex-col gap-2">
                <div className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Economy pattern</div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] text-neutral-600">Left</span>
                    <input
                      className={`${input} ${mono} w-[110px]`}
                      placeholder="ABC"
                      value={economySegments[0] ?? ""}
                      onChange={(e) =>
                        setEconomySegments((prev) => [e.target.value, prev[1] ?? "", prev[2] ?? ""].filter((_, i) => i < 3))
                      }
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] text-neutral-600">Middle</span>
                    <input
                      className={`${input} ${mono} w-[140px]`}
                      placeholder="CD"
                      value={economySegments[1] ?? ""}
                      onChange={(e) =>
                        setEconomySegments((prev) => {
                          const next = [...prev];
                          next[1] = e.target.value;
                          return next;
                        })
                      }
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] text-neutral-600">Right</span>
                    <input
                      className={`${input} ${mono} w-[140px]`}
                      placeholder="DEF"
                      value={economySegments[2] ?? ""}
                      onChange={(e) =>
                        setEconomySegments((prev) => {
                          const next = [...prev];
                          next[2] = e.target.value;
                          return next;
                        })
                      }
                    />
                  </label>
                </div>

                <div className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Business pattern (optional)</div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] text-neutral-600">Left</span>
                    <input
                      className={`${input} ${mono} w-[110px]`}
                      placeholder="AB"
                      value={businessSegments[0] ?? ""}
                      onChange={(e) =>
                        setBusinessSegments((prev) => [e.target.value, prev[1] ?? ""].filter((_, i) => i < 2))
                      }
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] text-neutral-600">Right</span>
                    <input
                      className={`${input} ${mono} w-[140px]`}
                      placeholder="DE"
                      value={businessSegments[1] ?? ""}
                      onChange={(e) =>
                        setBusinessSegments((prev) => {
                          const next = [...prev];
                          next[1] = e.target.value;
                          return next;
                        })
                      }
                    />
                  </label>
                  <button type="button" className={btn} disabled={busy} onClick={() => setBusinessSegments([])} title="Use economy pattern for business">
                    Clear
                  </button>
                </div>

                <div className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">First pattern (optional)</div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] text-neutral-600">Left</span>
                    <input
                      className={`${input} ${mono} w-[110px]`}
                      placeholder="A"
                      value={firstSegments[0] ?? ""}
                      onChange={(e) =>
                        setFirstSegments((prev) => [e.target.value, prev[1] ?? ""].filter((_, i) => i < 2))
                      }
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] text-neutral-600">Right</span>
                    <input
                      className={`${input} ${mono} w-[140px]`}
                      placeholder="D"
                      value={firstSegments[1] ?? ""}
                      onChange={(e) =>
                        setFirstSegments((prev) => {
                          const next = [...prev];
                          next[1] = e.target.value;
                          return next;
                        })
                      }
                    />
                  </label>
                  <button type="button" className={btn} disabled={busy} onClick={() => setFirstSegments([])} title="Use economy pattern for first">
                    Clear
                  </button>
                </div>
              </div>
              <button
                type="button"
                className={btn}
                disabled={busy}
                onClick={() => {
                  // normalize into 2-3 segments, removing empties in the middle
                  const norm = (arr: string[]) => {
                    const s0 = normalizeLetters(arr[0] ?? "");
                    const s1 = normalizeLetters(arr[1] ?? "");
                    const s2 = normalizeLetters(arr[2] ?? "");
                    const packed = [s0, s1, s2].filter(Boolean);
                    return packed;
                  };
                  const e = norm(economySegments);
                  setEconomySegments(e.length ? e : ["ABC", "DEF"]);
                  const b = norm(businessSegments);
                  setBusinessSegments(b.filter(Boolean));
                  const f = norm(firstSegments);
                  setFirstSegments(f.filter(Boolean));
                }}
                title="Clean letters (A-Z only) and remove duplicates"
              >
                Clean
              </button>
            </div>

            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Name</span>
                <input className={input} value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Row start</span>
                <input
                  className={`${input} ${mono}`}
                  inputMode="numeric"
                  value={form.rowStart}
                  onChange={(e) => setForm((p) => ({ ...p, rowStart: e.target.value.replace(/[^\d]/g, "") }))}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Row end</span>
                <input
                  className={`${input} ${mono}`}
                  inputMode="numeric"
                  value={form.rowEnd}
                  onChange={(e) => setForm((p) => ({ ...p, rowEnd: e.target.value.replace(/[^\d]/g, "") }))}
                />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Row ranges (optional)</span>
                <input
                  className={`${input} ${mono}`}
                  placeholder="e.g. 1-8,31-61"
                  value={form.rowRanges}
                  onChange={(e) => setForm((p) => ({ ...p, rowRanges: e.target.value.replace(/[^\d,\-\s]/g, "") }))}
                />
                <span className="text-[10px] text-neutral-600">
                  Use this if your aircraft has non-contiguous row numbers (e.g. Business 1–8 and Economy 31–61).
                </span>
                <div className="mt-1 flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-end gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Row mapping (one by one)</span>
                    <input
                      className={`${input} ${mono} w-[90px]`}
                      inputMode="numeric"
                      placeholder="from"
                      value={rowMapDraft.from}
                      onChange={(e) => setRowMapDraft((p) => ({ ...p, from: e.target.value.replace(/[^\d]/g, "") }))}
                      title="Old row number (e.g. 23)"
                    />
                    <span className="pb-1 text-[11px] text-neutral-500">→</span>
                    <input
                      className={`${input} ${mono} w-[90px]`}
                      inputMode="numeric"
                      placeholder="to"
                      value={rowMapDraft.to}
                      onChange={(e) => setRowMapDraft((p) => ({ ...p, to: e.target.value.replace(/[^\d]/g, "") }))}
                      title="New row number (e.g. 11)"
                    />
                    <button
                      type="button"
                      className={btn}
                      disabled={busy || !rowMapDraft.from || !rowMapDraft.to}
                      onClick={() => {
                        const from = Number(rowMapDraft.from);
                        const to = Number(rowMapDraft.to);
                        if (!Number.isFinite(from) || !Number.isFinite(to) || from <= 0 || to <= 0) return;
                        setRowMap((prev) => {
                          const next = prev.filter((p) => p.from !== from);
                          next.push({ from, to });
                          next.sort((a, b) => a.from - b.from);
                          return next;
                        });
                        setRowMapDraft({ from: "", to: "" });
                      }}
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      className={btn}
                      disabled={busy || rowMap.length === 0}
                      onClick={() => applyRowMapping(rowMap)}
                      title="Apply mapping to row ranges, cabin ranges, and disabled seats"
                    >
                      Apply mapping
                    </button>
                    <button
                      type="button"
                      className={btn}
                      disabled={busy || rowMap.length === 0}
                      onClick={() => setRowMap([])}
                    >
                      Clear
                    </button>
                  </div>
                  {rowMap.length ? (
                    <div className="flex flex-wrap gap-1">
                      {rowMap.map((p) => (
                        <button
                          key={`${p.from}-${p.to}`}
                          type="button"
                          className="rounded-sm border border-neutral-200 bg-white px-1.5 py-0.5 text-[10px] text-neutral-800 hover:bg-neutral-50"
                          title="Remove mapping"
                          onClick={() => setRowMap((prev) => prev.filter((x) => x.from !== p.from))}
                        >
                          <span className={mono}>{p.from}</span>→<span className={mono}>{p.to}</span> ×
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[10px] text-neutral-500">
                      Example: add 23→11 and 24→12 to make 23D become 11D (and 24D become 12D).
                    </div>
                  )}
                </div>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">First start</span>
                <input
                  className={`${input} ${mono}`}
                  inputMode="numeric"
                  placeholder="e.g. 31 (or 1)"
                  value={form.firstRowStart}
                  onChange={(e) => setForm((p) => ({ ...p, firstRowStart: e.target.value.replace(/[^\d]/g, "") }))}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">First end</span>
                <input
                  className={`${input} ${mono}`}
                  inputMode="numeric"
                  placeholder="e.g. 34 (or 4)"
                  value={form.firstRowEnd}
                  onChange={(e) => setForm((p) => ({ ...p, firstRowEnd: e.target.value.replace(/[^\d]/g, "") }))}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Business start</span>
                <input
                  className={`${input} ${mono}`}
                  inputMode="numeric"
                  placeholder="e.g. 35 (or 1)"
                  value={form.businessRowStart}
                  onChange={(e) => setForm((p) => ({ ...p, businessRowStart: e.target.value.replace(/[^\d]/g, "") }))}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Business end</span>
                <input
                  className={`${input} ${mono}`}
                  inputMode="numeric"
                  placeholder="e.g. 42 (or 8)"
                  value={form.businessRowEnd}
                  onChange={(e) => setForm((p) => ({ ...p, businessRowEnd: e.target.value.replace(/[^\d]/g, "") }))}
                />
              </label>
              <div className="sm:col-span-2">
                <div className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Preview (tap to disable/enable)</div>
                <div
                  ref={previewWrapRef}
                  className="mt-1 overflow-x-hidden overflow-y-visible rounded-sm border border-neutral-200 bg-white p-1"
                >
                  <div
                    ref={previewInnerRef}
                    className="grid w-max min-w-full gap-0.5"
                    style={{
                      transform: previewScale < 1 ? `scale(${previewScale})` : undefined,
                      transformOrigin: "top left",
                    }}
                  >
                    {previewList.map((row) => {
                      const cabin = cabinForRow(row);
                      const pat = patternForCabin(cabin);
                      const cols = parseColumnsPattern(pat);
                      const cabinBadge =
                        cabin === "first"
                          ? "border-violet-300 bg-violet-50 text-violet-900"
                          : cabin === "business"
                            ? "border-amber-300 bg-amber-50 text-amber-900"
                            : "border-neutral-300 bg-white text-neutral-800";
                      return (
                        <div key={row} className="flex items-stretch gap-1">
                          <div className="w-10 shrink-0 rounded-sm border border-neutral-200 bg-neutral-50 px-1 py-0.5 text-right text-[10px] font-semibold text-neutral-700">
                            {row}
                          </div>
                          <div className={`shrink-0 rounded-sm border px-1.5 py-0.5 text-[9px] font-bold ${cabinBadge}`}>{cabin.toUpperCase()}</div>
                          <div className="flex flex-1 gap-0.5">
                            {cols.map((c, idx) => {
                              if (!c) return <div key={`aisle-${row}-${idx}`} className="w-3" />;
                              const seat = `${row}${c}`;
                              const disabled = disabledSet.has(seat);
                              return (
                                <button
                                  key={seat}
                                  type="button"
                                  className={[
                                    "h-6 min-w-9 rounded-sm border border-neutral-200 px-1 text-center font-mono text-[10px] font-semibold",
                                    disabled ? "bg-neutral-200 text-neutral-500 line-through" : "bg-white text-neutral-800 hover:bg-neutral-100",
                                  ].join(" ")}
                                  onClick={() =>
                                    setDisabledSet((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(seat)) next.delete(seat);
                                      else next.add(seat);
                                      return next;
                                    })
                                  }
                                  title={disabled ? `Enable ${seat}` : `Disable ${seat}`}
                                >
                                  {seat}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-neutral-600">
                  <span>
                    Rows: <span className={mono}>{rowStartNum}</span>–<span className={mono}>{rowEndNum}</span> (count{" "}
                    <span className={mono}>{rowsNum}</span>). Preview shows{" "}
                    <span className={mono}>{Math.min(previewRows, rowsNum)}</span> rows.
                  </span>
                  <button type="button" className={btn} disabled={busy || rowsNum <= 16} onClick={() => setShowAllRows((v) => !v)}>
                    {showAllRows ? "Show first 16" : "Show all"}
                  </button>
                  <span className="ml-auto flex items-center gap-2">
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
                  </span>
                  <button type="button" className={btn} disabled={busy || disabledSet.size === 0} onClick={() => setDisabledSet(new Set())}>
                    Clear disabled
                  </button>
                </div>
              </div>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Notes</span>
                <textarea
                  className="min-h-16 rounded-sm border border-neutral-300 bg-white px-2 py-1.5 text-[11px] text-neutral-900 focus:border-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-200"
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                />
              </label>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-3">
              <button
                className={btnPrimary}
                type="button"
                disabled={busy}
                onClick={() => (selected ? saveLayout() : createLayout()).catch((e) => setError(String(e)))}
              >
                {selected ? "Save changes" : "Create layout"}
              </button>
              <button
                className={btn}
                type="button"
                disabled={busy}
                onClick={() =>
                  (setSelectedId(""),
                  setPresetId(""),
                  setEconomySegments(["ABC", "DEF"]),
                  setBusinessSegments(["AB", "DE"]),
                  setFirstSegments(["A", "D"]),
                  setDisabledSet(new Set()),
                  setForm({
                    name: "",
                    rowStart: "1",
                    rowEnd: "30",
                    firstRowStart: "",
                    firstRowEnd: "",
                    businessRowStart: "",
                    businessRowEnd: "",
                    rowRanges: "",
                    notes: "",
                  }))
                }
                title="Clear form"
              >
                New
              </button>
              <button
                className={btnDanger}
                type="button"
                disabled={busy || !selected}
                onClick={() => deleteLayout().catch((e) => setError(String(e)))}
              >
                Delete
              </button>
              {selected ? (
                <div className="ml-auto text-[10px] text-neutral-600">
                  ID: <span className={mono}>{selected._id}</span>
                </div>
              ) : null}
            </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

