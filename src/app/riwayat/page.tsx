import { connection } from "next/server";
import { loadActivity } from "@/lib/data";
import { STATUS_LABEL } from "@/lib/data";
import UndoButton from "@/components/UndoButton";

export default async function RiwayatPage() {
  await connection();
  const log = await loadActivity(100);
  // Yang boleh dibatalkan per pelamar: entri bukan-pembalik terbaru
  // yang belum dibalik (dokumen pembalik tidak mengunci rantai).
  const latestByApplicant = new Map<string, number>();
  for (const e of log) {
    if (e.reversalOf !== null || e.reversed) continue;
    if (!latestByApplicant.has(e.applicantId)) latestByApplicant.set(e.applicantId, e.id);
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-blue-800">Riwayat Keputusan</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0a0f38] md:text-3xl">Riwayat Keputusan HRD</h1>
        <p className="mt-1 text-sm text-muted">
          Semua keputusan tercatat atas nama akun yang melakukannya. Keputusan
          terbaru tiap pelamar bisa dibatalkan dengan alasan — status, tahap
          screening, skor Tes WA, dan jadwal wawancara kembali seperti
          sebelumnya, dan keputusan asal tetap terbaca di sini.
        </p>
      </div>
      {log.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-muted">
          Belum ada keputusan yang tercatat di database. (Dalam mode arsip,
          riwayat memang kosong — keputusan hanya tercatat setelah database
          terhubung.)
        </p>
      ) : (
        <ol className="space-y-3">
          {log.map((e) => {
            const canUndo =
              latestByApplicant.get(e.applicantId) === e.id &&
              Boolean(e.prevStatus) &&
              !e.reversed &&
              e.reversalOf === null;
            return (
              <li key={e.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-bold">
                      {e.action}
                      {e.reversed && (
                        <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
                          BATAL
                        </span>
                      )}
                      {e.reversalOf !== null && (
                        <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-700">
                          DOKUMEN PEMBALIK
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-muted">
                      {e.applicantName} ({e.applicantId}) • oleh {e.actor} •{" "}
                      {e.createdAt.toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </p>
                    {e.note && <p className="mt-1 text-sm">{e.note}</p>}
                    {e.prevStatus && (
                      <p className="mt-1 text-xs text-muted">
                        Status: {STATUS_LABEL[e.prevStatus as keyof typeof STATUS_LABEL] ?? e.prevStatus} →{" "}
                        {STATUS_LABEL[e.newStatus as keyof typeof STATUS_LABEL] ?? e.newStatus}
                      </p>
                    )}
                  </div>
                  {canUndo && (
                    <UndoButton
                      logId={e.id}
                      label="Batalkan"
                      actionLabel={e.action}
                      applicantName={e.applicantName}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
