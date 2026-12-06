import { NextResponse } from "next/server";
import { loadApplicants, STATUS_LABEL } from "@/lib/data";
import { getSessionUser } from "@/lib/auth";
import { hasDb } from "@/db";

/** GET /api/export/pelamar — unduh daftar pelamar sebagai CSV. */
export async function GET() {
  if (hasDb) {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  const { list, source, error } = await loadApplicants();
  if (source === "error") {
    return NextResponse.json({ error: error ?? "Database tidak terhubung." }, { status: 503 });
  }
  const esc = (v: string | number | null) => {
    const s = v === null || v === undefined ? "" : String(v);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const header = ["ID", "Nama", "Posisi", "Domisili", "Usia", "No WA", "Email", "Status", "Skor Form", "Rekomendasi (dari Sheet)", "Masuk"];
  const lines = list.map((a) =>
    [
      a.id,
      a.nama,
      a.posisi,
      a.domisili,
      a.usia ?? "",
      a.noWa,
      a.email,
      STATUS_LABEL[a.status],
      a.formScore ?? a.aiScore ?? "",
      a.aiRecommendation,
      a.timestamp,
    ]
      .map(esc)
      .join(","),
  );
  const csv = `\uFEFF${header.map(esc).join(",")}\n${lines.join("\n")}`;
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="supertimku-pelamar-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
