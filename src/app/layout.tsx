import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import AppShell from "@/components/AppShell";
import { hasDb } from "@/db";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "SuperTimKu — Rekrutmen & HRD | Inpack Solution",
  description:
    "SuperTimKu: dashboard rekrutmen, data pelamar, screening 6 tahap sampai kontrak, dan riwayat keputusan untuk Inpack Solution.",
};

// Layout root SENGAJA statis: TIDAK membaca sesi login (cookies).
// Kalau layout membaca sesi, build produksi gagal di halaman /_not-found
// (Next.js 16 + cacheComponents). Info pengguna diambil AppShell sendiri
// lewat /api/me (lihat src/app/api/me/route.ts).
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-ivory text-slate-900">
        <AppShell user={null} dbConnected={hasDb}>
          {children}
        </AppShell>
      </body>
    </html>
  );
}
