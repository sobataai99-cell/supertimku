import Link from "next/link";
import { connection } from "next/server";
import { dashboardStats, loadApplicants, loadCampaign } from "@/lib/data";
import { Card, SectionTitle, StatCard, linkCls } from "@/components/ui";
import SyncButton from "@/components/SyncButton";

export default async function DashboardPage() {
  // connection(): halaman dirender saat ada permintaan (bukan saat build),
  // supaya keputusan HRD terbaru dari database langsung terlihat.
  await connection();
  const { list: applicants, source, error } = await loadApplicants();
  const { campaign } = await loadCampaign();
  const stats = dashboardStats(applicants);
  const f = stats.funnel;
  const maxDay = Math.max(...stats.perDay.map((d) => d.count), 1);
  const funnel = [
    { label: "Pelamar Masuk", value: f.masuk },
    { label: "Layak Dihubungi", value: f.layak },
    { label: "Tes WA", value: f.tesWa },
    { label: "Wawancara", value: f.wawancara },
    { label: "Masa Percobaan", value: f.percobaan },
    { label: "Kontrak / Dipilih", value: f.dipilih },
    { label: "Cadangan", value: f.cadangan },
    { label: "Gugur", value: f.gugur },
  ];
  const conversion = f.masuk ? Math.round((f.tesWa / f.masuk) * 100) : 0;
  const targetFilled = f.dipilih;
  const targetPct = campaign.targetHires ? Math.round((targetFilled / campaign.targetHires) * 100) : 0;

  if (source === "error") {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-[#0a0f38] md:text-3xl">Dashboard</h1>
        <div className="rounded-2xl border border-red-300 bg-red-50 p-6 text-sm leading-relaxed text-red-900">
          <strong>Database tidak terhubung.</strong> Aplikasi tidak bisa memuat
          data pelamar, dan tidak menampilkan data lama sebagai pengganti.{" "}
          {error ? `Detail teknis: ${error}` : ""} Periksa DATABASE_URL di
          .env.local / Vercel, lalu muat ulang halaman ini.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_2px_10px_rgba(10,15,56,0.07)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-blue-800">Campaign Terbaru</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0a0f38] md:text-3xl">{campaign.name}</h1>
            <p className="mt-1 text-sm text-muted">
              {campaign.id} • {campaign.positions} • Dibuat {campaign.created} • Status: {campaign.status}
            </p>
            <p className="mt-3 text-sm leading-relaxed">
              Total seluruh data dalam 1 campaign ini, dari semua platform:{" "}
              <strong>{applicants.length} pelamar</strong>. Sumber: {campaign.sources.join(", ")}.
              Perlu dicatat: Form lamaran tidak mencatat sumber per pelamar, jadi peringkat
              platform per pelamar belum bisa dihitung — tambahkan pertanyaan “Dari mana Anda
              tahu lowongan ini?” di Form agar peringkatnya akurat.
            </p>
          </div>
          <SyncButton />
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard tone="blue" label="Total Pelamar" value={applicants.length} sub="Semua platform, campaign terbaru" />
        <StatCard
          tone="green"
          label="Pelamar Baru Hari Ini"
          value={stats.todayCount}
          sub={
            stats.todayCount > 0
              ? stats.todayKey
              : stats.lastDay
                ? `Hari ini 0 — terakhir ada pelamar ${stats.lastDay.day} (${stats.lastDay.count} orang)`
                : "Belum ada pelamar"
          }
        />
        <StatCard tone="orange" label="Sudah Lanjut Tahap Berikutnya" value={stats.lanjut} sub="Kandidat lanjut ke Tes WA / Wawancara / dst." />
        <StatCard
          tone="purple"
          label="Dipilih / Cadangan"
          value={`${f.dipilih} / ${f.cadangan}`}
          sub={`Target terisi ${targetFilled} dari ${campaign.targetHires} orang`}
        />
      </div>

      <Card>
        <SectionTitle title="Corong Rekrutmen" sub={`Dihitung dari data pelamar (bukan angka tulis tangan). Konversi Masuk → Tes WA: ${conversion}%.`} />
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {funnel.map((item) => (
            <li key={item.label} className="rounded-xl bg-ivory px-4 py-3">
              <p className="text-xs font-semibold text-muted">{item.label}</p>
              <p className="text-2xl font-bold">{item.value}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cream">
                <div className="h-full rounded-full bg-blue-800" style={{ width: `${f.masuk ? Math.round((item.value / f.masuk) * 100) : 0}%` }} />
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <Card>
        <SectionTitle title="Pelamar Baru Harian" sub="Jumlah pelamar per hari berdasarkan Timestamp Form." />
        <div className="flex items-end gap-2" role="img" aria-label="Grafik pelamar baru harian">
          {stats.perDay.map((d) => (
            <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs font-bold">{d.count}</span>
              <div className="w-full rounded-t bg-blue-800" style={{ height: `${Math.max(8, (d.count / maxDay) * 120)}px` }} />
              <span className="text-center text-[11px] leading-tight text-muted">{d.day}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle title="Menunggu Terlalu Lama" sub={`${stats.waiting.length} pelamar masih berstatus Baru dan masuk lebih dari 3 hari lalu — segera hubungi atau putuskan.`} />
          {stats.waiting.length === 0 ? (
            <p className="text-sm text-muted">Tidak ada yang menunggu terlalu lama.</p>
          ) : (
            <ul className="divide-y divide-line">
              {stats.waiting.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                  <div>
                    <Link href={`/pelamar/${a.id}`} className={`text-sm font-semibold ${linkCls}`}>{a.nama}</Link>
                    <p className="text-xs text-muted">{a.timestamp} • {a.posisi} • Skor Form {a.formScore ?? a.aiScore ?? "—"}</p>
                  </div>
                  <Link href={`/pelamar/${a.id}`} className="shrink-0 rounded-full border border-line px-3 py-1 text-xs font-bold">Proses →</Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted">
            Saran HRD: kandidat yang menunggu lebih dari 3 hari tanpa kabar cenderung menerima
            tawaran lain. Prioritaskan skor Form 80+ dulu.
          </p>
        </Card>

        <div className="space-y-4">
          <Card>
            <SectionTitle title="Target vs Terisi" sub={`Target campaign: ${campaign.targetHires} orang.`} />
            <p className="text-sm"><strong>{targetFilled} dari {campaign.targetHires}</strong> terisi — {f.dipilih} Dipilih, {f.kontrak} sudah Kontrak Kerja.</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-cream">
              <div className="h-full bg-blue-800" style={{ width: `${targetPct}%` }} />
            </div>
            <p className="mt-2 text-xs text-muted">
              Prioritas {stats.prioritas} pelamar (skor Form 80+) dan Cadangan {stats.cadanganRec} pelamar siap diproses ke Tes WA.
            </p>
          </Card>
          <Card>
            <SectionTitle title="Rekomendasi (dari Sheet) & Alasan Gugur" sub="Sumber campaign dan titik gugur terbanyak." />
            <p className="text-sm leading-relaxed">
              <strong>Platform campaign:</strong> {campaign.sources.join(", ")}.
            </p>
            <p className="mt-2 text-sm leading-relaxed">
              <strong>Gugur terbanyak:</strong> Screening Awal — {f.gugur} pelamar.
              Penyebab yang tercatat: skor Form di bawah 50, tidak memenuhi syarat wajib
              (SIM C untuk Gudang), dan rekomendasi “TIDAK LOLOS”.
            </p>
            <p className="mt-2 text-sm">
              <strong>Rekomendasi (dari Sheet):</strong> Prioritas {stats.prioritas} • Cadangan {stats.cadanganRec} • Review manual {stats.reviewManual} • Tidak lolos {stats.tidakLolos}.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
