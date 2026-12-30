import rawApplicants from "@/db/applicants.json";
import { parseWaTestDetail, type WaTestData } from "@/lib/wa-test";
import { eq as drizzleEq } from "drizzle-orm";
import { db, hasDb } from "@/db";
import * as schema from "@/db/schema";

export const WA_BUSINESS_NUMBER = "6289671712020";
export const WA_GREETING = "Halo, Saya Ifa Admin dari Inpack Solution.";
export const DRIVE_FOLDER_ID = "1qQWLXg5KFiILNApjWedeRmpchPo0basQ";
export const SHEET_ID = "1hVlzQHxv76k6yPF1tvnn3uC7RvqXy-Eit9ezVoAeQw0";
export const FORM_ID = "1tNYhdPKBWyThXnmhrQ9wT0D3r00EUE6O5pRQahmKHls";
/** Arsip terakhir: salinan Sheet tanggal 30 Nov 2026 (bukan data live). */
export const ARCHIVE_DATE_LABEL = "30 Nov 2026";

export type ApplicantStatus =
  | "baru"
  | "layak"
  | "tes_wa"
  | "wawancara"
  | "percobaan"
  | "kontrak"
  | "dipilih"
  | "cadangan"
  | "gugur";

export type Applicant = {
  id: string;
  timestamp: string;
  email: string;
  nama: string;
  noWa: string;
  domisili: string;
  posisi: string;
  posisiAsli: string;
  pengalamanSablon: string;
  tempatTanggalLahir: string;
  usia: number | null;
  usiaAsli: string;
  simC: string;
  kerjaTerakhir: string;
  sebabKeluar: string;
  gaji: string;
  cvLink: string;
  jobdesk: string;
  campaignId: string;
  source: string;
  status: ApplicantStatus;
  formScore: number | null;
  aiScore: number | null;
  aiRecommendation: string;
  aiNotes: string;
  dropReason: string;
  dropStage: string;
};

export const applicants = rawApplicants as Applicant[];

export type DataSource = "db" | "archive" | "error";
export type ApplicantsResult = {
  list: Applicant[];
  source: DataSource;
  /** Pesan jujur bila database tidak terhubung — ditampilkan di layar. */
  error?: string;
};

/**
 * Muat pelamar dari Neon bila DATABASE_URL terisi.
 * - Tanpa DATABASE_URL: kembalikan arsip lokal dengan source "archive"
 *   (halaman WAJIB menampilkan spanduk bahwa ini arsip, bukan data live).
 * - DATABASE_URL terisi tapi query gagal: source "error", list kosong —
 *   JANGAN diam-diam menampilkan data arsip sebagai data terbaru.
 */
export async function loadApplicants(): Promise<ApplicantsResult> {
  if (!db) return { list: applicants, source: "archive" };
  try {
    const rows = await db.select().from(schema.applicants);
    const list: Applicant[] = rows.map((r) => ({
      id: r.id,
      timestamp: r.timestamp,
      email: r.email,
      nama: r.nama,
      noWa: r.noWa,
      domisili: r.domisili,
      posisi: r.posisi,
      posisiAsli: r.posisiAsli,
      pengalamanSablon: r.pengalamanSablon,
      tempatTanggalLahir: r.tempatTanggalLahir,
      usia: r.usia,
      usiaAsli: r.usiaAsli,
      simC: r.simC,
      kerjaTerakhir: r.kerjaTerakhir,
      sebabKeluar: r.sebabKeluar,
      gaji: r.gaji,
      cvLink: r.cvLink,
      jobdesk: r.jobdesk,
      campaignId: r.campaignId,
      source: r.source,
      status: r.status as ApplicantStatus,
      formScore: r.formScore,
      aiScore: r.aiScore,
      aiRecommendation: r.aiRecommendation,
      aiNotes: r.aiNotes,
      dropReason: r.dropReason,
      dropStage: r.dropStage,
    }));
    return { list, source: "db" };
  } catch (e) {
    return {
      list: [],
      source: "error",
      error: e instanceof Error ? e.message : "Database tidak bisa dijangkau.",
    };
  }
}

export async function loadApplicant(id: string): Promise<Applicant | undefined> {
  const { list } = await loadApplicants();
  return list.find((a) => a.id === id);
}

export type Campaign = {
  id: string;
  name: string;
  positions: string;
  sources: string[];
  status: string;
  targetHires: number;
  created: string;
};

/** Campaign dibaca dari tabel campaigns — bukan konstanta di kode. */
export async function loadCampaign(): Promise<{ campaign: Campaign; source: DataSource }> {
  const fallback: Campaign = {
    id: "CMP-202611-001",
    name: "Sablon & Gudang Batch Nov 2026",
    positions: "Operator Mesin Sablon, Gudang & Pengiriman",
    sources: ["Instagram", "TikTok", "Glints", "JobStreet", "Referensi", "Spanduk", "Google Form"],
    status: "Aktif",
    targetHires: 6,
    created: "25 Nov 2026",
  };
  if (!db) return { campaign: fallback, source: "archive" };
  try {
    const rows = await db.select().from(schema.campaigns).limit(1);
    if (rows.length === 0) return { campaign: fallback, source: "db" };
    const c = rows[0];
    return {
      campaign: {
        id: c.id,
        name: c.name,
        positions: c.positions,
        sources: c.sources.split(",").map((s) => s.trim()).filter(Boolean),
        status: c.status,
        targetHires: c.targetHires,
        created: c.createdAt.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }),
      },
      source: "db",
    };
  } catch {
    return { campaign: fallback, source: "error" };
  }
}

export type ScreeningStepRow = {
  id: number;
  applicantId: string;
  stage: string;
  status: string;
  score: number | null;
  notes: string;
};

export async function loadSteps(applicantId: string): Promise<ScreeningStepRow[]> {
  if (!db) return [];
  try {
    const rows = await db
      .select()
      .from(schema.screeningSteps)
      .where(drizzleEq(schema.screeningSteps.applicantId, applicantId));
    return rows.map((r) => ({
      id: r.id,
      applicantId: r.applicantId,
      stage: r.stage,
      status: r.status,
      score: r.score,
      notes: r.notes,
    }));
  } catch {
    return [];
  }
}

/**
 * Hasil Tes WA tersimpan per pelamar, diurai dari screening_steps
 * untuk mengisi kembali form Screening (audit isian mati 2026-12-31:
 * sebelumnya form selalu kosong sesudah muat ulang).
 */
export async function loadWaTestExisting(): Promise<Record<string, WaTestData>> {
  if (!db) return {};
  try {
    const rows = await db
      .select()
      .from(schema.screeningSteps)
      .where(drizzleEq(schema.screeningSteps.stage, "tes_wa"));
    const out: Record<string, WaTestData> = {};
    for (const r of rows) {
      if (r.status === "selesai" && r.notes) out[r.applicantId] = parseWaTestDetail(r.notes);
    }
    return out;
  } catch {
    return {};
  }
}

export type InterviewRow = {
  id: number;
  applicantId: string;
  tanggal: string;
  jam: string;
  alamat: string;
  catatan: string;
  hasil: string;
  hasilCatatan: string;
};

export async function loadInterviews(applicantId: string): Promise<InterviewRow[]> {
  if (!db) return [];
  try {
    const rows = await db
      .select()
      .from(schema.interviews)
      .where(drizzleEq(schema.interviews.applicantId, applicantId));
    return rows.map((r) => ({
      id: r.id,
      applicantId: r.applicantId,
      tanggal: r.tanggal,
      jam: r.jam,
      alamat: r.alamat,
      catatan: r.catatan,
      hasil: r.hasil,
      hasilCatatan: r.hasilCatatan,
    }));
  } catch {
    return [];
  }
}

export type ActivityRow = {
  id: number;
  applicantId: string;
  applicantName: string;
  actor: string;
  action: string;
  note: string;
  prevStatus: string;
  newStatus: string;
  /** Id entri asal bila entri ini dokumen pembalik. */
  reversalOf: number | null;
  /** Entri ini sudah dibalik oleh dokumen pembalik. */
  reversed: boolean;
  createdAt: Date;
};

export async function loadActivity(limit = 100): Promise<ActivityRow[]> {
  if (!db) return [];
  try {
    const rows = await db.select().from(schema.activityLog);
    const names = new Map<string, string>();
    const apps = await db.select().from(schema.applicants);
    for (const a of apps) names.set(a.id, a.nama);
    const reversedIds = new Set(
      rows.map((r) => r.reversalOf).filter((v): v is number => v !== null),
    );
    return rows
      .sort((a, b) => b.id - a.id)
      .slice(0, limit)
      .map((r) => ({
        id: r.id,
        applicantId: r.applicantId,
        applicantName: names.get(r.applicantId) ?? r.applicantId,
        actor: r.actor,
        action: r.action,
        note: r.note,
        prevStatus: r.prevStatus,
        newStatus: r.newStatus,
        reversalOf: r.reversalOf,
        reversed: reversedIds.has(r.id),
        createdAt: r.createdAt,
      }));
  } catch {
    return [];
  }
}

/** Riwayat + pembalikan satu pelamar, untuk detail pelamar. */
export async function loadApplicantActivity(applicantId: string): Promise<ActivityRow[]> {
  const all = await loadActivity(500);
  return all.filter((e) => e.applicantId === applicantId);
}

/** Enam tahap rekrutmen. Label tahap 2 jujur: rekomendasi dari Sheet, bukan AI. */
export const STAGES = [
  { id: "berkas", label: "Berkas Lolos", status: "baru" },
  { id: "rekomendasi", label: "Rekomendasi (dari Sheet)", status: "layak" },
  { id: "tes_wa", label: "Tes WA", status: "tes_wa" },
  { id: "wawancara", label: "Wawancara", status: "wawancara" },
  { id: "percobaan", label: "Masa Percobaan / Training", status: "percobaan" },
  { id: "kontrak", label: "Kontrak Kerja", status: "kontrak" },
] as const;

/** Indeks tahap yang sudah dicapai dari status pelamar (bukan pil statis). */
export function stageIndexOf(status: ApplicantStatus): number {
  const order: ApplicantStatus[] = ["baru", "layak", "tes_wa", "wawancara", "percobaan", "kontrak"];
  const i = order.indexOf(status);
  if (i >= 0) return i;
  // dipilih = sudah lewat kontrak; cadangan/gugur = berhenti di tahap saat itu
  if (status === "dipilih") return 5;
  return -1;
}

export const STATUS_LABEL: Record<ApplicantStatus, string> = {
  baru: "Baru",
  layak: "Layak Dihubungi",
  tes_wa: "Tes WA",
  wawancara: "Wawancara",
  percobaan: "Masa Percobaan",
  kontrak: "Kontrak Kerja",
  dipilih: "Dipilih",
  cadangan: "Cadangan",
  gugur: "Tidak Dilanjutkan",
};

export function getApplicant(id: string, list: Applicant[] = applicants) {
  return list.find((a) => a.id === id);
}

/** Umur: pakai kolom USIA; kalau kosong, hitung dari tanggal lahir. */
export function ageOf(a: Applicant): number | null {
  if (a.usia) return a.usia;
  const m = a.tempatTanggalLahir.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (!m) return null;
  const born = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  const now = new Date();
  let age = now.getFullYear() - born.getFullYear();
  if (now < new Date(now.getFullYear(), born.getMonth(), born.getDate())) age--;
  return age;
}

export function waNumber(a: Applicant): string {
  const digits = a.noWa.replace(/\D/g, "");
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  return "62" + digits;
}

/** Link wa.me ke nomor pelamar, sapaan Ifa terisi otomatis. */
export function waChatLink(a: Applicant, extra = "") {
  const msg = `${WA_GREETING} ${a.nama}, terima kasih sudah melamar di Inpack Solution untuk posisi ${a.posisi}. ${extra}`.trim();
  return `https://wa.me/${waNumber(a)}?text=${encodeURIComponent(msg)}`;
}

/** Link wa.me ke WA Bisnis Inpack (nomor admin) — dipakai di menu Screening. */
export function waBusinessLink(text: string) {
  return `https://wa.me/${WA_BUSINESS_NUMBER}?text=${encodeURIComponent(text)}`;
}

export function parseDate(ts: string): Date | null {
  const m = ts.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
}

export function dayKey(ts: string): string {
  const d = parseDate(ts);
  if (!d) return "Tidak diketahui";
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Urai angka kisaran gaji dari teks bebas, mis. "2 jutaan" -> [2,2],
 * "2-3 juta" -> [2,3], "Rp 12 juta" -> [12,12], "3,5 juta" -> [3.5,3.5].
 * Dipakai checklist: wajar bila seluruh kisaran di dalam 2–3 juta.
 */
export function parseSalaryRange(gaji: string): { min: number; max: number } | null {
  const nums = (gaji.match(/\d+(?:[.,]\d+)?/g) ?? []).map((s) =>
    Number(s.replace(",", ".")),
  );
  if (nums.length === 0) return null;
  return { min: Math.min(...nums), max: Math.max(...nums) };
}

/** Checklist persyaratan sesuai kriteria campaign. Kriteria ditulis di layar. */
export function requirementChecklist(a: Applicant) {
  const usia = ageOf(a);
  const isGudang = a.posisi.includes("Gudang");
  const gajiRange = parseSalaryRange(a.gaji);
  return [
    {
      label: "Usia 18–35 tahun (Sablon) / 18–40 tahun (Gudang)",
      ok: usia !== null && usia >= 18 && usia <= (isGudang ? 40 : 35),
      detail: usia ? `${usia} tahun` : "Usia tidak tercatat",
    },
    {
      label: "SIM C aktif (wajib untuk Gudang & Pengiriman)",
      ok: a.simC.toUpperCase() === "YA",
      detail: a.simC || "-",
    },
    {
      label: "Pengalaman sablon / percetakan / produksi",
      ok: a.pengalamanSablon.toUpperCase() === "YA",
      detail: a.pengalamanSablon || "-",
    },
    {
      label: "CV terlampir (link Drive)",
      ok: Boolean(a.cvLink),
      detail: a.cvLink ? "Ada link CV" : "Belum ada",
    },
    {
      label: "Domisili Surabaya / Sidoarjo / Gresik",
      ok: /surabaya|sidoarjo|gresik/i.test(a.domisili),
      detail: a.domisili || "-",
    },
    {
      label: "Ekspektasi gaji wajar (kisaran 2–3 juta)",
      ok: gajiRange !== null && gajiRange.min >= 2 && gajiRange.max <= 3,
      detail: gajiRange
        ? gajiRange.min === gajiRange.max
          ? `Kisaran ${gajiRange.min} juta`
          : `Kisaran ${gajiRange.min}–${gajiRange.max} juta`
        : a.gaji || "Tidak tercatat",
    },
  ];
}

/** Semua angka dashboard dihitung dari data — tidak ada konstanta hardcode. */
export function dashboardStats(list: Applicant[] = applicants) {
  const byDay = new Map<string, number>();
  for (const a of list) {
    const k = dayKey(a.timestamp);
    byDay.set(k, (byDay.get(k) ?? 0) + 1);
  }
  const perDay = [...byDay.entries()]
    .map(([day, count]) => ({ day, count }))
    .sort((x, y) => {
      const dx = list.find((a) => dayKey(a.timestamp) === x.day);
      const dy = list.find((a) => dayKey(a.timestamp) === y.day);
      return (parseDate(dx?.timestamp ?? "")?.getTime() ?? 0) - (parseDate(dy?.timestamp ?? "")?.getTime() ?? 0);
    });

  const count = (fn: (a: Applicant) => boolean) => list.filter(fn).length;
  const funnel = {
    masuk: list.length,
    layak: count((a) => a.status === "layak"),
    tesWa: count((a) => ["tes_wa", "wawancara", "percobaan", "kontrak", "dipilih"].includes(a.status)),
    wawancara: count((a) => ["wawancara", "percobaan", "kontrak", "dipilih"].includes(a.status)),
    percobaan: count((a) => ["percobaan", "kontrak", "dipilih"].includes(a.status)),
    kontrak: count((a) => ["kontrak", "dipilih"].includes(a.status)),
    dipilih: count((a) => a.status === "dipilih"),
    cadangan: count((a) => a.status === "cadangan"),
    gugur: count((a) => a.status === "gugur"),
    baru: count((a) => a.status === "baru"),
  };
  // Lanjut tahap berikutnya = sudah melewati status Baru (layak/tes_wa/dst, termasuk cadangan? tidak).
  const lanjut = count((a) =>
    ["layak", "tes_wa", "wawancara", "percobaan", "kontrak", "dipilih"].includes(a.status),
  );

  // Pelamar baru HARI INI (tanggal hari ini, zona waktu perangkat/server).
  const today = new Date();
  const todayKey = today.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  const todayCount = count((a) => dayKey(a.timestamp) === todayKey);
  const lastDay = perDay.length > 0 ? perDay[perDay.length - 1] : null;

  const prioritas = count((a) => a.aiRecommendation.includes("PRIORITAS"));
  const cadanganRec = count((a) => a.aiRecommendation.includes("CADANGAN"));
  const reviewManual = count((a) => a.aiRecommendation.includes("REVIEW MANUAL"));
  const tidakLolos = count((a) => a.aiRecommendation.includes("TIDAK LOLOS"));

  // Menunggu terlalu lama: status masih Baru dan masuk lebih dari 3 hari lalu (dinamis).
  const threeDaysAgo = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 3);
  const waiting = list.filter((a) => {
    const d = parseDate(a.timestamp);
    return a.status === "baru" && d !== null && d < threeDaysAgo;
  });

  return {
    perDay,
    funnel,
    lanjut,
    todayCount,
    todayKey,
    lastDay,
    prioritas,
    cadanganRec,
    reviewManual,
    tidakLolos,
    waiting,
    total: list.length,
  };
}

export { hasDb };
