import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  ageOf,
  loadApplicant,
  loadApplicantActivity,
  loadInterviews,
  loadSteps,
  requirementChecklist,
  STAGES,
  stageIndexOf,
} from "@/lib/data";
import { checkCvLink } from "@/lib/cv-check";
import { Card, ScoreBadge, SectionTitle, StatusBadge } from "@/components/ui";
import DetailActions from "@/components/DetailActions";
import { hasDb } from "@/db";

export default async function PelamarDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await connection();
  const a = await loadApplicant(id);
  if (!a) notFound();
  const checklist = requirementChecklist(a);
  const passed = checklist.filter((c) => c.ok).length;
  const steps = await loadSteps(id);
  const interviews = await loadInterviews(id);
  const history = await loadApplicantActivity(id);
  const cv = a.cvLink ? await checkCvLink(a.cvLink) : { kind: "dead" as const, status: null as number | null, note: "Belum ada tautan CV." };
  const stageIdx = stageIndexOf(a.status);
  const waStep = steps.find((s) => s.stage === "tes_wa");

  return (
    <div className="space-y-6">
      <Link href="/pelamar" className="text-sm font-semibold text-blue-800 hover:underline">← Kembali ke Data Pelamar</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">{a.nama}</h1>
          <p className="mt-1 text-sm text-muted">
            {a.id} • Campaign {a.campaignId} • Masuk {a.timestamp} • Sumber: {a.source}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge status={a.status} />
          <span className="text-sm text-muted">Skor Form</span>
          <ScoreBadge score={a.formScore ?? a.aiScore} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle title="Detail Pelamar" />
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-muted">Umur</dt><dd className="font-semibold">{ageOf(a) ?? "—"} tahun{ageOf(a) ? ` (${a.tempatTanggalLahir || a.usiaAsli})` : ""}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Alamat / Domisili</dt><dd className="text-right font-semibold">{a.domisili}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Posisi dilamar</dt><dd className="text-right font-semibold">{a.posisi}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Pengalaman sablon</dt><dd className="font-semibold">{a.pengalamanSablon}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">SIM C aktif</dt><dd className="font-semibold">{a.simC}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Kerja terakhir</dt><dd className="text-right font-semibold">{a.kerjaTerakhir}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Sebab keluar</dt><dd className="text-right">{a.sebabKeluar}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Kisaran gaji</dt><dd className="font-semibold">{a.gaji}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">No WA</dt><dd className="font-semibold">{a.noWa}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Email</dt><dd className="font-semibold">{a.email}</dd></div>
          </dl>
          <p className="mt-4 text-sm leading-relaxed"><strong>Jobdesk sebelumnya:</strong> {a.jobdesk || "—"}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {a.cvLink && cv.kind !== "dead" ? (
              <a href={a.cvLink} target="_blank" rel="noreferrer" className="rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900">Buka CV (Drive)</a>
            ) : (
              <span className="rounded-xl bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-500" title={cv.note}>
                CV tidak bisa dibuka
              </span>
            )}
            <a href="https://drive.google.com/drive/folders/1qQWLXg5KFiILNApjWedeRmpchPo0basQ" target="_blank" rel="noreferrer" className="rounded-full border border-line bg-white px-4 py-2 text-sm font-bold">Buka Folder Lamaran</a>
          </div>
          {cv.kind !== "ok" && (
            <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm leading-relaxed text-amber-900">
              <strong>{cv.kind === "dead" ? "Peringatan CV: " : "Catatan CV: "}</strong> {cv.note}
            </p>
          )}
          <p className="mt-2 text-xs text-muted">
            Tautan CV diperiksa saat halaman ini dibuka. Bila tautan meminta login Google,
            berarti file belum dibagikan ke akun yang dipakai — bukan tautan publik.
            Dengan GOOGLE_API_KEY terisi, aplikasi memakai Drive API dan bisa membedakan
            file yang dihapus (404) dari file yang hanya belum dibagikan (403).
          </p>
        </Card>

        <div className="space-y-4">
          <Card>
            <SectionTitle title={`Checklist Persyaratan — ${passed} dari ${checklist.length} terpenuhi`} sub={`Sesuai kriteria campaign ${a.campaignId}. Kriteria SIM C dan domisili mengikuti syarat lowongan Inpack; usia dan gaji mengikuti kisaran yang diumumkan.`} />
            <ul className="space-y-2">
              {checklist.map((c) => (
                <li key={c.label} className="flex items-start gap-2 text-sm">
                  <span aria-hidden>{c.ok ? "✓" : "✕"}</span>
                  <span><strong>{c.label}</strong><br /><span className="text-muted">{c.detail}</span></span>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <SectionTitle title="Skor Form & Rekomendasi (dari Sheet)" sub="Skor ini adalah nilai jawaban Google Form. Bukan penilaian AI — tidak ada yang menilai kualitas/prestasi CV secara otomatis." />
            <p className="text-sm"><strong>Skor Form:</strong> {a.formScore ?? a.aiScore ?? "—"} / 100 • <strong>Rekomendasi (dari Sheet):</strong> {a.aiRecommendation || "—"}</p>
            <p className="mt-1 text-sm text-muted">Kesesuaian posisi (dari Sheet): {a.aiNotes || "—"}</p>
            {waStep && (
              <p className="mt-1 text-sm">
                <strong>Tes WA:</strong> {waStep.status === "selesai" ? `selesai, skor ${waStep.score ?? "—"}/5` : waStep.status} — {waStep.notes}
              </p>
            )}
            {a.status === "gugur" && (
              <p className="mt-2 text-sm text-red-700"><strong>Alasan gugur:</strong> {a.dropReason || a.dropStage || "—"}</p>
            )}
            <ol className="mt-3 flex flex-wrap gap-1.5">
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
              Progres dihitung dari status pelamar dan tahapan yang tercatat di database.
            </p>
            {interviews.length > 0 && (
              <div className="mt-3 space-y-1 text-sm">
                <p className="font-bold">Jadwal wawancara:</p>
                {interviews.map((w) => (
                  <p key={w.id}>
                    {w.tanggal} pukul {w.jam} — {w.alamat} • Hasil:{" "}
                    {w.hasil === "dibatalkan" ? (
                      <strong className="text-red-700">DIBATALKAN</strong>
                    ) : w.hasil === "belum dinilai" ? (
                      "belum dinilai"
                    ) : (
                      w.hasil
                    )}
                    {w.hasilCatatan ? ` (${w.hasilCatatan})` : ""}
                    {w.catatan ? ` • Catatan jadwal: ${w.catatan}` : ""}
                  </p>
                ))}
              </div>
            )}
          </Card>
          <Card>
            <DetailActions applicant={a} interviews={interviews} dbConnected={hasDb} />
          </Card>
          {history.length > 0 && (
            <Card>
              <SectionTitle title="Riwayat Keputusan & Pembalikan" sub="Keputusan asal tidak pernah dihapus; pembatalan tercatat sebagai dokumen pembalik beralasan." />
              <ol className="space-y-2 text-sm">
                {history.map((e) => (
                  <li key={e.id} className="border-b border-line pb-2 last:border-0">
                    <p className="font-semibold">
                      {e.action}
                      {e.reversed && (
                        <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">BATAL</span>
                      )}
                    </p>
                    <p className="text-xs text-muted">
                      oleh {e.actor} •{" "}
                      {e.createdAt.toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </p>
                    {e.note && <p className="mt-0.5 text-muted">{e.note}</p>}
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
