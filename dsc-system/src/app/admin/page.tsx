"use client";

import { useEffect, useState } from "react";

const input =
  "h-7 rounded-sm border border-neutral-300 bg-white px-2 text-[11px] text-neutral-900 focus:border-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-200";
const btn =
  "h-7 shrink-0 rounded-sm border border-neutral-300 bg-white px-2 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50";
const btnPrimary =
  "h-7 shrink-0 rounded-sm border border-neutral-800 bg-neutral-900 px-2.5 text-[11px] font-semibold text-white hover:bg-black disabled:opacity-50";

type UserRow = { _id: string; username: string; role: "admin" | "user"; active: boolean };

export default function AdminPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const [checkinOpen, setCheckinOpen] = useState<boolean>(true);
  const [users, setUsers] = useState<UserRow[]>([]);

  const [newUser, setNewUser] = useState<{ username: string; password: string; role: "admin" | "user" }>({
    username: "",
    password: "",
    role: "user",
  });

  async function load() {
    setError(null);
    const s = await fetch("/api/admin/settings", { cache: "no-store" }).then((r) => r.json());
    setCheckinOpen(Boolean(s?.settings?.checkinOpen));
    const u = await fetch("/api/admin/users", { cache: "no-store" }).then((r) => r.json());
    setUsers(Array.isArray(u?.users) ? u.users : []);
  }

  useEffect(() => {
    load().catch((e) => setError(String(e instanceof Error ? e.message : e)));
  }, []);

  async function saveCheckin(next: boolean) {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkinOpen: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed to update setting.");
      setCheckinOpen(Boolean(data?.settings?.checkinOpen));
      setOk("Saved.");
    } finally {
      setBusy(false);
    }
  }

  async function createUser() {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newUser),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed to create user.");
      setNewUser({ username: "", password: "", role: "user" });
      await load();
      setOk("User created.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto bg-[var(--background)]">
      <div className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-2 px-2 py-2">
        <div className="rounded-sm border border-neutral-200 bg-white p-3">
          <div className="text-[13px] font-bold tracking-tight text-neutral-900">Admin panel</div>
          <div className="mt-0.5 text-[11px] text-neutral-600">System controls and user management.</div>
        </div>

        {error ? (
          <div className="rounded-sm border border-red-300 bg-red-50 px-2 py-1.5 text-[11px] font-semibold text-red-900">
            {error}
          </div>
        ) : null}
        {ok ? (
          <div className="rounded-sm border border-emerald-300 bg-emerald-50 px-2 py-1.5 text-[11px] font-semibold text-emerald-900">
            {ok}
          </div>
        ) : null}

        <div className="grid gap-2 lg:grid-cols-2">
          <div className="rounded-sm border border-neutral-200 bg-white p-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-neutral-800">Check-in registration</div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div
                className={[
                  "rounded-sm border px-2 py-1 text-[11px] font-semibold",
                  checkinOpen ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-300 bg-red-50 text-red-900",
                ].join(" ")}
              >
                {checkinOpen ? "OPEN" : "CLOSED"}
              </div>
              <button className={btnPrimary} type="button" disabled={busy} onClick={() => saveCheckin(!checkinOpen)}>
                {checkinOpen ? "Close check-in" : "Open check-in"}
              </button>
            </div>
            <div className="mt-1 text-[11px] text-neutral-600">
              When closed, `/checkin` will still load, but the check-in API will refuse updates.
            </div>
          </div>

          <div className="rounded-sm border border-neutral-200 bg-white p-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-neutral-800">Create user</div>
            <div className="mt-2 grid gap-2">
              <label className="grid gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Username</span>
                <input className={input} value={newUser.username} onChange={(e) => setNewUser((p) => ({ ...p, username: e.target.value }))} />
              </label>
              <label className="grid gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Password</span>
                <input className={input} type="password" value={newUser.password} onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))} />
              </label>
              <label className="grid gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wide text-neutral-600">Role</span>
                <select className={input} value={newUser.role} onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value as "admin" | "user" }))}>
                  <option value="user">user</option>
                  <option value="admin">admin</option>
                </select>
              </label>
              <button
                className={btnPrimary}
                type="button"
                disabled={busy || !newUser.username.trim() || !newUser.password.trim()}
                onClick={() => void createUser()}
              >
                Create
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-sm border border-neutral-200 bg-white p-3">
          <div className="flex items-end justify-between gap-2">
            <div className="text-[11px] font-bold uppercase tracking-wide text-neutral-800">Users</div>
            <button className={btn} type="button" disabled={busy} onClick={() => load().catch((e) => setError(String(e)))}>
              Refresh
            </button>
          </div>
          <div className="mt-2 overflow-auto rounded-sm border border-neutral-200">
            <table className="w-full border-collapse text-[11px]">
              <thead className="bg-neutral-50 text-[10px] font-bold uppercase tracking-wide text-neutral-600">
                <tr>
                  <th className="border-b border-neutral-200 px-2 py-1 text-left">Username</th>
                  <th className="border-b border-neutral-200 px-2 py-1 text-left">Role</th>
                  <th className="border-b border-neutral-200 px-2 py-1 text-left">Active</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u._id} className="border-b border-neutral-100">
                    <td className="px-2 py-1 font-semibold text-neutral-900">{u.username}</td>
                    <td className="px-2 py-1">{u.role}</td>
                    <td className="px-2 py-1">{u.active ? "yes" : "no"}</td>
                  </tr>
                ))}
                {!users.length ? (
                  <tr>
                    <td className="px-2 py-3 text-neutral-600" colSpan={3}>
                      No users.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

