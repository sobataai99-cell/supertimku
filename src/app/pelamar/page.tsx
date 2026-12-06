import { connection } from "next/server";
import { loadApplicants, loadCampaign } from "@/lib/data";
import PelamarFilter from "@/components/PelamarFilter";
import { btnGhost } from "@/components/ui";

export default async function PelamarPage() {
  await connection();
  const { list: applicants, source, error } = await loadApplicants();
  const { campaign } = await loadCampaign();

  if (source === "error") {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-[#0a0f38] md:text-3xl">Data Seluruh Pelamar</h1>
        <div className="rounded-2xl border border-red-300 bg-red-50 p-6 text-sm leading-relaxed text-red-900">
          <strong>Database tidak terhubung.</strong> Daftar pelamar tidak bisa
          dimuat, dan aplikasi tidak menampilkan data lama sebagai pengganti.{" "}
          {error ?? ""}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-blue-800">Menu 2 — Data Seluruh Pelamar</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0a0f38] md:text-3xl">Data Seluruh Pelamar</h1>
          <p className="mt-1 text-sm text-muted">
            Campaign {campaign.name} ({campaign.id}) • Klik kartu untuk melihat detail, checklist
            persyaratan, CV, dan keputusan lanjut atau tidak.
          </p>
        </div>
        <a href="/api/export/pelamar" className={btnGhost} download>
          Unduh CSV ({applicants.length} pelamar)
        </a>
      </div>
      <PelamarFilter applicants={applicants} campaignId={campaign.id} />
    </div>
  );
}
