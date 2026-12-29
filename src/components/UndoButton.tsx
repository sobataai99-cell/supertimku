"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { undoDecision } from "@/app/actions";

/**
 * Tombol Batalkan + pop-up konfirmasi gaya ERP (standar pembalikan
 * 2026-12-29): pop-up di tengah halaman, kepala gradien biru,
 * ringkasan yang akan berbalik, alasan wajib, tombol Batal/Proses
 * menempel di bawah, tidak tertutup klik luar, gagal validasi
 * pop-up tetap terbuka, tombol nonaktif selama proses (anti dobel
 * klik — di server juga dijaga indeks unik reversal_of).
 */
export default function UndoButton({
  logId,
  label,
  actionLabel,
  applicantName,
}: {
  logId: number;
  label: string;
  actionLabel?: string;
  applicantName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function undo() {
    if (!reason.trim()) {
      setMsg("Alasan pembatalan wajib diisi.");
      return;
    }
    setBusy(true);
    setMsg("");
    const res = await undoDecision(logId, reason.trim());
    setBusy(false);
    if (res.ok) {
      setOpen(false);
      window.location.reload();
    } else {
      setMsg(res.error ?? "Gagal membatalkan.");
    }
  }

  return (
    <span className="shrink-0 text-right">
      <button
        type="button"
        disabled={busy}
        onClick={() => setOpen(true)}
        className="rounded-full border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
      >
        {label}
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 sm:items-center sm:p-4">
            <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden bg-white shadow-xl sm:rounded-xl">
              <div className="bg-gradient-to-r from-blue-900 to-blue-700 px-5 py-4 text-white">
                <p className="font-bold">Batalkan Keputusan</p>
                <p className="text-xs text-blue-100">
                  {applicantName ? `${applicantName} • ` : ""}
                  {actionLabel ?? "Keputusan HRD"}
                </p>
              </div>
              <div className="flex-1 overflow-y-auto px-5 py-4 text-sm">
                <p>Yang akan berbalik dalam satu kesatuan:</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
                  <li>Status pelamar kembali ke sebelum keputusan ini.</li>
                  <li>Tahap screening &amp; skor Tes WA dipulihkan seperti sebelumnya.</li>
                  <li>
                    Jadwal wawancara yang lahir dari keputusan ini ditandai
                    DIBATALKAN (tetap terbaca, tidak dihapus).
                  </li>
                  <li>Keputusan asal tetap ada di riwayat, terhubung ke pembatalan ini.</li>
                </ul>
                <label className="mt-4 block font-semibold">
                  Alasan pembatalan (wajib)
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={3}
                    placeholder="Contoh: Salah klik, kandidat masih dipertimbangkan"
                    className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 font-normal"
                  />
                </label>
                {msg && <p className="mt-2 font-semibold text-red-700">{msg}</p>}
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
                  onClick={undo}
                  className="rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50"
                >
                  {busy ? "Membatalkan…" : "Proses Pembatalan"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
}
