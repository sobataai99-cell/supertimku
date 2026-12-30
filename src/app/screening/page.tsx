import { connection } from "next/server";
import { loadApplicants, loadWaTestExisting, stageIndexOf } from "@/lib/data";
import ScreeningClient from "@/components/ScreeningClient";

export default async function ScreeningPage() {
  await connection();
  const { list: applicants, source, error } = await loadApplicants();

  if (source === "error") {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-[#0a0f38] md:text-3xl">Screening Kandidat</h1>
        <div className="rounded-2xl border border-red-300 bg-red-50 p-6 text-sm leading-relaxed text-red-900">
          <strong>Database tidak terhubung.</strong> Antrean Screening tidak bisa
          dimuat. {error ?? ""}
        </div>
      </div>
    );
  }

  // Antrean HANYA dari status yang sebenarnya: layak / tes_wa / wawancara.
  // Pelamar Gugur TIDAK BOLEH masuk antrean, walau skor Form-nya >= 80
  // (temuan evaluasi: Trifano yang Gugur tampil sebagai kandidat pertama).
  const queue = applicants.filter((a) => ["layak", "tes_wa", "wawancara"].includes(a.status));
  const existingWa = await loadWaTestExisting();
  const progress: Record<string, number> = {};
  for (const a of queue) progress[a.id] = stageIndexOf(a.status);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-blue-800">Menu 3 — Screening</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0a0f38] md:text-3xl">Screening Kandidat</h1>
        <p className="mt-1 text-sm text-muted">
          Tahapan: Berkas Lolos → Rekomendasi (dari Sheet) → Tes WA → Wawancara → Masa Percobaan / Training → Kontrak Kerja.
          Pilih kandidat di antrean, lakukan Tes WA, catat hasilnya, lalu jadwalkan Wawancara.
          Antrean ini hanya berisi kandidat yang statusnya Layak, Tes WA, atau Wawancara — yang sudah Gugur tidak tampil.
        </p>
      </div>
      <ScreeningClient queue={queue} progress={progress} existingWa={existingWa} dbConnected={source === "db"} />
    </div>
  );
}
