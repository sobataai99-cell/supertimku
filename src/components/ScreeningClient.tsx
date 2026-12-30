"use client";

import { useState } from "react";
import Link from "next/link";
import type { Applicant } from "@/lib/data";
import { STAGES, WA_GREETING, waBusinessLink, waChatLink } from "@/lib/data";
import { ScoreBadge, StatusBadge } from "@/components/ui";
import { saveWaTest } from "@/app/actions";
import type { WaTestData } from "@/lib/wa-test";

const WA_TESTS = [
  { id: "motivasi", label: "Motivasi & komitmen bekerja (1–5)" },
  { id: "tugas", label: "Kesiapan tugas & mulai kerja (1–5)" },
  { id: "masalah", label: "Respons saat ada masalah / teguran (1–5)" },
  { id: "fleksibel", label: "Kerja sama & fleksibilitas lintas bagian (1–5)" },
  { id: "gaji", label: "Ekspektasi & kesiapan gaji (1–5)" },
];

const WA_TEMPLATE = `${WA_GREETING} Terima kasih sudah melamar di Inpack Solution. Saya Ifa, admin rekrutmen. Boleh saya lanjutkan dengan Tes WA singkat? Ada 5 pertanyaan, mohon dijawab sejujur-jujurnya ya.`;

export default function ScreeningClient({
  queue,
  progress,
  existingWa = {},
  dbConnected,
}: {
  queue: Applicant[];
  progress: Record<string, number>;
  /** Hasil Tes WA yang sudah tersimpan per pelamar — form diisi kembali
   *  dari sini, bukan dikosongkan (audit isian mati 2026-12-31). */
  existingWa?: Record<string, WaTestData>;
  dbConnected: boolean;
}) {
  const [savedWa, setSavedWa] = useState<Record<string, WaTestData>>(existingWa);
  const first = queue[0] ? savedWa[queue[0].id] : undefined;
  const [selectedId, setSelectedId] = useState(queue[0]?.id ?? "");
  const [checks, setChecks] = useState<Record<string, boolean>>(first?.checks ?? {});
  const [scores, setScores] = useState<Record<string, string>>(first?.scores ?? {});
  const [note, setNote] = useState(first?.note ?? "");
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const selected = queue.find((a) => a.id === selectedId) ?? queue[0];

  function selectApplicant(id: string) {
    setSelectedId(id);
    const prev = savedWa[id];
    setChecks(prev?.checks ?? {});
    setScores(prev?.scores ?? {});
    setNote(prev?.note ?? "");
    setSaved("");
    setError("");
  }

  if (!selected) {
    return (
      <p className="py-8 text-center text-sm text-muted">
        Belum ada kandidat di antrean Screening. Lanjutkan pelamar dari menu Data Pelamar
        (status Layak Dihubungi atau Tes WA).
      </p>
    );
  }

  const doneCount = WA_TESTS.filter((t) => checks[t.id]).length;
  const filledScores = WA_TESTS.map((t) => Number(scores[t.id] ?? 0)).filter((n) => n > 0);
  const avgScore =
    filledScores.length > 0
      ? (filledScores.reduce((a, b) => a + b, 0) / filledScores.length).toFixed(1)
      : "—";
  const stageIdx = progress[selected.id] ?? -1;

  async function saveResult() {
    setError("");
    setSaved("");
    if (filledScores.length === 0) {
      setError("Tes WA masih kosong — isi minimal satu skor (1–5) sebelum menyimpan. Tes kosong tidak tercatat sebagai selesai.");
      return;
    }
    setBusy(true);
    const res = await saveWaTest(selected.id, { checks, scores, note, avg: avgScore });
    setBusy(false);
    if (res.ok) {
      setSavedWa((m) => ({ ...m, [selected.id]: { checks, scores, note } }));
      setSaved(`Hasil Tes WA ${selected.nama} tersimpan di database (rata-rata ${avgScore}/5, skala 1–5), terlihat di semua perangkat. Lanjutkan ke Wawancara dari halaman detail pelamar.`);
      return;
    }
    setError(res.error ?? "Gagal menyimpan hasil Tes WA.");
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-2 lg:col-span-1">
        <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Antrean Screening ({queue.length})</h2>
        {queue.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => selectApplicant(a.id)}
            className={`w-full rounded-2xl border p-4 text-left shadow-sm ${a.id === selected.id ? "border-blue-800 bg-white" : "border-line bg-white/70"}`}
          >
            <span className="flex items-center justify-between gap-2">
              <strong className="text-sm">{a.nama}</strong>
              <ScoreBadge score={a.formScore ?? a.aiScore} />
            </span>
            <span className="mt-1 block text-xs text-muted">{a.posisi} • {a.timestamp}</span>
            <span className="mt-2 block"><StatusBadge status={a.status} /></span>
          </button>
        ))}
      </div>

      <div className="space-y-4 lg:col-span-2">
        {!dbConnected && (
          <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            Mode arsip — database belum terhubung, jadi hasil Tes WA tidak bisa disimpan.
          </p>
        )}
        <section className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">{selected.nama}</h2>
              <p className="text-sm text-muted">{selected.id} • {selected.posisi} • {selected.domisili} • Umur {selected.usia ?? "—"} tahun</p>
            </div>
            <Link href={`/pelamar/${selected.id}`} className="rounded-full border border-line px-3 py-1 text-xs font-bold">Lihat Detail →</Link>
          </div>
          <ol className="mt-4 flex flex-wrap gap-1.5">
            {STAGES.map((s, i) => (
              <li
                key={s.id}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                  stageIdx >= 0 && i <= stageIdx ? "bg-blue-800 text-white" : "bg-cream"
                }`}
              >
                {i + 1}. {s.label}
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-muted">
            Progres di atas dihitung dari status &amp; tahapan pelamar ini di database — bukan pil statis.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href={waChatLink(selected, "Saya lanjutkan dengan Tes WA singkat ya. Mohon dijawab sejujur-jujurnya.")} target="_blank" rel="noreferrer" className="rounded-full bg-charcoal px-4 py-2 text-sm font-bold text-white">
              Chat WhatsApp Pelamar
            </a>
            <a href={waBusinessLink(WA_TEMPLATE)} target="_blank" rel="noreferrer" className="rounded-xl border border-blue-800 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100">
              Chat via WA Bisnis (+62 896-7171-2020)
            </a>
            <a href={selected.cvLink} target="_blank" rel="noreferrer" className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900">Buka CV</a>
            <a href="https://drive.google.com/drive/folders/1qQWLXg5KFiILNApjWedeRmpchPo0basQ" target="_blank" rel="noreferrer" className="rounded-full border border-line bg-white px-4 py-2 text-sm font-bold">Buka Folder Lamaran</a>
          </div>
          <p className="mt-3 rounded-xl bg-ivory p-3 text-xs leading-relaxed text-muted">
            Template WA Bisnis: “{WA_TEMPLATE}” — tombol di atas membuka wa.me/6289671712020
            dengan pesan terisi otomatis. Kirim massal otomatis tidak termasuk versi pertama;
            pengiriman dilakukan dari perangkat HRD. Tautan CV diperiksa di halaman detail —
            bila file sudah tidak ada, akan ada peringatan di sana.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <h3 className="font-bold">Rangkaian Tes WA — {doneCount} dari {WA_TESTS.length} selesai</h3>
          <p className="mt-0.5 text-sm text-muted">Nilai setiap jawaban 1–5. Rata-rata saat ini: {avgScore} / 5. Skor tersimpan dengan skala yang sama (1–5).</p>
          <ul className="mt-4 space-y-3">
            {WA_TESTS.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-ivory px-3 py-2">
                <label className="flex flex-1 items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" checked={Boolean(checks[t.id])} onChange={(e) => setChecks((c) => ({ ...c, [t.id]: e.target.checked }))} />
                  {t.label}
                </label>
                <select
                  value={scores[t.id] ?? ""}
                  onChange={(e) => setScores((s) => ({ ...s, [t.id]: e.target.value }))}
                  aria-label={`Skor ${t.label}`}
                  className="rounded-lg border border-line bg-white px-2 py-1 text-sm"
                >
                  <option value="">Skor</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
          <label className="mt-4 block text-sm font-semibold">
            Catat Hasil Tes
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder="Contoh: Motivasi kuat, siap mulai 1 Des, batas gaji minimum 2,5 juta…"
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 font-normal"
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy || !dbConnected} onClick={saveResult} className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50">Simpan Hasil Tes WA</button>
            <Link href={`/pelamar/${selected.id}`} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-blue-100">
              Jadwalkan Wawancara →
            </Link>
          </div>
          {error && <p className="mt-3 text-sm font-semibold text-red-700">{error}</p>}
          {saved && <p className="mt-3 text-sm font-semibold text-emerald-700">{saved}</p>}
        </section>
      </div>
    </div>
  );
}
