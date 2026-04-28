"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const base =
  "rounded-sm border px-2 py-1 text-[12px] font-semibold tracking-wide transition-colors";
const idle = `${base} border-transparent text-white/95 hover:border-white/40 hover:bg-white/10`;
const active = `${base} border-white/50 bg-white/15 text-white`;

export function SiteHeader() {
  const path = usePathname();
  const router = useRouter();
  const [username, setUsername] = useState<string | null>(null);

  const adminOnlyHeader = path === "/admin" || path.startsWith("/admin/");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/auth/me", { cache: "no-store" }).catch(() => null);
      const data = res ? ((await res.json().catch(() => null)) as any) : null;
      const u = data?.user?.username;
      if (!cancelled) setUsername(typeof u === "string" && u.trim() ? u : null);
    })();
    return () => {
      cancelled = true;
    };
  }, [path]);

  // Hide the app chrome on the login screen.
  // Important: keep this AFTER hooks so hook order is stable across route changes.
  if (path === "/login") return null;

  return (
    <header className="shrink-0 border-b-2 border-[#143d66] bg-[#1a4b7c] text-white">
      <div className="mx-auto flex w-full max-w-[1680px] flex-wrap items-center justify-between gap-2 px-3 py-2">
        {adminOnlyHeader ? <div /> : (
          <nav className="flex flex-wrap items-center gap-1">
            <Link href="/booking" className={path === "/booking" ? active : idle}>
              Booking
            </Link>
            <Link href="/checkin" className={path === "/checkin" ? active : idle}>
              Check-in
            </Link>
            <Link href="/boarding" className={path === "/boarding" ? active : idle}>
              Boarding
            </Link>
            <Link href="/tariffs" className={path === "/tariffs" ? active : idle}>
              Tariffs
            </Link>
            <Link href="/seat-layouts" className={path === "/seat-layouts" ? active : idle}>
              Seats
            </Link>
            <Link
              href="/"
              className={path === "/" ? active : `${idle} text-white/75 hover:text-white`}
              title="Нүүр хуудас"
            >
              Эхлэл
            </Link>
          </nav>
        )}

        <div className="flex items-center gap-2">
          {username ? (
            <div className="text-[12px] font-semibold tracking-wide text-white/90">
              {`Сайн уу, ${username}`}
            </div>
          ) : null}
          <button
            type="button"
            className="rounded-sm border border-white/30 bg-white/10 px-2 py-1 text-[12px] font-semibold tracking-wide text-white/95 hover:bg-white/15"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
              router.replace("/login");
              router.refresh();
            }}
            title="Logout"
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
