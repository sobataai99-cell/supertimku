/**
 * Uji lokal standar pembalikan SuperTimKu — simulasi in-memory
 * memakai logika murni src/lib/reversal.ts (planRestore,
 * undoRejection, correctionDiff, legacySnapshot). TIDAK menyentuh
 * database live. Jalankan: npx tsx scripts/test-reversal.ts
 *
 * Skenario: keputusan Lanjut → Tes WA skor 4 → jadwal wawancara →
 * batalkan jadwal (wawancara DIBATALKAN, skor tetap) → batalkan
 * Tes WA (skor kembali kosong) → batalkan keputusan (status Baru,
 * tahap bersih) → undo kedua ditolak → koreksi No WA → batalkan
 * koreksi (nilai lama kembali) → entri lama tanpa snapshot.
 */
import assert from "node:assert";
import {
  correctionDiff,
  legacySnapshot,
  planRestore,
  undoRejection,
  type ApplicantSnapshot,
  type InterviewSnapshot,
  type StepSnapshot,
} from "../src/lib/reversal";

type State = {
  status: string;
  dropReason: string;
  dropStage: string;
  fields: Record<string, string>;
  steps: StepSnapshot[];
  interviews: InterviewSnapshot[];
};
type Log = {
  id: number;
  action: string;
  prevStatus: string;
  snapshot: ApplicantSnapshot | null;
  reversalOf: number | null;
};

const state: State = {
  status: "baru",
  dropReason: "",
  dropStage: "",
  fields: { nama: "Uji", noWa: "081200000001" },
  steps: [],
  interviews: [],
};
const logs: Log[] = [];
let nextId = 1;

function snap(fields?: Record<string, string>): ApplicantSnapshot {
  return {
    status: state.status,
    dropReason: state.dropReason,
    dropStage: state.dropStage,
    ...(fields ? { fields } : {}),
    steps: structuredClone(state.steps),
    interviews: structuredClone(state.interviews),
  };
}
function log(action: string, snapshot: ApplicantSnapshot | null, reversalOf: number | null = null) {
  logs.push({ id: nextId++, action, prevStatus: snapshot?.status ?? state.status, snapshot, reversalOf });
  return logs[logs.length - 1];
}
function setStep(stage: string, status: string, score: number | null, notes: string) {
  const hit = state.steps.find((s) => s.stage === stage);
  if (hit) Object.assign(hit, { status, score, notes });
  else state.steps.push({ stage, status, score, notes });
}
function undo(entry: Log, reason: string): string | null {
  assert.ok(reason.trim(), "alasan wajib");
  const reversedIds = new Set(logs.map((l) => l.reversalOf).filter((v) => v !== null));
  const eligible = logs.filter((l) => l.reversalOf === null && !reversedIds.has(l.id));
  const rejection = undoRejection({
    entryId: entry.id,
    latestId: eligible.length ? Math.max(...eligible.map((l) => l.id)) : -1,
    alreadyReversed: logs.some((l) => l.reversalOf === entry.id),
    isReversal: entry.reversalOf !== null,
    prevStatus: entry.prevStatus,
  });
  if (rejection) return rejection;
  const snapshot =
    entry.snapshot ?? legacySnapshot(entry.prevStatus, state.steps, state.interviews);
  const plan = planRestore(snapshot, state.steps, state.interviews);
  state.status = snapshot.status;
  state.dropReason = snapshot.dropReason;
  state.dropStage = snapshot.dropStage;
  Object.assign(state.fields, snapshot.fields ?? {});
  state.steps = state.steps.filter((s) => !plan.stepsDeleteStages.includes(s.stage));
  for (const step of plan.stepsRestore) setStep(step.stage, step.status, step.score, step.notes);
  for (const id of plan.interviewsCancelIds) {
    const w = state.interviews.find((x) => x.id === id)!;
    w.hasil = "dibatalkan";
    w.hasilCatatan = `Dibatalkan: ${reason}`;
  }
  for (const w of plan.interviewsRestore) {
    const hit = state.interviews.find((x) => x.id === w.id)!;
    hit.hasil = w.hasil;
    hit.hasilCatatan = w.hasilCatatan;
  }
  log(`Batalkan: ${entry.action}`, null, entry.id);
  return null;
}

// 1) Keputusan Lanjut ke Screening
const d1 = log("Keputusan HRD: Lanjut", snap());
state.status = "tes_wa";
setStep("berkas", "selesai", null, "Berkas lolos");
setStep("rekomendasi", "selesai", null, "Rekomendasi dibaca");
setStep("tes_wa", "sedang", null, "Masuk antrean Tes WA");

// 2) Tes WA selesai skor 4
const d2 = log("Tes WA selesai", snap());
setStep("tes_wa", "selesai", 4, "Rata-rata 4.0/5");

// 3) Jadwal wawancara
const d3 = log("Wawancara dijadwalkan", snap());
state.status = "wawancara";
state.interviews.push({ id: 1, hasil: "belum dinilai", hasilCatatan: "" });
setStep("wawancara", "sedang", null, "Dijadwalkan");

// Undo bukan entri terbaru -> ditolak
assert.match(undo(d2, "coba") ?? "", /terbaru/);

// 4) Batalkan jadwal: status tes_wa, wawancara DIBATALKAN tetap ada, skor 4 tetap
assert.equal(undo(d3, "Jadwal bentrok"), null);
assert.equal(state.status, "tes_wa");
assert.equal(state.interviews[0].hasil, "dibatalkan");
assert.equal(state.steps.find((s) => s.stage === "tes_wa")?.score, 4);
assert.equal(state.steps.some((s) => s.stage === "wawancara"), false);

// 5) Rantai lanjut: batalkan Tes WA (skor kosong), lalu keputusan
//    (status Baru, tahap bersih). Dokumen pembalik tidak mengunci.
assert.equal(undo(d2, "Skor salah input"), null);
assert.equal(state.steps.find((s) => s.stage === "tes_wa")?.score, null);
assert.equal(state.steps.find((s) => s.stage === "tes_wa")?.status, "sedang");
assert.match(undo(d2, "lagi") ?? "", /sudah dibatalkan/);
const reversal = logs[logs.length - 1];
assert.match(undo(reversal, "lagi") ?? "", /dokumen pembalik/);
assert.equal(undo(d1, "Kandidat mundur"), null);
assert.equal(state.status, "baru");
assert.equal(state.steps.length, 0);
assert.equal(state.interviews[0].hasil, "dibatalkan"); // history tetap terbaca

// Koreksi data berlog lama->baru, lalu dibatalkan
const before = { ...state.fields };
const diff = correctionDiff(before, { ...before, noWa: "081200000099" });
assert.deepEqual(diff, [{ key: "noWa", label: "No WA", lama: "081200000001", baru: "081200000099" }]);
const e3 = log("Koreksi data pelamar", snap({ noWa: before.noWa }));
state.fields.noWa = "081200000099";
assert.equal(undo(e3, "Nomor lama ternyata benar"), null);
assert.equal(state.fields.noWa, "081200000001");
// koreksi tanpa perubahan -> diff kosong (server menolak menyimpan)
assert.equal(correctionDiff(before, before).length, 0);

// Entri lama tanpa snapshot: kembali ke baru membersihkan tahap+skor+jadwal pending
state.status = "wawancara";
state.steps = [
  { stage: "berkas", status: "selesai", score: null, notes: "" },
  { stage: "tes_wa", status: "selesai", score: 3, notes: "" },
  { stage: "wawancara", status: "sedang", score: null, notes: "" },
];
state.interviews = [{ id: 7, hasil: "belum dinilai", hasilCatatan: "" }];
const legacy = legacySnapshot("baru", state.steps, state.interviews);
const plan = planRestore(legacy, state.steps, state.interviews);
assert.deepEqual(plan.stepsDeleteStages.sort(), ["berkas", "tes_wa", "wawancara"]);
assert.deepEqual(plan.interviewsCancelIds, [7]);

console.log("OK — semua uji pembalikan lulus:");
console.log("- keputusan->Tes WA->jadwal->batal jadwal: status/skor konsisten, wawancara DIBATALKAN tetap terbaca");
console.log("- batal Tes WA: skor kembali kosong; undo kedua & batal pembalik ditolak jelas");
console.log("- koreksi No WA lama->baru tercatat dan bisa dibalik ke nilai lama");
console.log("- entri lama tanpa snapshot: tahap/skor/jadwal pending dibersihkan dari status sebelumnya");
