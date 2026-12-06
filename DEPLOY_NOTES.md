# DEPLOY_NOTES — SuperTimKu (Tahap 1)

Status: **kode selesai, build lokal lolos, diverifikasi lewat dev server
dalam mode arsip (tanpa database).** Belum di-push ke GitHub, belum
di-deploy ke Vercel, belum ada repo/proyek Neon/Vercel — itu urusan
koordinator.

## Identitas

- Nama aplikasi / package: `supertimku`
- Repo GitHub (yang harus dibuat koordinator): **`supertimku`**
- Domain Vercel (yang harus dipasang koordinator): **`supertimku.vercel.app`**
- Perusahaan pertama: Inpack Solution. WA Bisnis: +62 896-7171-2020.
- Logo aplikasi: tiga figur biru-oranye + "Supertim-ku"
  (`public/logo-supertimku.png`, ikon crop figur di `public/logo-icon.png`
  dan favicon `src/app/icon.png`).
- Logo brand Rancang Alur: lockup lengkap 601x327
  (`public/rancang-alur.png`, disalin dari ERP 4 Pilar) — hanya di
  sidebar paling bawah, TIDAK ADA di bawah tiap halaman.

## Daftar tabel (Neon, database yang sama dengan AbsensiKu)

| Tabel | Isi |
|---|---|
| `campaigns` | Kampanye lowongan (CMP-202611-001, target 6 orang) |
| `applicants` | 29 pelamar arsip + pelamar baru dari Sheet |
| `screening_steps` | Tahap tiap pelamar — diisi penuh sampai Kontrak (skor Tes WA skala 1–5) |
| `activity_log` | Riwayat keputusan (+ kolom baru `prev_status` / `new_status` untuk tombol Batalkan) |
| `interviews` | **BARU** — jadwal + hasil wawancara (tanggal, jam, alamat, hasil) |
| `users` | **BARU** — akun Owner / HRD / Karyawan (hanya `pin_hash` scrypt, tanpa PIN asli) |
| `user_sessions` | **BARU** — sesi login (token acak, kedaluwarsa 7 hari) |

**Pemeriksaan tabrakan dengan AbsensiKu** (employees, attendance_logs,
leave_requests, work_reports, work_tariffs, holidays, settings,
media_uploads — plus daftar Bab 11 blueprint): tidak ada yang sama,
KECUALI satu yang ditemukan di blueprint Bab 11: AbsensiKu sudah memakai
nama tabel **`sessions`**. Karena itu tabel sesi SuperTimKu dinamai
**`user_sessions`**, bukan `sessions`, supaya kedua aplikasi bisa berbagi
satu database Neon tanpa saling menimpa.

## Cara migrasi + seed (setelah DATABASE_URL ada)

```bash
cp .env.local.example .env.local   # isi DATABASE_URL (dan GOOGLE_API_KEY bila ada)
npm install
npm run db:apply-migrations       # manual lewat HTTP driver + VERIFIKASI tabel ada
npm run db:seed                   # UPSERT: 1 campaign + 29 pelamar arsip
npm run db:seed-users             # akun amir (Owner) + ifa (HRD/Admin)
npm run build
npm run dev                       # http://localhost:3000
```

Catatan migrasi: **JANGAN andalkan `drizzle-kit migrate`** — dengan driver
HTTP @neondatabase/serverless perintah itu bisa keluar kode 0 tanpa membuat
tabel (pelajaran SuperTim lama). `db:apply-migrations` menjalankan tiap
pernyataan migrasi lewat `client.query` lalu memeriksa
`information_schema` dan gagal dengan jelas bila ada tabel yang hilang.
Migrasi: `drizzle/0000_nice_captain_cross.sql` (4 tabel lama) +
`drizzle/0001_tiny_ares.sql` (users, user_sessions, interviews,
kolom prev/new_status di activity_log).

## Akun seed

- Owner: username **`amir`**, nama "Amir".
- HRD/Admin: username **`ifa`**, nama "Ifa".
- PIN awal dibaca dari env `INITIAL_OWNER_PIN` / `INITIAL_HRD_PIN` saat
  `db:seed-users` dijalankan. Bila env kosong, seed membuat PIN acak 6
  digit dan mencetaknya SEKALI ke stdout — sampaikan ke pemilik akun
  lewat jalur aman. **Tidak ada PIN default/hardcode di kode mana pun.**
- Peran karyawan ada di skema (untuk Tahap 2), tapi belum ada akun
  karyawan yang di-seed — karyawan memakai AbsensiKu.

## Yang masih dibutuhkan (blokir deploy)

1. **DATABASE_URL** — proyek Neon baru (Singapore) untuk SuperTimKu,
   atau database Neon bersama dengan AbsensiKu (sesuai Bab 12 blueprint:
   satu database Neon sebagai tempat bertemu). Tanpa ini aplikasi hanya
   berjalan dalam **mode arsip baca-saja** (spanduk jujur di setiap
   halaman, login + semua perubahan dimatikan) — sengaja begitu, supaya
   tidak ada yang mengira data arsip adalah data terbaru.
2. **GOOGLE_API_KEY** — untuk tombol "Tarik data terbaru dari Sheet"
   (Sheets API v4). Tanpa ini tombol menampilkan pesan jujur apa yang
   kurang. Buat di Google Cloud Console, batasi ke Google Sheets API.
3. Repo GitHub `supertimku` + proyek Vercel + env `DATABASE_URL` dan
   `GOOGLE_API_KEY` di Vercel (production + preview).

## Aliran data Form → Sheet → Neon

- Form "Lamaran Inpack Solution - SuperTim"
  (ID `1tNYhdPKBWyThXnmhrQ9wT0D3r00EUE6O5pRQahmKHls`)
  → Sheet "SuperTim - Lamaran Inpack Solution"
  (ID `1hVlzQHxv76k6yPF1tvnn3uC7RvqXy-Eit9ezVoAeQw0`).
- Sinkronisasi: tombol "Tarik data terbaru dari Sheet" di dashboard →
  `POST /api/sync-sheet` → `src/lib/sheet-sync.ts` (baca tab
  "Form Responses 1" lewat Sheets API v4, UPSERT berdasarkan ID pelamar;
  status hasil keputusan HRD TIDAK ditimpa oleh Sheet).
- Status sinkronisasi bisa dicek lewat `GET /api/sync-sheet`.

### Langkah manual 1 menit: menyambungkan Form ke Sheet

(Langkah ini TIDAK BISA dilakukan lewat kode — `linkedSheetId` di Forms
API hanya bisa dibaca, tidak bisa diubah.)

1. Buka Google Form "Lamaran Inpack Solution - SuperTim".
2. Klik tab **Responses** (tanggapan) di atas.
3. Klik **"Select response destination"** (ikon Sheet hijau / titik tiga
   → Select response destination).
4. Pilih **"Select existing spreadsheet"**, lalu pilih Sheet
   **"SuperTim - Lamaran Inpack Solution"**.
5. Selesai — jawaban Form yang baru masuk otomatis menjadi baris baru di
   Sheet, dan tombol sync di SuperTimKu akan menariknya ke database.

## Yang diperbaiki dari evaluasi SuperTim (6 Des 2026)

- 6 tahap bisa dijalani sampai Kontrak: jadwal wawancara (tanggal/jam/
  alamat + draf undangan WA), catat hasil wawancara, lanjut ke Masa
  Percobaan → Kontrak → Dipilih; `screening_steps` diisi setiap pindah
  tahap; progres dihitung dari data, bukan pil statis.
- Label jujur: "Skor Form" (bukan "Rekomendasi AI"); "Rekomendasi
  (dari Sheet)"; klaim penilaian kualitas CV dihapus.
- Antrean Screening hanya dari status layak/tes_wa/wawancara — pelamar
  Gugur tidak muncul walau skornya ≥ 80.
- Dashboard dihitung penuh dari database: corong, Pelamar Baru Hari Ini
  benar-benar hari ini (bila 0, ditampilkan tanggal terakhir dengan
  label jujur), target terisi, Menunggu >3 hari dinamis, semua angka
  rekomendasi dari data. Campaign dibaca dari tabel `campaigns`.
- Riwayat keputusan di /riwayat + tombol Batalkan (kembalikan status
  sebelumnya). Kolom `actor` berisi nama pengguna yang login.
- Tautan CV diperiksa saat detail dibuka; bila 404/gagal, tampil
  peringatan (CV Trifano dan CV Fairus diketahui 404 per evaluasi).
- Validasi: alasan "Tidak Dilanjutkan" wajib; Tes WA kosong ditolak;
  skor Tes WA skala 1–5 di UI dan database.
- Cek gaji di checklist mengurai angka kisaran (mis. "3-4 juta" dan
  "Rp 12 juta" tidak lolos; "2 jutaan" lolos).
- Ekspor CSV: tombol di /pelamar dan `GET /api/export/pelamar`.
- Seed UPSERT + log jujur (masuk vs diperbarui).
- Login berperan (Owner/HRD/Karyawan) lewat `src/proxy.ts` (Next.js 16:
  `middleware.ts` diganti `proxy.ts`) + cookie sesi httpOnly; PIN
  di-hash scrypt + salt acak; tidak ada PIN default.
- Anomali Trifano (skor 95 tapi Gugur) dan Reno (umur 17 tapi Layak)
  DIBIARKAN apa adanya, menunggu keputusan Amir.

## Mode arsip (tanpa DATABASE_URL)

Tanpa DATABASE_URL, halaman menampilkan 29 pelamar arsip dengan spanduk
"Mode arsip — database belum terhubung" dan semua tombol simpan dimatikan.
Ini sengaja: login tidak mungkin tanpa tabel users, dan menampilkan data
arsip seolah-olah data terbaru adalah kesalahan evaluasi lama. Begitu
DATABASE_URL diisi dan akun di-seed, proxy mewajibkan login di semua
route kecuali /login.
