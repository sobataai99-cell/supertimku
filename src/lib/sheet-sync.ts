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

/**
 * Pemetaan header Sheet -> field pelamar (audit isian mati
 * 2026-12-31). Dua perbaikan dari pemetaan lama:
 * 1. Pencocokan kata utuh, bukan potongan kata: "Jawaban tambahan"
 *    tidak lagi tertukar jadi kolom No WA (mengandung "wa"), dan
 *    "Alamat Email" tidak tertukar jadi domisili (mengandung
 *    "alamat"). Satu kolom Sheet hanya dipakai satu field.
 * 2. Field yang kolomnya TIDAK ada di Sheet tidak ikut ditulis saat
 *    update — sebelumnya skor/rekomendasi/domisili lama terhapus
 *    menjadi kosong/null setiap sinkron bila Sheet tidak punya
 *    kolom itu.
 */
const HEADER_MATCH: Array<[string, string[]]> = [
  ["id", ["id pelamar", "applicant id", "id"]],
  ["timestamp", ["timestamp", "cap waktu"]],
  ["email", ["alamat email", "email"]],
  ["nama", ["nama lengkap", "nama", "name"]],
  ["noWa", ["nomor wa", "no wa", "nomor whatsapp", "whatsapp", "no. hp", "nomor hp", "no hp", "nomor telepon", "telepon", "hp", "wa"]],
  ["domisili", ["domisili", "alamat domisili", "alamat tempat tinggal", "kota tinggal"]],
  ["posisi", ["posisi yang dilamar", "posisi", "position"]],
  ["pengalamanSablon", ["pengalaman sablon", "pengalaman"]],
  ["tempatTanggalLahir", ["tempat tanggal lahir", "tempat, tanggal lahir", "tanggal lahir", "ttl"]],
  ["usia", ["usia", "umur", "age"]],
  ["simC", ["sim c", "sim"]],
  ["kerjaTerakhir", ["pekerjaan terakhir", "kerja terakhir", "tempat kerja terakhir"]],
  ["sebabKeluar", ["sebab keluar", "alasan keluar", "alasan berhenti"]],
  ["gaji", ["ekspektasi gaji", "gaji", "salary"]],
  ["cvLink", ["link cv", "cv", "lamaran", "drive"]],
  ["jobdesk", ["jobdesk", "job desk", "deskripsi kerja", "tugas sebelumnya"]],
  ["source", ["sumber", "dari mana", "source"]],
  ["formScore", ["skor form", "skor jawaban", "form score", "skor"]],
  ["aiRecommendation", ["rekomendasi", "recommendation", "hasil screening"]],
  ["aiNotes", ["kesesuaian", "catatan screening", "notes", "catatan"]],
  ["status", ["status"]],
];

function headerMatches(header: string, needle: string): boolean {
  const h = header.toLowerCase().trim();
  const n = needle.toLowerCase();
  // Kata utuh: "wa" cocok di "Nomor WA", tidak di "Jawaban".
  const re = new RegExp(`(^|[^a-z0-9])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
  return re.test(h);
}

/** Satu kolom Sheet untuk satu field; kolom yang sudah dipakai tidak dipakai ulang. */
export function assignColumns(headers: string[]): Record<string, number> {
  const claimed = new Set<number>();
  const col: Record<string, number> = {};
  for (const [key, needles] of HEADER_MATCH) {
    col[key] = -1;
    for (const n of needles) {
      const i = headers.findIndex((h, idx) => !claimed.has(idx) && headerMatches(h, n));
      if (i >= 0) {
        col[key] = i;
        claimed.add(i);
        break;
      }
    }
  }
  return col;
}

function parseUsia(v: string): number | null {
  const n = Number(v.replace(/[^\d]/g, ""));
  return Number.isFinite(n) && n > 0 && n < 100 ? n : null;
}

function parseScore(v: string): number | null {
  if (!v.trim()) return null;
  const n = Number(v.trim().replace(",", ".").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? Math.round(n) : null;
}

function sheetDatePrefix(ts: string): string {
  // "18/11/2026 8:24:22" -> "202611"; fallback bulan berjalan.
  const m = ts.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}${m[2].padStart(2, "0")}`;
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export type MappedSheetRow = {
  id: string;
  nama: string;
  email: string;
  /** Hanya field yang kolomnya benar-benar ada di Sheet. */
  fields: Record<string, unknown>;
};

/**
 * Urai satu baris Sheet menjadi field pelamar. Field tanpa kolom di
 * Sheet TIDAK dimasukkan ke `fields`, supaya update tidak menghapus
 * nilai lama di database. Murni — diuji di scripts/test-form-audit.ts.
 */
export function mapSheetRow(
  col: Record<string, number>,
  row: string[],
  rowIndex: number,
): MappedSheetRow {
  const has = (key: string) => (col[key] ?? -1) >= 0;
  const get = (key: string) => (has(key) ? (row[col[key]] ?? "").trim() : "");
  const timestamp = get("timestamp");
  const id = get("id") || `APP-${sheetDatePrefix(timestamp)}-${String(rowIndex).padStart(3, "0")}`;
  const fields: Record<string, unknown> = {};
  const text = (key: string) => {
    if (has(key)) fields[key] = get(key);
  };
  text("timestamp");
  text("email");
  text("nama");
  text("noWa");
  text("domisili");
  if (has("posisi")) {
    fields.posisi = get("posisi");
    fields.posisiAsli = get("posisi");
  }
  text("pengalamanSablon");
  text("tempatTanggalLahir");
  if (has("usia")) {
    fields.usia = parseUsia(get("usia"));
    fields.usiaAsli = get("usia");
  }
  text("simC");
  text("kerjaTerakhir");
  text("sebabKeluar");
  text("gaji");
  text("cvLink");
  text("jobdesk");
  if (has("source")) fields.source = get("source") || "Google Form";
  if (has("formScore")) {
    const score = parseScore(get("formScore"));
    fields.formScore = score;
    fields.aiScore = score;
  }
  text("aiRecommendation");
  text("aiNotes");
  return { id, nama: get("nama"), email: get("email"), fields };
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
  const col = assignColumns(headers);

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const details: string[] = [];

  for (let r = 1; r < rows.length; r++) {
    const { id, nama, email, fields } = mapSheetRow(col, rows[r], r);
    if (!nama && !email) {
      skipped++;
      continue;
    }
    const existing = await db.select().from(schema.applicants);
    const hit = existing.find((f) => f.id === id);
    if (hit) {
      // Koreksi di Sheet ikut mengubah database — tapi status hasil
      // keputusan HRD di aplikasi TIDAK ditimpa oleh Sheet, field
      // yang kolomnya tidak ada di Sheet tidak dihapus (audit
      // 2026-12-31), dan field yang sudah dikoreksi berlog di
      // aplikasi (standar pembalikan) juga tidak ditimpa diam-diam:
      // koreksi aplikasi adalah sumber kebenaran field itu sampai
      // koreksinya dibatalkan.
      const corrected = await correctedFields(id);
      const merged: Record<string, unknown> = { ...fields, status: hit.status };
      for (const key of corrected) {
        merged[key] = (hit as Record<string, unknown>)[key];
      }
      await db
        .update(schema.applicants)
        .set(merged)
        .where(eq(schema.applicants.id, id));
      updated++;
    } else {
      await db.insert(schema.applicants).values({
        id,
        campaignId: "CMP-202611-001",
        timestamp: "",
        email: "",
        nama: "",
        noWa: "",
        domisili: "",
        posisi: "",
        posisiAsli: "",
        pengalamanSablon: "",
        tempatTanggalLahir: "",
        usia: null,
        usiaAsli: "",
        simC: "",
        kerjaTerakhir: "",
        sebabKeluar: "",
        gaji: "",
        cvLink: "",
        jobdesk: "",
        source: "Google Form",
        formScore: null,
        aiScore: null,
        aiRecommendation: "",
        aiNotes: "",
        ...fields,
        status: "baru",
      });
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
