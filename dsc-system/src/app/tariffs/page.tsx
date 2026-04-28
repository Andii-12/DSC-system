"use client";

import { useEffect, useState } from "react";

type TariffRow = {
  _id?: string;
  code: string;
  label: string;
  perKgMnt: number;
  active?: boolean;
};

const input =
  "h-8 rounded-sm border border-neutral-400 bg-white px-2 text-sm text-neutral-900 focus:border-neutral-600 focus:outline-none focus:ring-1 focus:ring-neutral-500";
const btn =
  "h-8 rounded-sm border border-neutral-500 bg-white px-3 text-sm text-neutral-800 hover:bg-neutral-100 disabled:opacity-50";
const btnPrimary =
  "h-8 rounded-sm border border-neutral-700 bg-neutral-800 px-3 text-sm text-white hover:bg-neutral-900 disabled:opacity-50";

export default function TariffsPage() {
  const [rows, setRows] = useState<TariffRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function load() {
    setError(null);
    const res = await fetch("/api/tariffs", { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error || "Failed to load tariffs");
    setRows(json.tariffs || []);
  }

  useEffect(() => {
    load().catch((e) => setError(String(e?.message || e)));
  }, []);

  async function save() {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const payload = {
        tariffs: rows.map((r) => ({
          code: r.code.trim().toUpperCase(),
          label: r.label.trim(),
          perKgMnt: Number(r.perKgMnt) || 0,
          active: r.active ?? true,
        })),
      };
      const res = await fetch("/api/tariffs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Save failed");
      setRows(json.tariffs || []);
      setOk("Хадгаллаа.");
      window.setTimeout(() => setOk(null), 2000);
    } catch (e: unknown) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="mx-auto flex min-h-0 w-full max-w-[1680px] flex-1 flex-col overflow-hidden px-3 py-2">
        <div className="shrink-0 border border-neutral-400 bg-white p-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-neutral-900">Luggage Price / Tariffs</h2>
              <p className="text-xs text-neutral-600">
                Энд өөрчилсөн үнэ Check-in дээр автоматаар тооцогдоно (МИАТ per-kg).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" className={btn} disabled={busy} onClick={() => load()}>
                Refresh
              </button>
              <button type="button" className={btnPrimary} disabled={busy} onClick={save}>
                Хадгалах
              </button>
            </div>
          </div>

          {error ? (
            <div className="mt-2 border border-red-400 bg-red-50 px-2 py-1.5 text-sm text-red-800">
              {error}
            </div>
          ) : null}
          {ok ? (
            <div className="mt-2 border border-emerald-400 bg-emerald-50 px-2 py-1.5 text-sm text-emerald-900">
              {ok}
            </div>
          ) : null}
        </div>

        <div className="mt-2 flex min-h-0 flex-1 flex-col overflow-hidden border border-neutral-400 bg-white">
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full border-collapse text-sm">
              <thead className="sticky top-0 bg-neutral-200">
                <tr className="text-left">
                  <th className="border-b border-neutral-400 px-2 py-1 font-semibold">Code</th>
                  <th className="border-b border-neutral-400 px-2 py-1 font-semibold">Чиглэл / Label</th>
                  <th className="border-b border-neutral-400 px-2 py-1 font-semibold">Үнэ (₮/kg)</th>
                  <th className="border-b border-neutral-400 px-2 py-1 font-semibold">Active</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, idx) => (
                  <tr key={r._id ?? `${r.code}-${idx}`} className="hover:bg-neutral-50">
                    <td className="border-b border-neutral-200 px-2 py-1">
                      <input
                        className={`${input} w-20 font-mono`}
                        value={r.code}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, code: e.target.value } : x))
                          )
                        }
                      />
                    </td>
                    <td className="border-b border-neutral-200 px-2 py-1">
                      <input
                        className={`${input} w-full`}
                        value={r.label}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                          )
                        }
                      />
                    </td>
                    <td className="border-b border-neutral-200 px-2 py-1">
                      <input
                        className={`${input} w-36`}
                        value={String(r.perKgMnt ?? 0)}
                        inputMode="numeric"
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? { ...x, perKgMnt: Number(e.target.value.replace(/[^\d]/g, "")) }
                                : x
                            )
                          )
                        }
                      />
                    </td>
                    <td className="border-b border-neutral-200 px-2 py-1">
                      <input
                        type="checkbox"
                        checked={r.active ?? true}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, active: e.target.checked } : x))
                          )
                        }
                      />
                    </td>
                  </tr>
                ))}

                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-2 py-6 text-center text-neutral-600">
                      (хоосон)
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="shrink-0 border-t border-neutral-300 bg-neutral-50 px-2 py-1 text-xs text-neutral-700">
            Tip: Code-г том үсгээр (CN/KR/JP/SG) хадгалаарай.
          </div>
        </div>
      </div>
    </div>
  );
}

