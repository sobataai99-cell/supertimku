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
) {
  if (!db) return;
  await db.insert(schema.activityLog).values({ applicantId, actor, action, note, prevStatus, newStatus });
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
  const filled = Object.entries(input.scores).filter(([, v]) => v !== "");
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
    const detail = [
      `Rata-rata ${avg.toFixed(1)}/5`,
      ...filled.map(([k, v]) => `${k}: ${v}`),
      input.note,
    ]
      .filter(Boolean)
      .join(" | ");
    await recordStep(applicantId, "tes_wa", "selesai", avgRounded, detail);
    await logActivity(
      applicantId,
      actor,
      "Tes WA selesai",
      detail,
      await currentStatus(applicantId),
      await currentStatus(applicantId),
    );
    revalidateAll(applicantId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Gagal menyimpan" };
  }
}

/**
 * Batalkan satu keputusan: kembalikan status pelamar ke prev_status yang
 * tercatat di activity_log. Hanya entri terbaru per pelamar yang bisa
 * dibatalkan (tombol di /riwayat hanya aktif untuk entri itu).
 */
export async function undoDecision(logId: number): Promise<Result> {
  if (!db) return { ok: false, error: "Database belum terhubung." };
  try {
    await requireHrd();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Belum login." };
  }
  try {
    const rows = await db.select().from(schema.activityLog).where(eq(schema.activityLog.id, logId)).limit(1);
    if (rows.length === 0) return { ok: false, error: "Riwayat tidak ditemukan." };
    const entry = rows[0];
    if (!entry.prevStatus) return { ok: false, error: "Keputusan ini tidak punya status sebelumnya — tidak bisa dibatalkan." };
    const latest = await db.select().from(schema.activityLog).where(eq(schema.activityLog.applicantId, entry.applicantId));
    const maxId = Math.max(...latest.map((r) => r.id));
    if (maxId !== logId) {
      return { ok: false, error: "Hanya keputusan terbaru pelamar ini yang bisa dibatalkan." };
    }
    const actor = await actorName();
    const cur = await currentStatus(entry.applicantId);
    await db
      .update(schema.applicants)
      .set({ status: entry.prevStatus, dropReason: "", dropStage: "" })
      .where(eq(schema.applicants.id, entry.applicantId));
    await logActivity(
      entry.applicantId,
      actor,
      `Batalkan keputusan: "${entry.action}"`,
      `Status dikembalikan dari "${cur}" ke "${entry.prevStatus}".`,
      cur,
      entry.prevStatus,
    );
    revalidateAll(entry.applicantId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Gagal membatalkan" };
  }
}

export async function getCurrentUser() {
  return getSessionUser();
}
