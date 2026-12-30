/**
 * Hasil Tes WA — format simpan & baca kembali (audit isian mati
 * 2026-12-31).
 *
 * Temuan audit: checkbox "selesai" per item Tes WA dikirim UI ke
 * server tetapi tidak pernah disimpan, dan form Screening tidak
 * menampilkan kembali skor/catatan yang sudah tersimpan — sesudah
 * muat ulang form tampak kosong dan simpan ulang menimpa hasil lama.
 *
 * Tanpa kolom baru (migrasi tidak jalan otomatis saat deploy),
 * seluruh isian Tes WA — checkbox, skor per item, catatan — disimpan
 * dalam screening_steps.notes dengan format yang tetap terbaca
 * manusia di halaman detail dan bisa diurai kembali persis untuk
 * mengisi form:
 *
 *   Rata-rata 4.5/5 | motivasi: 5 ✓ | tugas: 4 ✓ |
 *   masalah: ✓ tanpa skor | Catatan: Siap mulai Senin
 *
 * Format lama ("Rata-rata 4.5/5 | motivasi: 5 | tugas: 4 | catatan")
 * tetap bisa dibaca: item berskor dianggap tercentang, segmen bebas
 * terakhir adalah catatan.
 */

export const WA_TEST_IDS = ["motivasi", "tugas", "masalah", "fleksibel", "gaji"] as const;

export type WaTestData = {
  checks: Record<string, boolean>;
  scores: Record<string, string>;
  note: string;
};

export function formatWaTestDetail(input: WaTestData, avg: number): string {
  const parts = [`Rata-rata ${avg.toFixed(1)}/5`];
  for (const id of WA_TEST_IDS) {
    const score = input.scores[id] ?? "";
    const checked = Boolean(input.checks[id]);
    if (score !== "") parts.push(checked ? `${id}: ${score} ✓` : `${id}: ${score}`);
    else if (checked) parts.push(`${id}: ✓ tanpa skor`);
  }
  const note = input.note.trim();
  if (note) parts.push(`Catatan: ${note}`);
  return parts.join(" | ");
}

export function parseWaTestDetail(notes: string): WaTestData {
  const checks: Record<string, boolean> = {};
  const scores: Record<string, string> = {};
  const noteParts: string[] = [];
  let inNote = false;
  for (const seg of notes.split(" | ")) {
    const s = seg.trim();
    if (!s) continue;
    if (inNote) {
      noteParts.push(s);
      continue;
    }
    if (/^Rata-rata /.test(s)) continue;
    const scored = s.match(/^([a-z_]+): (\d)( ✓)?$/);
    if (scored && (WA_TEST_IDS as readonly string[]).includes(scored[1])) {
      scores[scored[1]] = scored[2];
      // Format lama tidak punya tanda ✓ — item berskor = sudah dikerjakan.
      checks[scored[1]] = true;
      continue;
    }
    const checkedOnly = s.match(/^([a-z_]+): ✓ tanpa skor$/);
    if (checkedOnly && (WA_TEST_IDS as readonly string[]).includes(checkedOnly[1])) {
      checks[checkedOnly[1]] = true;
      continue;
    }
    const catatan = s.match(/^Catatan: (.*)$/);
    if (catatan) {
      inNote = true;
      if (catatan[1]) noteParts.push(catatan[1]);
      continue;
    }
    // Format lama: segmen bebas = catatan.
    inNote = true;
    noteParts.push(s);
  }
  return { checks, scores, note: noteParts.join(" | ") };
}
