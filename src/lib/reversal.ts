/**
 * Standar Pembalikan Transaksi (Amir, 2026-12-29) — logika murni
 * pembalikan keputusan/koreksi pelamar SuperTimKu.
 *
 * Prinsip: batal = dokumen pembalik baru, bukan hapus. Setiap aksi
 * (keputusan HRD, pindah tahap, Tes WA, jadwal/hasil wawancara,
 * koreksi data) menyimpan SNAPSHOT keadaan sebelum aksi di
 * activity_log.snapshot. Membatalkan = memulihkan snapshot itu
 * persis dalam satu kesatuan: status + alasan gugur, tahap screening
 * + skor Tes WA, jadwal/hasil wawancara, dan field data yang
 * dikoreksi — tidak ada rantai yang tertinggal setengah.
 *
 * File ini murni (tanpa database) supaya bisa diuji lokal ujung ke
 * ujung tanpa menyentuh data live: scripts/test-reversal.ts.
 *
 * Catatan jujur cakupan: SuperTimKu belum punya modul payroll /
 * kasbon / jurnal / data karyawan (gaji di sini = ekspektasi gaji
 * pelamar, teks bebas). Fondasi audit + snapshot ini yang kelak
 * dipakai modul itu; tidak ada modul payroll yang dikarang di sini.
 * Absensi/payroll dibaca dari AbsensiKu (sumber tunggal di sana);
 * SuperTimKu tidak menyimpan salinan absensi apa pun.
 */

export type StepSnapshot = {
  stage: string;
  status: string; // belum | sedang | selesai | gugur
  score: number | null;
  notes: string;
};

export type InterviewSnapshot = {
  id: number;
  hasil: string; // lolos | tidak | belum dinilai | dibatalkan
  hasilCatatan: string;
};

export type ApplicantSnapshot = {
  status: string;
  dropReason: string;
  dropStage: string;
  /** Field data pelamar sebelum koreksi (hanya untuk aksi koreksi). */
  fields?: Record<string, string>;
  steps: StepSnapshot[];
  interviews: InterviewSnapshot[];
};

export function parseSnapshot(raw: string): ApplicantSnapshot | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as ApplicantSnapshot;
    if (!v || typeof v.status !== "string" || !Array.isArray(v.steps)) return null;
    return {
      status: v.status,
      dropReason: v.dropReason ?? "",
      dropStage: v.dropStage ?? "",
      fields: v.fields,
      steps: v.steps,
      interviews: Array.isArray(v.interviews) ? v.interviews : [],
    };
  } catch {
    return null;
  }
}

export type RestorePlan = {
  /** Tahap yang dikembalikan persis seperti snapshot. */
  stepsRestore: StepSnapshot[];
  /** Tahap yang lahir dari aksi yang dibatalkan — baris keadaan
   *  sekarangnya dibersihkan (history-nya tetap di activity_log). */
  stepsDeleteStages: string[];
  /** Wawancara lama yang hasil/catatan-nya dikembalikan. */
  interviewsRestore: InterviewSnapshot[];
  /** Wawancara yang lahir dari aksi yang dibatalkan — ditandai
   *  "dibatalkan", TIDAK dihapus, tetap terbaca di detail. */
  interviewsCancelIds: number[];
};

/** Rencana pemulihan satu kesatuan dari snapshot vs keadaan sekarang. */
export function planRestore(
  snapshot: ApplicantSnapshot,
  currentSteps: StepSnapshot[],
  currentInterviews: InterviewSnapshot[],
): RestorePlan {
  const snapStages = new Set(snapshot.steps.map((s) => s.stage));
  const snapInterviewIds = new Set(snapshot.interviews.map((w) => w.id));
  return {
    stepsRestore: snapshot.steps,
    stepsDeleteStages: currentSteps
      .map((s) => s.stage)
      .filter((stage) => !snapStages.has(stage)),
    interviewsRestore: snapshot.interviews,
    interviewsCancelIds: currentInterviews
      .map((w) => w.id)
      .filter((id) => !snapInterviewIds.has(id)),
  };
}

const STAGE_ORDER = ["berkas", "rekomendasi", "tes_wa", "wawancara", "percobaan", "kontrak"];

/**
 * Snapshot untuk entri lama (sebelum standar ini) yang tidak punya
 * snapshot: diturunkan dari status sebelumnya. Tahap sesudah status
 * itu dibersihkan, skor Tes WA dikosongkan bila kembali ke sebelum
 * Tes WA, jadwal wawancara yang belum dinilai dibatalkan bila
 * kembali ke sebelum wawancara. Perkiraan terbaik yang jujur —
 * entri baru selalu punya snapshot persis.
 */
export function legacySnapshot(
  prevStatus: string,
  currentSteps: StepSnapshot[],
  currentInterviews: InterviewSnapshot[],
): ApplicantSnapshot {
  const reached: Record<string, number> = {
    baru: -1,
    layak: 1,
    tes_wa: 2,
    wawancara: 3,
    percobaan: 4,
    kontrak: 5,
    dipilih: 5,
    cadangan: 1,
    gugur: 1,
  };
  const idx = reached[prevStatus] ?? -1;
  const steps: StepSnapshot[] = [];
  for (let i = 0; i <= idx && i < STAGE_ORDER.length; i++) {
    const stage = STAGE_ORDER[i];
    const cur = currentSteps.find((s) => s.stage === stage);
    const isCurrentStage = i === idx && ["tes_wa", "wawancara"].includes(stage);
    steps.push({
      stage,
      status: isCurrentStage ? "sedang" : "selesai",
      // Skor hanya dipertahankan bila tahap Tes WA sudah lewat.
      score: stage === "tes_wa" && idx > 2 ? (cur?.score ?? null) : null,
      notes: cur?.notes ?? "",
    });
  }
  const interviews =
    idx >= 3
      ? currentInterviews
      : currentInterviews.filter((w) => w.hasil !== "belum dinilai");
  return { status: prevStatus, dropReason: "", dropStage: "", steps, interviews };
}

/**
 * Boleh dibatalkan? Hanya entri bukan-pembalik terbaru yang belum
 * dibalik per pelamar (latestId dihitung dari entri yang layak,
 * dokumen pembalik tidak mengunci rantai), belum pernah
 * dibalik, dan bukan entri pembalik itu sendiri. Mengembalikan pesan
 * penolakan yang jelas, atau null bila boleh. (Di server ditambah
 * indeks unik reversal_of: klik dobel bersamaan tetap hanya satu
 * dokumen pembalik yang tercatat.)
 */
export function undoRejection(input: {
  entryId: number;
  latestId: number;
  alreadyReversed: boolean;
  isReversal: boolean;
  prevStatus: string;
}): string | null {
  if (input.isReversal)
    return "Entri ini adalah dokumen pembalik — tidak bisa dibatalkan lagi. Buat keputusan baru bila perlu.";
  if (input.alreadyReversed)
    return "Keputusan ini sudah dibatalkan sebelumnya — tidak dibalik dua kali.";
  if (input.entryId !== input.latestId)
    return "Hanya keputusan terbaru pelamar ini yang bisa dibatalkan. Batalkan keputusan sesudahnya dulu.";
  if (!input.prevStatus)
    return "Keputusan ini tidak punya status sebelumnya — tidak bisa dibatalkan.";
  return null;
}

/** Field data pelamar yang boleh dikoreksi berlog lama→baru. */
export const CORRECTABLE_FIELDS = [
  { key: "nama", label: "Nama" },
  { key: "noWa", label: "No WA" },
  { key: "email", label: "Email" },
  { key: "domisili", label: "Domisili" },
  { key: "posisi", label: "Posisi dilamar" },
  { key: "simC", label: "SIM C aktif" },
  { key: "gaji", label: "Kisaran gaji" },
] as const;

export type CorrectableKey = (typeof CORRECTABLE_FIELDS)[number]["key"];

/** Selisih koreksi lama→baru; kosong = tidak ada yang berubah. */
export function correctionDiff(
  before: Record<string, string>,
  after: Record<string, string>,
): Array<{ key: string; label: string; lama: string; baru: string }> {
  const diff: Array<{ key: string; label: string; lama: string; baru: string }> = [];
  for (const f of CORRECTABLE_FIELDS) {
    const lama = (before[f.key] ?? "").trim();
    const baru = (after[f.key] ?? "").trim();
    if (lama !== baru) diff.push({ key: f.key, label: f.label, lama, baru });
  }
  return diff;
}
