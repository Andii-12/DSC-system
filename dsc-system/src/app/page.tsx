import Link from "next/link";

export default function Home() {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto">
      <div className="mx-auto flex w-full max-w-[1680px] flex-1 items-center justify-center px-3 py-6">
        <div className="w-full max-w-md border border-neutral-400 bg-white p-6">
          <h1 className="text-center text-base font-bold text-neutral-900">
            Зорчигчийн бүртгэл
          </h1>
          <p className="mt-1 text-center text-xs text-neutral-600">
            Booking → Check-in → Boarding
          </p>
          <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-4">
            <Link
              href="/booking"
              className="border border-neutral-500 bg-neutral-800 py-2.5 text-center text-sm font-semibold text-white hover:bg-neutral-900"
            >
              Booking
            </Link>
            <Link
              href="/checkin"
              className="border border-neutral-400 bg-neutral-100 py-2.5 text-center text-sm font-semibold text-neutral-900 hover:bg-neutral-200"
            >
              Check-in
            </Link>
            <Link
              href="/boarding"
              className="border border-neutral-400 bg-neutral-100 py-2.5 text-center text-sm font-semibold text-neutral-900 hover:bg-neutral-200"
            >
              Boarding
            </Link>
            <Link
              href="/seat-layouts"
              className="border border-neutral-400 bg-neutral-100 py-2.5 text-center text-sm font-semibold text-neutral-900 hover:bg-neutral-200"
            >
              Seats
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
