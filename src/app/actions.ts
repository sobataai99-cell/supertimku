"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq, and } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  actorName,
  createSession,
  destroySession,
  getSessionUser,
  requireHrd,
  setSessionCookie,
  verifyPin,
} from "@/lib/auth";
import type { ApplicantStatus } from "@/lib/data";
import { formatWaTestDetail, WA_TEST_IDS } from "@/lib/wa-test";
import {
  correctionDiff,
  legacySnapshot,
  parseSnapshot,
  planRestore,
  undoRejection,
  type ApplicantSnapshot,
} from "@/lib/reversal";

type Result = { ok: boolean; error?: string };

function revalidateAll(applicantId?: string) {
  revalidatePath("/");
  revalidatePath("/pelamar");
  revalidatePath("/screening");
  revalidatePath("/riwayat");
  if (applicantId) revalidatePath(`/pelamar/${applicantId}`);
}

/* ---------------- Login / logout ---------------- */

export async function loginAction(
  _prev: { ok: boolean; error?: string },
  formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const pin = String(formData.get("pin") ?? "");
  if (!username || !pin) return { ok: false, error: "Isi username dan PIN." };
  if (!db) return { ok: false, error: "Database belum terhubung — login belum bisa. Hubungi koordinator (lihat DEPLOY_NOTES.md)." };
  const rows = await db.select().from(schema.users).where(eq(schema.users.username, username)).limit(1);
  if (rows.length === 0 || rows[0].aktif !== 1) {
    return { ok: false, error: "Username atau PIN salah." };
  }
  const good = await verifyPin(pin, rows[0].pinHash);
  if (!good) return { ok: false, error: "Username atau PIN salah." };
  const token = await createSession(rows[0].id);
  await setSessionCookie(token);
  redirect("/");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

/* ---------------- Keputusan & tahapan ---------------- */

export type Decision = "lanjut" | "cadangan" | "tidak";

/** Catat satu langkah tahap di screening_steps (upsert per tahap). */
async function recordStep(
  applicantId: string,
  stage: string,
  status: "selesai" | "sedang" | "belum",
  score: number | null,
  notes: string,
) {
  if (!db) return;
  const existing = await db
    .select()
    .from(schema.screeningSteps)
    .where(
      and(
        eq(schema.screeningSteps.applicantId, applicantId),
        eq(schema.screeningSteps.stage, stage),
      ),
    )
    .limit(1);
  if (existing.length > 0) {
    await db
      .update(schema.screeningSteps)
      .set({ status, score, notes, updatedAt: new Date() })
      .where(eq(schema.screeningSteps.id, existing[0].id));
  } else {
    await db.insert(schema.screeningSteps).values({ applicantId, stage, status, score, notes });
  }
}

async function logActivity(
  applicantId: string,
  actor: string,
  action: string,
  note: string,
  prevStatus: string,
  newStatus: string,
  snapshot?: ApplicantSnapshot,
  reversalOf?: number,
) {
  if (!db) return;
  await db.insert(schema.activityLog).values({
    applicantId,
    actor,
    action,
    note,
    prevStatus,
    newStatus,
    snapshot: snapshot ? JSON.stringify(snapshot) : "",
    reversalOf: reversalOf ?? null,
  });
}

/**
 * Snapshot keadaan pelamar SEBELUM aksi (standar pembalikan
 * 2026-12-29): status + alasan gugur + seluruh tahap screening
 * (termasuk skor Tes WA) + jadwal/hasil wawancara. Disimpan di
 * activity_log.snapshot supaya Batalkan memulihkan seluruh rantai
 * persis, bukan hanya status.
 */
async function captureSnapshot(
  applicantId: string,
  fields?: Record<string, string>,
): Promise<ApplicantSnapshot> {
  const rows = await db!
    .select()
    .from(schema.applicants)
    .where(eq(schema.applicants.id, applicantId))
    .limit(1);
  const a = rows[0];
  const steps = await db!
    .select()
    .from(schema.screeningSteps)
    .where(eq(schema.screeningSteps.applicantId, applicantId));
  const interviews = await db!
    .select()
    .from(schema.interviews)
    .where(eq(schema.interviews.applicantId, applicantId));
  return {
    status: a?.status ?? "",
    dropReason: a?.dropReason ?? "",
    dropStage: a?.dropStage ?? "",
    ...(fields ? { fields } : {}),
    steps: steps.map((r) => ({
      stage: r.stage,
      status: r.status,
      score: r.score,
      notes: r.notes,
    })),
    interviews: interviews.map((r) => ({
      id: r.id,
      hasil: r.hasil,
      hasilCatatan: r.hasilCatatan,
    })),
  };
}

async function currentStatus(applicantId: string): Promise<string> {
  const rows = await db!
    .select({ status: schema.applicants.status })
    .from(schema.applicants)
    .where(eq(schema.applicants.id, applicantId))
    .limit(1);
  return rows[0]?.status ?? "";
}

/**
 * Keputusan HRD dari halaman detail pelamar. Menulis ke Neon
 * (applicants + activity_log + screening_steps) supaya keputusan
 * terlihat sama di semua perangkat. Tanpa DATABASE_URL -> ok:false
 * (tidak ada lagi simpanan localStorage diam-diam).
 * Alasan "Tidak Dilanjutkan" WAJIB diisi — divalidasi di server.
 */
export async function saveDecision(
  applicantId: string,
  decision: Decision,
  reason: string,
): Promise<Result> {
  if (!db) return { ok: false, error: "Database belum terhubung — keputusan tidak bisa disimpan." };
  try {
    await requireHrd();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Belum login." };
  }
  if (decision === "tidak" && !reason.trim()) {
    return { ok: false, error: "Alasan 'Tidak Dilanjutkan' wajib diisi." };
  }
  const status: ApplicantStatus =
    decision === "lanjut" ? "tes_wa" : decision === "cadangan" ? "cadangan" : "gugur";
  try {
    const actor = await actorName();
    const prev = await currentStatus(applicantId);
    const snapshot = await captureSnapshot(applicantId);
    await db
      .update(schema.applicants)
      .set({
        status,
        dropReason: decision === "tidak" ? reason.trim() : "",
        dropStage: decision === "tidak" ? "screening_awal" : "",
      })
      .where(eq(schema.applicants.id, applicantId));
    await recordStep(applicantId, "berkas", "selesai", null, "Berkas lolos — keputusan HRD.");
    await recordStep(
      applicantId,
      "rekomendasi",
      "selesai",
      null,
      "Rekomendasi (dari Sheet) sudah dibaca.",
    );
    if (decision === "lanjut") {
      await recordStep(applicantId, "tes_wa", "sedang", null, "Masuk antrean Tes WA.");
    }
    await logActivity(
      applicantId,
      actor,
      decision === "lanjut"
        ? "Keputusan HRD: Lanjut ke Screening"
        : decision === "cadangan"
          ? "Keputusan HRD: Cadangan"
          : "Keputusan HRD: Tidak Dilanjutkan",
      reason.trim(),
      prev,
      status,
      snapshot,
    );
    revalidateAll(applicantId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Gagal menyimpan" };
  }
}

export type AdvanceTarget = "wawancara" | "percobaan" | "kontrak" | "dipilih";

/** Pindah kandidat ke tahap berikutnya (Wawancara / Percobaan / Kontrak / Dipilih). */
export async function advanceStage(
  applicantId: string,
  target: AdvanceTarget,
  note = "",
): Promise<Result> {
  if (!db) return { ok: false, error: "Database belum terhubung — tahap tidak bisa diubah." };
  try {
    await requireHrd();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Belum login." };
  }
  const allowed: Record<AdvanceTarget, ApplicantStatus[]> = {
    wawancara: ["tes_wa", "layak"],
    percobaan: ["wawancara"],
    kontrak: ["percobaan"],
    dipilih: ["kontrak", "percobaan"],
  };
  try {
    const actor = await actorName();
    const prev = await currentStatus(applicantId);
    if (!allowed[target].includes(prev as ApplicantStatus)) {
      return {
        ok: false,
        error: `Tidak bisa pindah ke ${target} dari status "${prev}". Urutan tahap: Tes WA → Wawancara → Masa Percobaan → Kontrak → Dipilih.`,
      };
    }
    const snapshot = await captureSnapshot(applicantId);
    const stageMap: Record<AdvanceTarget, string> = {
      wawancara: "wawancara",
      percobaan: "percobaan",
      kontrak: "kontrak",
      dipilih: "kontrak",
    };
    await db
      .update(schema.applicants)
      .set({ status: target, dropReason: "", dropStage: "" })
      .where(eq(schema.applicants.id, applicantId));
    await recordStep(applicantId, stageMap[target], "selesai", null, note || `Lanjut ke ${target}.`);
    if (target === "dipilih") {
      await recordStep(applicantId, "kontrak", "selesai", null, "Kontrak ditandatangani — Dipilih.");
    }
    await logActivity(
      applicantId,
      actor,
      `Lanjut ke ${target === "dipilih" ? "Dipilih" : target === "wawancara" ? "Wawancara" : target === "percobaan" ? "Masa Percobaan" : "Kontrak Kerja"}`,
      note,
      prev,
      target,
      snapshot,
    );
    revalidateAll(applicantId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Gagal menyimpan" };
  }
}

/** Jadwalkan wawancara (tanggal + jam + alamat wajib) + draf undangan WA. */
export async function scheduleInterview(
  applicantId: string,
  input: { tanggal: string; jam: string; alamat: string; catatan: string },
): Promise<Result & { waDraft?: string }> {
  if (!db) return { ok: false, error: "Database belum terhubung — jadwal tidak bisa disimpan." };
  try {
    await requireHrd();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Belum login." };
  }
  if (!input.tanggal || !input.jam || !input.alamat.trim()) {
    return { ok: false, error: "Tanggal, jam, dan alamat wawancara wajib diisi." };
  }
  try {
    const actor = await actorName();
    const prev = await currentStatus(applicantId);
    const snapshot = await captureSnapshot(applicantId);
    await db.insert(schema.interviews).values({
      applicantId,
      tanggal: input.tanggal,
      jam: input.jam,
      alamat: input.alamat.trim(),
      catatan: input.catatan.trim(),
      hasil: "belum dinilai",
    });
    await db
      .update(schema.applicants)
      .set({ status: "wawancara" })
      .where(eq(schema.applicants.id, applicantId));
    await recordStep(
      applicantId,
      "wawancara",
      "sedang",
      null,
      `Dijadwalkan ${input.tanggal} pukul ${input.jam}, ${input.alamat.trim()}.`,
    );
    await logActivity(
      applicantId,
      actor,
      "Wawancara dijadwalkan",
      `${input.tanggal} pukul ${input.jam} — ${input.alamat.trim()}${input.catatan ? ` (${input.catatan.trim()})` : ""}`,
      prev,
      "wawancara",
      snapshot,
    );
    revalidateAll(applicantId);
    const d = new Date(`${input.tanggal}T00:00:00`);
    const tglIndo = d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    const waDraft = `Halo, terima kasih sudah sampai tahap wawancara di Inpack Solution. Wawancara Anda dijadwalkan ${tglIndo} pukul ${input.jam} di ${input.alamat.trim()}. Mohon hadir tepat waktu dan membawa CV. Terima kasih.`;
    return { ok: true, waDraft };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Gagal menyimpan" };
  }
}

/** Catat hasil wawancara (lolos / tidak lolos) pada jadwal terakhir. */
export async function recordInterviewResult(
  interviewId: number,
  applicantId: string,
  hasil: "lolos" | "tidak",
  catatan: string,
): Promise<Result> {
  if (!db) return { ok: false, error: "Database belum terhubung." };
  try {
    await requireHrd();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Belum login." };
  }
  try {
    const actor = await actorName();
    const snapshot = await captureSnapshot(applicantId);
    await db
      .update(schema.interviews)
      .set({ hasil, hasilCatatan: catatan.trim(), updatedAt: new Date() })
      .where(eq(schema.interviews.id, interviewId));
    await recordStep(
      applicantId,
      "wawancara",
      "selesai",
      null,
      `Hasil wawancara: ${hasil === "lolos" ? "Lolos" : "Tidak lolos"}${catatan ? ` — ${catatan.trim()}` : ""}.`,
    );
    await logActivity(
      applicantId,
      actor,
      `Hasil wawancara: ${hasil === "lolos" ? "Lolos" : "Tidak lolos"}`,
      catatan.trim(),
      await currentStatus(applicantId),
      await currentStatus(applicantId),
      snapshot,
    );
    revalidateAll(applicantId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Gagal menyimpan" };
  }
}

export type WaTestInput = {
  checks: Record<string, boolean>;
  scores: Record<string, string>;
  note: string;
  avg: string;
};

/**
 * Hasil Tes WA dari menu Screening. Skor disimpan skala 1–5 (sama dengan
 * UI) di screening_steps.score. Tes kosong (tanpa satu pun skor) DITOLAK
 * — tidak boleh tersimpan sebagai "selesai".
 */
export async function saveWaTest(
  applicantId: string,
  input: WaTestInput,
): Promise<Result> {
  if (!db) return { ok: false, error: "Database belum terhubung — hasil Tes WA tidak bisa disimpan." };
  try {
    await requireHrd();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Belum login." };
  }
  const filled = Object.entries(input.scores).filter(
    ([k, v]) => v !== "" && (WA_TEST_IDS as readonly string[]).includes(k),
  );
  if (filled.length === 0) {
    return { ok: false, error: "Tes WA masih kosong — isi minimal satu skor (1–5) sebelum menyimpan." };
  }
  const nums = filled.map(([, v]) => Number(v));
  if (nums.some((n) => !Number.isFinite(n) || n < 1 || n > 5)) {
    return { ok: false, error: "Skor Tes WA harus 1–5." };
  }
  const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
  const avgRounded = Math.round(avg);
  try {
    const actor = await actorName();
    const snapshot = await captureSnapshot(applicantId);
    // Checkbox per item ikut tersimpan (audit 2026-12-31: sebelumnya
    // checks dikirim UI tetapi dibuang server — isian mati). Format
    // detail bisa diurai kembali untuk mengisi form Screening.
    const detail = formatWaTestDetail(
      { checks: input.checks, scores: input.scores, note: input.note },
      avg,
    );
    await recordStep(applicantId, "tes_wa", "selesai", avgRounded, detail);
    await logActivity(
      applicantId,
      actor,
      "Tes WA selesai",
      detail,
      await currentStatus(applicantId),
      await currentStatus(applicantId),
      snapshot,
    );
    revalidateAll(applicantId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Gagal menyimpan" };
  }
}

/**
 * Batalkan satu keputusan/koreksi = dokumen pembalik baru (standar
 * pembalikan 2026-12-29), BUKAN hapus/edit entri asal. Satu aksi
 * memulihkan seluruh rantai dari snapshot sebelum aksi asal:
 * status + alasan gugur, tahap screening + skor Tes WA, jadwal
 * wawancara yang lahir dari aksi itu ditandai "dibatalkan" (tetap
 * terbaca), hasil wawancara lama dikembalikan, field data yang
 * dikoreksi kembali ke nilai lama. Alasan pembatalan WAJIB.
 * Hanya entri terbaru per pelamar; entri yang sudah dibalik dan
 * entri pembalik sendiri ditolak jelas; indeks unik reversal_of
 * menolak klik dobel bersamaan di server.
 */
export async function undoDecision(logId: number, reason: string): Promise<Result> {
  if (!db) return { ok: false, error: "Database belum terhubung." };
  try {
    await requireHrd();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Belum login." };
  }
  if (!reason.trim()) return { ok: false, error: "Alasan pembatalan wajib diisi." };
  try {
    const rows = await db.select().from(schema.activityLog).where(eq(schema.activityLog.id, logId)).limit(1);
    if (rows.length === 0) return { ok: false, error: "Riwayat tidak ditemukan." };
    const entry = rows[0];
    const all = await db
      .select()
      .from(schema.activityLog)
      .where(eq(schema.activityLog.applicantId, entry.applicantId));
    // Entri yang boleh dibatalkan = entri bukan-pembalik terbaru
    // yang belum dibalik. Dokumen pembalik tidak mengunci rantai:
    // sesudah membatalkan jadwal, Tes WA sebelumnya tetap bisa
    // dibatalkan, lalu keputusannya.
    const reversedIds = new Set(
      all.map((r) => r.reversalOf).filter((v): v is number => v !== null),
    );
    const eligible = all.filter((r) => r.reversalOf === null && !reversedIds.has(r.id));
    const rejection = undoRejection({
      entryId: logId,
      latestId: eligible.length > 0 ? Math.max(...eligible.map((r) => r.id)) : -1,
      alreadyReversed: all.some((r) => r.reversalOf === logId),
      isReversal: entry.reversalOf !== null,
      prevStatus: entry.prevStatus,
    });
    if (rejection) return { ok: false, error: rejection };

    const actor = await actorName();
    const cur = await currentStatus(entry.applicantId);
    const current = await captureSnapshot(entry.applicantId);
    const snapshot =
      parseSnapshot(entry.snapshot) ??
      legacySnapshot(entry.prevStatus, current.steps, current.interviews);
    const plan = planRestore(snapshot, current.steps, current.interviews);

    // 1) Status + alasan gugur + field data yang dikoreksi.
    await db
      .update(schema.applicants)
      .set({
        status: snapshot.status,
        dropReason: snapshot.dropReason,
        dropStage: snapshot.dropStage,
        ...(snapshot.fields ?? {}),
      })
      .where(eq(schema.applicants.id, entry.applicantId));
    // 2) Tahap screening + skor: pulihkan yang ada di snapshot,
    //    bersihkan tahap yang lahir dari aksi yang dibatalkan.
    for (const stage of plan.stepsDeleteStages) {
      await db
        .delete(schema.screeningSteps)
        .where(
          and(
            eq(schema.screeningSteps.applicantId, entry.applicantId),
            eq(schema.screeningSteps.stage, stage),
          ),
        );
    }
    for (const step of plan.stepsRestore) {
      await recordStep(
        entry.applicantId,
        step.stage,
        step.status as "selesai" | "sedang" | "belum",
        step.score,
        step.notes,
      );
    }
    // 3) Wawancara: yang lahir dari aksi itu ditandai dibatalkan
    //    (tidak dihapus); hasil yang lama dikembalikan persis.
    for (const id of plan.interviewsCancelIds) {
      await db
        .update(schema.interviews)
        .set({
          hasil: "dibatalkan",
          hasilCatatan: `Dibatalkan: ${reason.trim()}`,
          updatedAt: new Date(),
        })
        .where(eq(schema.interviews.id, id));
    }
    for (const w of plan.interviewsRestore) {
      await db
        .update(schema.interviews)
        .set({ hasil: w.hasil, hasilCatatan: w.hasilCatatan, updatedAt: new Date() })
        .where(eq(schema.interviews.id, w.id));
    }
    // 4) Dokumen pembalik tercatat terhubung ke entri asal.
    //    Indeks unik reversal_of: klik dobel kedua gagal di sini
    //    dan dilaporkan sebagai sudah dibatalkan (pemulihan di atas
    //    idempoten — snapshot yang sama, tidak berbalik dua kali).
    try {
      await logActivity(
        entry.applicantId,
        actor,
        `Batalkan keputusan: "${entry.action}"`,
        [
          `Alasan: ${reason.trim()}`,
          `Status dikembalikan dari "${cur}" ke "${snapshot.status}"; tahap screening, skor Tes WA, dan jadwal wawancara dipulihkan dari snapshot sebelum keputusan asal.`,
          plan.interviewsCancelIds.length > 0
            ? `Jadwal wawancara #${plan.interviewsCancelIds.join(", #")} ditandai DIBATALKAN (tetap terbaca di detail).`
            : "",
          entry.snapshot ? "" : "Entri asal belum punya snapshot (sebelum standar pembalikan) — dipulihkan dari status sebelumnya.",
        ]
          .filter(Boolean)
          .join(" "),
        cur,
        snapshot.status,
        undefined,
        logId,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/unique|duplicate/i.test(msg)) {
        return { ok: false, error: "Keputusan ini sudah dibatalkan sebelumnya — tidak dibalik dua kali." };
      }
      throw e;
    }
    revalidateAll(entry.applicantId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Gagal membatalkan" };
  }
}

/**
 * Koreksi data pelamar berlog lama→baru (standar pembalikan:
 * koreksi bukan edit diam-diam). Alasan wajib; nilai lama tersimpan
 * di snapshot + catatan riwayat, jadi koreksi ini sendiri bisa
 * dibatalkan dari /riwayat. Sinkron Sheet tidak menimpa field yang
 * sudah dikoreksi (lihat sheet-sync.ts) — satu sumber kebenaran.
 */
export async function correctApplicantData(
  applicantId: string,
  fields: Record<string, string>,
  reason: string,
): Promise<Result> {
  if (!db) return { ok: false, error: "Database belum terhubung — koreksi tidak bisa disimpan." };
  try {
    await requireHrd();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Belum login." };
  }
  if (!reason.trim()) return { ok: false, error: "Alasan koreksi wajib diisi." };
  try {
    const rows = await db
      .select()
      .from(schema.applicants)
      .where(eq(schema.applicants.id, applicantId))
      .limit(1);
    if (rows.length === 0) return { ok: false, error: "Pelamar tidak ditemukan." };
    const a = rows[0];
    const before: Record<string, string> = {
      nama: a.nama,
      noWa: a.noWa,
      email: a.email,
      domisili: a.domisili,
      posisi: a.posisi,
      simC: a.simC,
      gaji: a.gaji,
    };
    const diff = correctionDiff(before, fields);
    if (diff.length === 0) return { ok: false, error: "Tidak ada data yang berubah — koreksi tidak disimpan." };
    if (diff.some((d) => d.key === "nama" && !d.baru))
      return { ok: false, error: "Nama tidak boleh dikosongkan." };
    const actor = await actorName();
    // Snapshot hanya field yang berubah: pembalikan koreksi
    // mengembalikan field itu saja, dan sinkron Sheet hanya
    // melindungi field itu dari timpa diam-diam.
    const beforeChanged: Record<string, string> = {};
    for (const d of diff) beforeChanged[d.key] = before[d.key];
    const snapshot = await captureSnapshot(applicantId, beforeChanged);
    const set: Record<string, string> = {};
    for (const d of diff) set[d.key] = d.baru;
    await db
      .update(schema.applicants)
      .set(set)
      .where(eq(schema.applicants.id, applicantId));
    await logActivity(
      applicantId,
      actor,
      "Koreksi data pelamar",
      [
        ...diff.map((d) => `${d.label}: "${d.lama || "—"}" → "${d.baru || "—"}"`),
        `Alasan: ${reason.trim()}`,
      ].join(" | "),
      a.status,
      a.status,
      snapshot,
    );
    revalidateAll(applicantId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Gagal menyimpan koreksi" };
  }
}

export async function getCurrentUser() {
  return getSessionUser();
}
