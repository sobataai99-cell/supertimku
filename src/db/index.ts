import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// DATABASE_URL diisi dari .env.local (lokal) / Vercel Environment Variables (deploy).
// Kalau belum diisi, db = null dan aplikasi berjalan dalam MODE ARSIP:
// halaman menampilkan 29 pelamar arsip (src/db/applicants.json, salinan
// Sheet 30 Nov 2026) dengan spanduk jujur "database belum terhubung" dan
// SEMUA perubahan dimatikan — TIDAK ADA lagi fallback diam-diam yang
// menampilkan data lama seolah-olah data terbaru.
const url = process.env.DATABASE_URL;

export const db = url ? drizzle(neon(url), { schema }) : null;
export const hasDb = Boolean(url);
export { schema };
