/**
 * Uji regresi audit isian mati SuperTimKu (2026-12-31) — logika murni,
 * TIDAK menyentuh database live. Jalankan:
 *   npx tsx scripts/test-form-audit.ts
 *
 * Cakupan:
 * 1. Tes WA: checkbox + skor per item + catatan tersimpan dalam
 *    format detail dan terbaca kembali persis (termasuk format lama
 *    sebelum audit, dan catatan yang mengandung " | ").
 * 2. Sinkron Sheet: pemetaan header kata utuh ("Jawaban tambahan"
 *    bukan No WA, "Alamat Email" bukan domisili) dan field tanpa
 *    kolom di Sheet tidak ikut ditulis (tidak menghapus nilai lama).
 */
import assert from "node:assert";

// Pastikan tidak ada koneksi database apa pun saat impor sheet-sync.
delete process.env.DATABASE_URL;
delete process.env.GOOGLE_API_KEY;


async function main() {
const { formatWaTestDetail, parseWaTestDetail } = await import("../src/lib/wa-test");
const { assignColumns, mapSheetRow } = await import("../src/lib/sheet-sync");

let n = 0;
function ok(name: string, cond: boolean) {
  n++;
  assert.ok(cond, name);
  console.log(`PASS  ${name}`);
}

// --- Tes WA roundtrip ---
{
  const input = {
    checks: { motivasi: true, tugas: true, masalah: true, fleksibel: false, gaji: false },
    scores: { motivasi: "5", tugas: "4" },
    note: "Siap mulai Senin | batas gaji 2,5 juta",
  };
  const detail = formatWaTestDetail(input, 4.5);
  const back = parseWaTestDetail(detail);
  ok("Tes WA: checkbox tanpa skor ikut tersimpan", back.checks.masalah === true);
  ok("Tes WA: skor per item terbaca kembali", back.scores.motivasi === "5" && back.scores.tugas === "4");
  ok("Tes WA: yang tidak dicentang tetap tidak tercentang", !back.checks.fleksibel && !back.checks.gaji);
  ok("Tes WA: catatan utuh termasuk tanda |", back.note === input.note);
}
{
  // Format lama sebelum audit.
  const back = parseWaTestDetail("Rata-rata 4.5/5 | motivasi: 5 | tugas: 4 | Siap mulai Senin");
  ok("Tes WA format lama: skor + catatan terbaca, item berskor tercentang",
    back.scores.motivasi === "5" && back.checks.tugas === true && back.note === "Siap mulai Senin");
}

// --- Sinkron Sheet: header menipu ---
{
  const headers = ["Timestamp", "Alamat Email", "Nama Lengkap", "Jawaban tambahan", "Nomor WA", "Posisi yang dilamar", "ID Pelamar"];
  const col = assignColumns(headers);
  const { id, fields } = mapSheetRow(
    col,
    ["19/11/2026 9:00:00", "uji@example.com", "Pelamar Uji", "teks bebas", "081211112222", "Gudang & Pengiriman", "APP-UJI-001"],
    1,
  );
  ok("Sheet: ID dari kolom ID Pelamar", id === "APP-UJI-001");
  ok("Sheet: No WA dari Nomor WA, bukan Jawaban tambahan", fields.noWa === "081211112222");
  ok("Sheet: email dari Alamat Email", fields.email === "uji@example.com");
  ok("Sheet: tanpa kolom domisili -> domisili tidak ditulis (nilai lama aman)", !("domisili" in fields));
  ok("Sheet: tanpa kolom skor/rekomendasi -> tidak ditulis (nilai lama aman)",
    !("formScore" in fields) && !("aiRecommendation" in fields) && !("aiNotes" in fields));
}

// --- Sinkron Sheet: header lengkap ---
{
  const headers = [
    "Timestamp", "Alamat Email", "Nama Lengkap", "Nomor WA", "Domisili",
    "Posisi yang dilamar", "Pengalaman Sablon", "Tempat, Tanggal Lahir",
    "Usia", "SIM C", "Pekerjaan Terakhir", "Alasan Keluar",
    "Ekspektasi Gaji", "Link CV", "Jobdesk", "Sumber",
    "Skor Form", "Rekomendasi", "Kesesuaian Posisi",
  ];
  const row = [
    "18/11/2026 8:24:22", "a@example.com", "Nama A", "081200000009", "Surabaya",
    "Operator Mesin Sablon", "YA", "Surabaya, 01/01/2000", "26", "YA",
    "Percetakan", "Kontrak habis", "2-3 juta", "https://drive.example/cv",
    "Sablon manual", "Instagram", "85,5", "PRIORITAS", "Cocok",
  ];
  const { fields } = mapSheetRow(assignColumns(headers), row, 2);
  ok("Sheet lengkap: semua field terpetakan",
    fields.nama === "Nama A" && fields.domisili === "Surabaya" &&
    fields.posisi === "Operator Mesin Sablon" && fields.simC === "YA" &&
    fields.gaji === "2-3 juta" && fields.cvLink === "https://drive.example/cv" &&
    fields.source === "Instagram" && fields.aiRecommendation === "PRIORITAS" &&
    fields.aiNotes === "Cocok");
  ok("Sheet lengkap: usia angka + usiaAsli teks", fields.usia === 26 && fields.usiaAsli === "26");
  ok("Sheet lengkap: skor desimal koma 85,5 -> 86 (bukan 855)", fields.formScore === 86);
}

console.log(`\nFORM-AUDIT: ${n} PASS, 0 FAIL`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
