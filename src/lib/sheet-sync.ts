/**
 * Sinkronisasi Sheet -> Neon (SuperTimKu Tahap 1).
 *
 * Membaca tab "Form Responses 1" dari Sheet "SuperTim - Lamaran Inpack
 * Solution" lewat Google Sheets API v4 dengan GOOGLE_API_KEY dari env.
 * - Pemetaan kolom berdasarkan NAMA HEADER (bukan posisi kolom), jadi
 *   urutan kolom di Sheet boleh berubah.
 * - UPSERT berdasarkan ID pelamar: koreksi di Sheet ikut mengubah
 *   database (bukan onConflictDoNothing seperti seed lama).
 * - ID pelamar dibuat stabil dari nomor baris Sheet: baris ke-2 -> 
 *   APP-YYYYMM-001 dst (cocok dengan penomoran seed 30 Nov 2026, di mana
 *   baris 2..30 menjadi APP-202611-001..029). Bila Sheet punya kolom ID,
 *   kolom itu yang dipakai.
 * - Skor: bila Sheet punya kolom skor/rekomendasi (mis. dari tab
 *   Screening), nilainya dipakai; bila tidak ada, skor dibiarkan null
 *   (tidak dikarang) dan rekomendasi dibiarkan apa adanya.
 *
 * Tanpa GOOGLE_API_KEY, fungsi ini mengembalikan { ok:false, error }
 * yang jujur — tombol di dashboard menampilkan pesan itu, bukan
 * berpura-pura sudah tersambung.
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { SHEET_ID } from "@/lib/data";

export type SyncResult = {
  ok: boolean;
  inserted: number;
  updated: number;
  skipped: number;
  totalRows: number;
  error?: string;
  details?: string[];
};

const HEADER_MATCH: Array<[string, string[]]> = [
  ["timestamp", ["timestamp", "cap waktu", "waktu"]],
  ["email", ["email", "alamat email"]],
  ["nama", ["nama", "name"]],
  ["noWa", ["wa", "telepon", "nomor", "no. hp", "hp"]],
  ["domisili", ["domisili", "alamat"]],
  ["posisi", ["posisi", "position", "melamar"]],
  ["pengalamanSablon", ["pengalaman sablon", "pengalaman"]],
  ["tempatTanggalLahir", ["tempat", "tanggal lahir", "ttl"]],
  ["usia", ["usia", "umur", "age"]],
  ["simC", ["sim c", "sim"]],
  ["kerjaTerakhir", ["kerja terakhir", "pekerjaan terakhir"]],
  ["sebabKeluar", ["sebab keluar", "alasan keluar", "keluar"]],
  ["gaji", ["gaji", "ekspektasi", "salary"]],
  ["cvLink", ["cv", "lamaran", "link", "drive"]],
  ["jobdesk", ["jobdesk", "job desk", "deskripsi kerja"]],
  ["source", ["sumber", "dari mana", "source"]],
  ["formScore", ["skor form", "skor jawaban", "form score", "skor"]],
  ["aiRecommendation", ["rekomendasi", "recommendation", "prioritas", "hasil screening"]],
  ["aiNotes", ["kesesuaian", "catatan", "notes"]],
  ["status", ["status"]],
  ["id", ["id pelamar", "applicant id", "id"]],
];

function pickHeader(headers: string[], key: string): number {
  const needles = HEADER_MATCH.find(([k]) => k === key)?.[1] ?? [key];
  const lower = headers.map((h) => h.toLowerCase());
  for (const n of needles) {
    const i = lower.findIndex((h) => h.includes(n));
    if (i >= 0) return i;
  }
  return -1;
}

function parseUsia(v: string): number | null {
  const n = Number(v.replace(/[^\d]/g, ""));
  return Number.isFinite(n) && n > 0 && n < 100 ? n : null;
}

function sheetDatePrefix(ts: string): string {
  // "18/11/2026 8:24:22" -> "202611"; fallback bulan berjalan.
  const m = ts.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}${m[2].padStart(2, "0")}`;
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export async function syncFromSheet(): Promise<SyncResult> {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      inserted: 0,
      updated: 0,
      skipped: 0,
      totalRows: 0,
      error:
        "GOOGLE_API_KEY belum diisi di .env.local / Vercel. Sinkronisasi belum bisa jalan — isi dulu kunci API Google (Sheets API v4) sesuai DEPLOY_NOTES.md.",
    };
  }
  if (!db) {
    return {
      ok: false,
      inserted: 0,
      updated: 0,
      skipped: 0,
      totalRows: 0,
      error:
        "DATABASE_URL belum diisi — tidak ada database tujuan untuk menyimpan hasil sinkronisasi.",
    };
  }
  const url =
    `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}` +
    `/values/Form%20Responses%201!A:ZZ?key=${encodeURIComponent(apiKey)}`;
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store" });
  } catch (e) {
    return {
      ok: false,
      inserted: 0,
      updated: 0,
      skipped: 0,
      totalRows: 0,
      error: `Tidak bisa menghubungi Google Sheets API: ${e instanceof Error ? e.message : "koneksi gagal"}.`,
    };
  }
  if (!res.ok) {
    return {
      ok: false,
      inserted: 0,
      updated: 0,
      skipped: 0,
      totalRows: 0,
      error:
        res.status === 403
          ? "Google Sheets API menolak (403): kunci API belum mengizinkan Sheets API, atau Sheet belum dibagikan ke 'siapa saja yang punya link bisa melihat'."
          : `Google Sheets API mengembalikan HTTP ${res.status}. Periksa GOOGLE_API_KEY dan ID Sheet.`,
    };
  }
  const json = (await res.json()) as { values?: string[][] };
  const rows = json.values ?? [];
  if (rows.length < 2) {
    return { ok: true, inserted: 0, updated: 0, skipped: 0, totalRows: 0, details: ["Sheet belum berisi respons."] };
  }
  const headers = rows[0];
  const col = (key: string) => pickHeader(headers, key);
  const get = (row: string[], key: string) => {
    const i = col(key);
    return i >= 0 ? (row[i] ?? "").trim() : "";
  };

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const details: string[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const timestamp = get(row, "timestamp");
    const nama = get(row, "nama");
    const email = get(row, "email");
    if (!nama && !email) {
      skipped++;
      continue;
    }
    const idFromSheet = get(row, "id");
    const prefix = sheetDatePrefix(timestamp);
    const id = idFromSheet || `APP-${prefix}-${String(r).padStart(3, "0")}`;
    const scoreRaw = get(row, "formScore");
    const score = scoreRaw ? Number(scoreRaw.replace(/[^\d]/g, "")) : null;
    const values = {
      id,
      campaignId: "CMP-202611-001",
      timestamp,
      email,
      nama,
      noWa: get(row, "noWa"),
      domisili: get(row, "domisili"),
      posisi: get(row, "posisi"),
      posisiAsli: get(row, "posisi"),
      pengalamanSablon: get(row, "pengalamanSablon"),
      tempatTanggalLahir: get(row, "tempatTanggalLahir"),
      usia: parseUsia(get(row, "usia")),
      usiaAsli: get(row, "usia"),
      simC: get(row, "simC"),
      kerjaTerakhir: get(row, "kerjaTerakhir"),
      sebabKeluar: get(row, "sebabKeluar"),
      gaji: get(row, "gaji"),
      cvLink: get(row, "cvLink"),
      jobdesk: get(row, "jobdesk"),
      source: get(row, "source") || "Google Form",
      formScore: Number.isFinite(score) ? score : null,
      aiScore: Number.isFinite(score) ? score : null,
      aiRecommendation: get(row, "aiRecommendation"),
      aiNotes: get(row, "aiNotes"),
    };
    const existing = await db.select().from(schema.applicants);
    const hit = existing.find((f) => f.id === id);
    if (hit) {
      // Koreksi di Sheet ikut mengubah database — tapi status hasil
      // keputusan HRD di aplikasi TIDAK ditimpa oleh Sheet, dan field
      // yang sudah dikoreksi berlog di aplikasi (standar pembalikan)
      // juga tidak ditimpa diam-diam: koreksi aplikasi adalah sumber
      // kebenaran field itu sampai koreksinya dibatalkan.
      const { status: _sheetStatus, ...rest } = values as typeof values & { status?: string };
      void _sheetStatus;
      const corrected = await correctedFields(id);
      const merged: Record<string, unknown> = { ...rest, status: hit.status };
      for (const key of corrected) {
        merged[key] = (hit as Record<string, unknown>)[key];
      }
      await db
        .update(schema.applicants)
        .set(merged)
        .where(eq(schema.applicants.id, id));
      updated++;
    } else {
      await db.insert(schema.applicants).values({ ...values, status: "baru" });
      inserted++;
    }
  }
  return { ok: true, inserted, updated, skipped, totalRows: rows.length - 1, details };
}

/**
 * Field yang pernah dikoreksi berlog di aplikasi dan koreksinya
 * belum dibatalkan. Dibaca dari activity_log (snapshot koreksi
 * menyimpan field sebelum koreksi; dokumen pembalik menandai
 * koreksi yang sudah ditarik).
 */
async function correctedFields(applicantId: string): Promise<Set<string>> {
  const fields = new Set<string>();
  if (!db) return fields;
  try {
    const rows = await db
      .select()
      .from(schema.activityLog)
      .where(eq(schema.activityLog.applicantId, applicantId));
    const reversedIds = new Set(
      rows.map((r) => r.reversalOf).filter((v): v is number => v !== null),
    );
    for (const r of rows) {
      if (r.action !== "Koreksi data pelamar" || reversedIds.has(r.id)) continue;
      try {
        const snap = JSON.parse(r.snapshot) as { fields?: Record<string, string> };
        // Snapshot koreksi hanya berisi field yang berubah.
        for (const key of Object.keys(snap.fields ?? {})) fields.add(key);
      } catch {
        // snapshot rusak: abaikan, sinkron berjalan seperti semula
      }
    }
  } catch {
    // activity_log belum ada kolom baru (migrasi belum jalan): abaikan
  }
  return fields;
}
