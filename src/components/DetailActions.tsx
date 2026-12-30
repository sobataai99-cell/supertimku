"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import type { Applicant, InterviewRow } from "@/lib/data";
import { waChatLink } from "@/lib/data";
import { CORRECTABLE_FIELDS } from "@/lib/reversal";
import {
  advanceStage,
  correctApplicantData,
  recordInterviewResult,
  saveDecision,
  scheduleInterview,
  type AdvanceTarget,
} from "@/app/actions";

/**
 * Keputusan & tahapan HRD di halaman detail. Semua tersimpan di database
 * Neon (Server Action) — tidak ada lagi localStorage. Alasan "Tidak
 * Dilanjutkan" wajib; jadwal wawancara wajib berisi tanggal, jam, alamat.
 */
export default function DetailActions({
  applicant,
  interviews,
  dbConnected,
}: {
  applicant: Applicant;
  interviews: InterviewRow[];
  dbConnected: boolean;
}) {
  const [decision, setDecision] = useState<string>(
    ["tes_wa", "wawancara", "percobaan", "kontrak", "dipilih"].includes(applicant.status)
      ? "lanjut"
      : applicant.status === "cadangan"
        ? "cadangan"
        : applicant.status === "gugur"
          ? "tidak"
          : "",
  );
  const [reason, setReason] = useState(applicant.dropReason ?? "");
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [tanggal, setTanggal] = useState("");
  const [jam, setJam] = useState("10:00");
  const [alamat, setAlamat] = useState("PT Inpack Solution, Surabaya");
  const [jadwalCatatan, setJadwalCatatan] = useState("");
  const [waDraft, setWaDraft] = useState("");
  const [hasilCatatan, setHasilCatatan] = useState("");

  const latestInterview = interviews[interviews.length - 1];
  const status = applicant.status;

  async function run(fn: () => Promise<{ ok: boolean; error?: string; waDraft?: string }>, okMsg: string) {
    setError("");
    setSaved("");
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (res.ok) {
      setSaved(okMsg);
      if (res.waDraft) setWaDraft(res.waDraft);
      setTimeout(() => window.location.reload(), 900);
    } else {
      setError(res.error ?? "Gagal menyimpan.");
    }
  }

  async function save(next: string) {
    // Audit isian mati 2026-12-31: sebelumnya klik "Tidak Dilanjutkan"
    // langsung divalidasi SEBELUM keputusan dipilih, padahal kolom
    // alasan hanya tampil sesudah dipilih — alasannya tidak pernah
    // bisa diisi dan keputusan tidak pernah bisa disimpan. Sekarang
    // klik pertama memilih + menampilkan kolom alasan, tombol
    // "Simpan Keputusan" di bawah kolom yang menyimpan.
    if (next === "tidak" && !reason.trim()) {
      setDecision("tidak");
      setError("Isi alasan tidak dilanjutkan di bawah, lalu tekan Simpan Keputusan.");
      return;
    }
    setDecision(next);
    await run(
      () => saveDecision(applicant.id, next as "lanjut" | "cadangan" | "tidak", next === "tidak" ? reason : ""),
      next === "lanjut"
        ? "Keputusan tersimpan di database — kandidat masuk antrean Screening, terlihat di semua perangkat."
        : next === "cadangan"
          ? "Keputusan tersimpan di database — kandidat masuk daftar Cadangan."
          : "Keputusan tersimpan di database — kandidat ditandai Tidak Dilanjutkan.",
    );
  }

  async function advance(target: AdvanceTarget, label: string) {
    await run(() => advanceStage(applicant.id, target), `Tersimpan — kandidat lanjut ke ${label}.`);
  }

  async function schedule() {
    await run(
      () => scheduleInterview(applicant.id, { tanggal, jam, alamat, catatan: jadwalCatatan }),
      "Wawancara dijadwalkan dan status kandidat menjadi Wawancara.",
    );
  }

  async function recordResult(hasil: "lolos" | "tidak") {
    if (!latestInterview) return;
    await run(
      () => recordInterviewResult(latestInterview.id, applicant.id, hasil, hasilCatatan),
      `Hasil wawancara tercatat: ${hasil === "lolos" ? "Lolos" : "Tidak lolos"}.`,
    );
  }

  const disabled = busy || !dbConnected;

  return (
    <div className="space-y-4">
      {!dbConnected && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Mode arsip — database belum terhubung, jadi keputusan dan jadwal tidak bisa disimpan.
        </p>
      )}

      <div>
        <p className="text-sm font-bold">Keputusan HRD</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={disabled} onClick={() => save("lanjut")} className={`rounded-full px-4 py-2 text-sm font-bold disabled:opacity-50 ${decision === "lanjut" ? "bg-emerald-700 text-white" : "border border-line bg-white"}`}>
            Lanjut ke Screening
          </button>
          <button type="button" disabled={disabled} onClick={() => save("cadangan")} className={`rounded-full px-4 py-2 text-sm font-bold disabled:opacity-50 ${decision === "cadangan" ? "bg-amber-600 text-white" : "border border-line bg-white"}`}>
            Cadangan
          </button>
          <button type="button" disabled={disabled} onClick={() => save("tidak")} className={`rounded-full px-4 py-2 text-sm font-bold disabled:opacity-50 ${decision === "tidak" ? "bg-red-700 text-white" : "border border-line bg-white"}`}>
            Tidak Dilanjutkan
          </button>
        </div>
        {decision === "tidak" && (
          <label className="mt-2 block text-sm font-semibold">
            Alasan tidak dilanjutkan (wajib)
            <input
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError("");
              }}
              placeholder="Contoh: Tidak memenuhi SIM C untuk Gudang"
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 font-normal"
            />
            <button
              type="button"
              disabled={disabled}
              onClick={() => save("tidak")}
              className="mt-2 rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50"
            >
              Simpan Keputusan: Tidak Dilanjutkan
            </button>
          </label>
        )}
      </div>

      {(status === "tes_wa" || status === "layak" || status === "wawancara") && (
        <div className="rounded-xl bg-ivory p-3">
          <p className="text-sm font-bold">Jadwalkan Wawancara</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <label className="text-xs font-semibold">
              Tanggal
              <input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm font-normal" />
            </label>
            <label className="text-xs font-semibold">
              Jam
              <input type="time" value={jam} onChange={(e) => setJam(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm font-normal" />
            </label>
          </div>
          <label className="mt-2 block text-xs font-semibold">
            Alamat wawancara
            <input value={alamat} onChange={(e) => setAlamat(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm font-normal" />
          </label>
          <label className="mt-2 block text-xs font-semibold">
            Catatan (opsional)
            <input value={jadwalCatatan} onChange={(e) => setJadwalCatatan(e.target.value)} placeholder="Mis. bawa CV asli" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm font-normal" />
          </label>
          <button type="button" disabled={disabled} onClick={schedule} className="mt-2 rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50">
            Simpan Jadwal Wawancara
          </button>
          {waDraft && (
            <div className="mt-2 rounded-lg bg-white p-3 text-xs leading-relaxed">
              <p className="font-bold">Draf undangan WA:</p>
              <p className="mt-1">“{waDraft}”</p>
              <a
                href={waChatLink(applicant, waDraft)}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block rounded-full bg-charcoal px-3 py-1.5 text-xs font-bold text-white"
              >
                Kirim Undangan via WA →
              </a>
            </div>
          )}
        </div>
      )}

      {latestInterview && latestInterview.hasil === "belum dinilai" && status === "wawancara" && (
        <div className="rounded-xl bg-ivory p-3">
          <p className="text-sm font-bold">Hasil Wawancara</p>
          <p className="text-xs text-muted">
            Jadwal: {latestInterview.tanggal} pukul {latestInterview.jam} — {latestInterview.alamat}
          </p>
          <input
            value={hasilCatatan}
            onChange={(e) => setHasilCatatan(e.target.value)}
            placeholder="Catatan hasil wawancara…"
            className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
          />
          <div className="mt-2 flex gap-2">
            <button type="button" disabled={disabled} onClick={() => recordResult("lolos")} className="rounded-full bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
              Lolos Wawancara
            </button>
            <button type="button" disabled={disabled} onClick={() => recordResult("tidak")} className="rounded-full bg-red-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
              Tidak Lolos
            </button>
          </div>
        </div>
      )}

      {status === "wawancara" && (
        <button type="button" disabled={disabled} onClick={() => advance("percobaan", "Masa Percobaan")} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50">
          Lanjut ke Masa Percobaan →
        </button>
      )}
      {status === "percobaan" && (
        <button type="button" disabled={disabled} onClick={() => advance("kontrak", "Kontrak Kerja")} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50">
          Lanjut ke Kontrak Kerja →
        </button>
      )}
      {status === "kontrak" && (
        <button type="button" disabled={disabled} onClick={() => advance("dipilih", "Dipilih")} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
          Tandai Dipilih (Kontrak Ditandatangani) ✓
        </button>
      )}

      {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
      {saved && <p className="text-sm font-semibold text-emerald-700">{saved}</p>}
      {busy && <p className="text-sm text-muted">Menyimpan…</p>}
      <div>
        <a
          href={waChatLink(applicant, "Apakah Anda masih berminat dan bisa hadir untuk tahap berikutnya?")}
          target="_blank"
          rel="noreferrer"
          className="inline-block rounded-full bg-charcoal px-4 py-2 text-sm font-bold text-white"
        >
          Chat WhatsApp Pelamar
        </a>
      </div>
      <KoreksiData applicant={applicant} disabled={!dbConnected} />
    </div>
  );
}

/**
 * Koreksi data pelamar (standar pembalikan): pop-up tengah gaya ERP,
 * alasan wajib, perubahan tercatat lama→baru di riwayat dan bisa
 * dibatalkan. Tombol tambahan — posisi tombol lama tidak diubah.
 */
function KoreksiData({ applicant, disabled }: { applicant: Applicant; disabled: boolean }) {
  const initial: Record<string, string> = {
    nama: applicant.nama,
    noWa: applicant.noWa,
    email: applicant.email,
    domisili: applicant.domisili,
    posisi: applicant.posisi,
    simC: applicant.simC,
    gaji: applicant.gaji,
  };
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState(initial);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!reason.trim()) {
      setMsg("Alasan koreksi wajib diisi.");
      return;
    }
    setBusy(true);
    setMsg("");
    const res = await correctApplicantData(applicant.id, fields, reason.trim());
    setBusy(false);
    if (res.ok) {
      setOpen(false);
      window.location.reload();
    } else {
      setMsg(res.error ?? "Gagal menyimpan koreksi.");
    }
  }

  return (
    <div>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setFields(initial);
          setReason("");
          setMsg("");
          setOpen(true);
        }}
        className="rounded-full border border-blue-800 bg-white px-4 py-2 text-sm font-bold text-blue-800 hover:bg-blue-50 disabled:opacity-50"
      >
        Koreksi Data
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 sm:items-center sm:p-4">
            <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden bg-white shadow-xl sm:rounded-xl">
              <div className="bg-gradient-to-r from-blue-900 to-blue-700 px-5 py-4 text-white">
                <p className="font-bold">Koreksi Data Pelamar</p>
                <p className="text-xs text-blue-100">
                  {applicant.nama} ({applicant.id}) — perubahan tercatat lama→baru
                </p>
              </div>
              <div className="flex-1 overflow-y-auto px-5 py-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {CORRECTABLE_FIELDS.map((f) => (
                    <label key={f.key} className="text-xs font-semibold">
                      {f.label}
                      <input
                        value={fields[f.key] ?? ""}
                        onChange={(e) => setFields((v) => ({ ...v, [f.key]: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm font-normal"
                      />
                    </label>
                  ))}
                </div>
                <label className="mt-4 block text-sm font-semibold">
                  Alasan koreksi (wajib)
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={2}
                    placeholder="Contoh: Nomor WA salah ketik di form"
                    className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 font-normal"
                  />
                </label>
                {msg && <p className="mt-2 text-sm font-semibold text-red-700">{msg}</p>}
              </div>
              <div className="flex justify-end gap-2 border-t border-line bg-white px-5 py-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setOpen(false)}
                  className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-bold disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={save}
                  className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
                >
                  {busy ? "Menyimpan…" : "Simpan Koreksi"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
