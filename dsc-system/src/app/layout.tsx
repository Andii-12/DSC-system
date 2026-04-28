import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "Airport Passenger Management",
  description: "Booking → Check-in → Boarding",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="mn" className="h-full">
      <body className="flex h-full min-h-0 flex-col overflow-hidden antialiased">
        <SiteHeader />
        <main className="flex min-h-0 flex-1 flex-col">{children}</main>
        <div id="print-host" />
      </body>
    </html>
  );
}
