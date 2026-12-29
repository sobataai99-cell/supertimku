# DEPLOY_CHECKLIST — SuperTimKu

- Repo GitHub: `sobataai99-cell/supertimku`, branch `main`.
- Proyek Vercel: `supertimku` — live https://supertimku.vercel.app
- Push kode: snapshot push (file teks UTF-8 saja; file biner logo
  `public/*.png` dan `src/app/icon.png` sudah ada di repo, tidak ikut
  snapshot). Sync record di luar folder proyek, tidak ikut ter-push.
  Kartu persetujuan push hanya menawarkan "Allow" sekali.
- **SuperTimKu TIDAK auto-deploy dari push GitHub.** Setelah push,
  deploy dipicu manual: redeploy dengan commit terbaru di Vercel
  (`create_deployment` dengan `gitSource` GitHub
  org `sobataai99-cell`, repo `supertimku`, ref `main`, sha commit
  terbaru, target `production`), lalu tunggu status READY.
- Verifikasi live tanpa login: route terlindungi (mis. `/`) → 307 ke
  `/login`; `/login` → 200. Jangan membuat data uji di live.
- Jangan pernah menulis nilai `DATABASE_URL`/kata sandi/PIN di file
  repo atau laporan.

## Sidebar (aturan tetap 2026-12-14)

- Simbol menu: tiap menu sidebar bersimbol gaya Lucide (SVG inline,
  lucide-react bukan dependensi), bukan ubin huruf singkatan.
  Pemetaan: Dashboard=LayoutDashboard, Data Pelamar=Users,
  Screening=ClipboardCheck, Riwayat Keputusan=History. Keadaan ciut:
  simbol tampil + `title`/tooltip dan `aria-label` nama menu.
- Pengaturan = menu berpanah + sub-menu: SuperTimKu saat ini tidak
  punya bagian/halaman Pengaturan (menu datar 4 item), jadi aturan ini
  belum berlaku di sini. Bila halaman pengaturan kelak ditambah, ia
  wajib masuk sebagai satu menu berpanah (▸/▾, seluruh baris tombol
  toggle termasuk saat aktif) dengan item-itemnya sebagai sub-menu —
  bukan label bagian yang selalu terbuka.
- AbsensiKu (aplikasi pasangan, navigasi bawah) diperiksa terpisah dan
  tidak diubah oleh aturan sidebar ini.

## Standar pembalikan (2026-12-30)

- Batal keputusan/koreksi = dokumen pembalik baru beralasan wajib,
  bukan hapus: snapshot sebelum aksi di `activity_log.snapshot`,
  pembalik terhubung via `activity_log.reversal_of` (indeks unik
  parsial anti dobel). Satu aksi memulihkan status, tahap screening,
  skor Tes WA, jadwal wawancara (ditandai DIBATALKAN), dan field
  data yang dikoreksi. Koreksi data pelamar berlog lama→baru dari
  tombol Koreksi Data di detail; sinkron Sheet tidak menimpa field
  yang sudah dikoreksi.
- Migrasi `drizzle/0002_standar_pembalikan.sql` sudah diterapkan ke
  Neon live 2026-12-30 (aditif: 2 kolom + 1 indeks; data lama tidak
  diubah). Entri riwayat lama tanpa snapshot dipulihkan dari status
  sebelumnya.
- Belum ada modul payroll/kasbon/jurnal/data karyawan di SuperTimKu
  (gaji = ekspektasi pelamar); absensi/payroll sumber tunggal di
  AbsensiKu, SuperTimKu tidak menyimpan salinannya. Uji lokal:
  `npx tsx scripts/test-reversal.ts` (in-memory, tanpa data live).
