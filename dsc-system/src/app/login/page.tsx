"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

const input =
  "h-7 w-full rounded-sm border border-neutral-300 bg-white px-2 text-[11px] text-neutral-900 focus:border-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-200";
const btnPrimary =
  "h-7 w-full rounded-sm border border-neutral-800 bg-neutral-900 px-2.5 text-[11px] font-semibold text-white hover:bg-black disabled:opacity-50";

export default function LoginPage() {
  const sp = useSearchParams();
  const router = useRouter();

  const nextPath = useMemo(() => {
    const n = sp.get("next");
    return n && n.startsWith("/") ? n : "/booking";
  }, [sp]);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data?.error || "Login failed");
      router.replace(nextPath);
      router.refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto">
      <div className="mx-auto flex w-full max-w-[520px] flex-1 items-center justify-center px-3 py-6">
        <div className="w-full rounded-sm border border-neutral-200 bg-white p-4">
          <div className="text-[13px] font-bold tracking-tight text-neutral-900">Login</div>
          <div className="mt-0.5 text-[11px] text-neutral-600">Enter password to access the system.</div>

          <div className="mt-3 grid gap-2">
            <label className="grid gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Username</span>
              <input
                className={input}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoCapitalize="none"
                autoCorrect="off"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Password</span>
              <input
                className={input}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void submit();
                }}
              />
            </label>

            {error ? (
              <div className="rounded-sm border border-red-300 bg-red-50 px-2 py-1.5 text-[11px] font-semibold text-red-900">
                {error}
              </div>
            ) : null}

            <button
              className={btnPrimary}
              type="button"
              disabled={busy || !username.trim() || !password.trim()}
              onClick={() => void submit()}
            >
              {busy ? "Logging in..." : "Login"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

