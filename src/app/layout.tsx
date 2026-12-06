import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import AppShell from "@/components/AppShell";
import { getSessionUser } from "@/lib/auth";
import { hasDb } from "@/db";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "SuperTimKu — Rekrutmen & HRD | Inpack Solution",
  description:
    "SuperTimKu: dashboard rekrutmen, data pelamar, screening 6 tahap sampai kontrak, dan riwayat keputusan untuk Inpack Solution.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const user = await getSessionUser();
  return (
    <html lang="id" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-ivory text-slate-900">
        <AppShell user={user} dbConnected={hasDb}>
          {children}
        </AppShell>
      </body>
    </html>
  );
}
