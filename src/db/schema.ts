import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

/**
 * SuperTimKu — skema Postgres (Neon, region Singapore).
 * Tahap 1: rekrutmen yang diperbaiki + login berperan.
 * Status pelamar: baru | layak | tes_wa | wawancara | percobaan | kontrak
 *              | dipilih | cadangan | gugur
 *
 * CATATAN TABRAKAN NAMA (dicek 2026-12-06 terhadap tabel AbsensiKu yang
 * dibangun paralel — employees, attendance_logs, leave_requests,
 * work_reports, work_tariffs, holidays, settings, media_uploads — plus
 * daftar Bab 11 blueprint: sessions, leave_types, production_plans,
 * production_logs, dll): TIDAK ADA tabrakan, KECUALI satu: AbsensiKu
 * sudah memakai nama tabel `sessions`. Karena itu tabel sesi SuperTimKu
 * dinamai `user_sessions`, BUKAN `sessions`, supaya kedua aplikasi bisa
 * berbagi satu database Neon tanpa saling menimpa.
 */
export const campaigns = pgTable("campaigns", {
  id: text("id").primaryKey(), // mis. CMP-202611-001
  name: text("name").notNull(),
  positions: text("positions").notNull().default(""),
  sources: text("sources").notNull().default(""),
  status: text("status").notNull().default("Aktif"),
  targetHires: integer("target_hires").notNull().default(6),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const applicants = pgTable("applicants", {
  id: text("id").primaryKey(), // APP-202611-001
  campaignId: text("campaign_id")
    .notNull()
    .references(() => campaigns.id),
  timestamp: text("timestamp").notNull().default(""),
  email: text("email").notNull().default(""),
  nama: text("nama").notNull(),
  noWa: text("no_wa").notNull().default(""),
  domisili: text("domisili").notNull().default(""),
  posisi: text("posisi").notNull().default(""),
  posisiAsli: text("posisi_asli").notNull().default(""),
  pengalamanSablon: text("pengalaman_sablon").notNull().default(""),
  tempatTanggalLahir: text("tempat_tanggal_lahir").notNull().default(""),
  usia: integer("usia"),
  usiaAsli: text("usia_asli").notNull().default(""),
  simC: text("sim_c").notNull().default(""),
  kerjaTerakhir: text("kerja_terakhir").notNull().default(""),
  sebabKeluar: text("sebab_keluar").notNull().default(""),
  gaji: text("gaji").notNull().default(""),
  cvLink: text("cv_link").notNull().default(""),
  jobdesk: text("jobdesk").notNull().default(""),
  source: text("source").notNull().default("Google Form"),
  status: text("status").notNull().default("baru"),
  // Skor jawaban Form. Nama kolom ini dipertahankan dari SuperTim lama
  // agar data arsip 29 pelamar tetap terbaca, tapi di layar SELALU
  // ditulis "Skor Form" — bukan skor AI, karena tidak ada penilaian AI
  // apa pun. ai_recommendation juga dibaca apa adanya dari Sheet dan
  // ditulis "Rekomendasi (dari Sheet)".
  formScore: integer("form_score"),
  aiScore: integer("ai_score"),
  aiRecommendation: text("ai_recommendation").notNull().default(""),
  aiNotes: text("ai_notes").notNull().default(""),
  dropReason: text("drop_reason").notNull().default(""),
  dropStage: text("drop_stage").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const screeningSteps = pgTable("screening_steps", {
  id: serial("id").primaryKey(),
  applicantId: text("applicant_id")
    .notNull()
    .references(() => applicants.id),
  stage: text("stage").notNull(), // berkas | rekomendasi | tes_wa | wawancara | percobaan | kontrak
  status: text("status").notNull().default("belum"), // belum | sedang | selesai | gugur
  // Skor Tes WA disimpan skala 1-5 (sama dengan UI). Bukan lagi rata-rata x 20.
  score: integer("score"),
  notes: text("notes").notNull().default(""),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const activityLog = pgTable("activity_log", {
  id: serial("id").primaryKey(),
  applicantId: text("applicant_id").notNull(),
  actor: text("actor").notNull().default(""),
  action: text("action").notNull(),
  note: text("note").notNull().default(""),
  // Status sebelum dan sesudah aksi — dipakai tombol "Batalkan" di /riwayat.
  prevStatus: text("prev_status").notNull().default(""),
  newStatus: text("new_status").notNull().default(""),
  // Standar pembalikan (2026-12-29): snapshot keadaan SEBELUM aksi
  // (status, alasan gugur, tahap screening + skor, jadwal/hasil
  // wawancara, field data yang dikoreksi) sebagai JSON. Batalkan =
  // dokumen pembalik baru yang memulihkan snapshot ini persis;
  // entri asal tidak pernah dihapus/diubah.
  snapshot: text("snapshot").notNull().default(""),
  // Bila entri ini adalah pembalikan: id entri asal yang dibalik.
  // Indeks unik parsial di migrasi 0002 menolak dua pembalik untuk
  // satu entri asal (anti dobel klik di server, bukan hanya tombol).
  reversalOf: integer("reversal_of"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Jadwal + hasil wawancara per pelamar (satu pelamar bisa dijadwalkan ulang). */
export const interviews = pgTable("interviews", {
  id: serial("id").primaryKey(),
  applicantId: text("applicant_id")
    .notNull()
    .references(() => applicants.id),
  tanggal: text("tanggal").notNull(), // YYYY-MM-DD
  jam: text("jam").notNull().default(""), // mis. 10:00
  alamat: text("alamat").notNull().default(""),
  catatan: text("catatan").notNull().default(""),
  hasil: text("hasil").notNull().default(""), // lolos | tidak | belum dinilai
  hasilCatatan: text("hasil_catatan").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * Akun masuk SuperTimKu. PIN TIDAK PERNAH disimpan apa adanya — hanya
 * hash scrypt + salt acak (lihat src/lib/auth.ts). TIDAK ADA PIN
 * default/hardcode di kode mana pun; akun awal dibuat lewat skrip
 * src/db/seed-users.ts yang membaca PIN dari environment.
 */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  nama: text("nama").notNull(),
  username: text("username").notNull().unique(),
  pinHash: text("pin_hash").notNull(),
  role: text("role").notNull().default("hrd"), // owner | hrd | karyawan
  aktif: integer("aktif").notNull().default(1), // 1 = aktif, 0 = nonaktif
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Sesi login. Dinamai user_sessions (bukan sessions) karena AbsensiKu
 * sudah memakai nama tabel `sessions` di database Neon yang sama.
 */
export const userSessions = pgTable("user_sessions", {
  id: serial("id").primaryKey(),
  token: text("token").notNull().unique(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
