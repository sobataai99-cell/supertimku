# SuperTimKu — Rekrutmen & HRD (Inpack Solution)

Web app rekrutmen Tahap 1 dari SuperTeamKu, cara Zettbos: **Next.js 16 +
TypeScript + Tailwind 4**, **Neon Postgres (Singapore) + Drizzle ORM**,
**GitHub + Vercel**.

Repo: `supertimku` • Domain: `supertimku.vercel.app` (dibuat koordinator —
belum di-push / belum di-deploy dari folder ini).

## Menu

1. **Dashboard** (`/`) — campaign terbaru (dari tabel `campaigns`), total
   pelamar, pelamar baru hari ini (benar-benar hari ini), corong rekrutmen
   yang dihitung dari data, daftar menunggu >3 hari, target vs terisi,
   rekomendasi (dari Sheet), dan tombol "Tarik data terbaru dari Sheet".
2. **Data Seluruh Pelamar** (`/pelamar`) — kartu pelamar, cari + filter
   (termasuk Wawancara / Masa Percobaan / Kontrak / Dipilih), klik kartu →
   detail (`/pelamar/[id]`): umur, domisili, checklist persyaratan, CV
   (diperiksa masih bisa dibuka atau tidak), skor Form, keputusan, jadwal
   wawancara, dan lanjut tahap sampai Kontrak.
3. **Screening** (`/screening`) — antrean kandidat (hanya status Layak /
   Tes WA / Wawancara — yang Gugur tidak tampil), Tes WA 5 pertanyaan
   skor 1–5, tombol Chat WhatsApp (wa.me) dengan sapaan terisi otomatis.
4. **Riwayat Keputusan** (`/riwayat`) — semua keputusan HRD dari
   `activity_log`, lengkap dengan tombol Batalkan.
5. **Login** (`/login`) — masuk per akun (Owner/HRD/Karyawan), PIN di-hash
   scrypt. Semua route lain dilindungi `src/proxy.ts`.

## Data

- Sumber: Google Form “Lamaran Inpack Solution - SuperTim”
  (ID `1tNYhdPKBWyThXnmhrQ9wT0D3r00EUE6O5pRQahmKHls`)
  → Sheet “SuperTim - Lamaran Inpack Solution”
  (ID `1hVlzQHxv76k6yPF1tvnn3uC7RvqXy-Eit9ezVoAeQw0`).
- Seed lokal: `src/db/applicants.json` — 29 pelamar arsip dari Sheet
  (Form Responses 1, baris 2–30), campaign CMP-202611-001. Anomali
  Trifano (skor 95 tapi Gugur) dan Reno (umur 17 tapi Layak) dibiarkan
  apa adanya, menunggu keputusan Amir.
- Tanpa `DATABASE_URL`, aplikasi berjalan dalam **mode arsip baca-saja**
  (spanduk jujur di setiap halaman, semua perubahan dimatikan) — tidak
  ada lagi fallback diam-diam ke data seed dan tidak ada lagi simpanan
  localStorage. Bila `DATABASE_URL` terisi tapi database tidak bisa
  dijangkau, halaman menampilkan pesan error jujur, bukan data lama.
- WA Bisnis: +6289671712020, admin Ifa.
  Sapaan: “Halo, Saya Ifa Admin dari Inpack Solution.”
- Drive CV & lamaran: folder “SuperTim - CV & Lamaran”
  (ID `1qQWLXg5KFiILNApjWedeRmpchPo0basQ`) di dalam folder SOBAT AI.
  Tautan CV diperiksa saat detail dibuka (lihat `src/lib/cv-check.ts`).

## Jalankan lokal

```bash
npm install
cp .env.local.example .env.local   # isi DATABASE_URL Neon; kosong pun bisa build (mode arsip)
npm run dev                        # http://localhost:3000
npm run build
```

## Database (Neon, migrasi — bukan push --force)

```bash
npm run db:apply-migrations   # manual lewat HTTP driver + verifikasi tabel ada
npm run db:seed               # UPSERT campaign + 29 pelamar arsip
npm run db:seed-users         # akun amir (Owner) + ifa (HRD) — PIN dari env, lihat DEPLOY_NOTES.md
```

`npm run build` TIDAK menjalankan migrasi. Jangan pernah memakai
`drizzle-kit push --force` di build untuk data pelamar sungguhan.

Catatan: `drizzle-kit migrate` dengan driver HTTP `@neondatabase/serverless`
keluar kode 0 tapi diam-diam TIDAK membuat tabel. Karena itu migrasi
diterapkan lewat `scripts/db-apply-migrations.ts` (tiap file SQL di
`./drizzle` dijalankan per pernyataan, dicatat di jurnal
`drizzle.__drizzle_migrations`, lalu diverifikasi di `information_schema`).

## Deploy (Zettbos — urusan koordinator, lihat DEPLOY_NOTES.md)

Repo `supertimku` dan domain `supertimku.vercel.app` dibuat koordinator.
Env yang wajib di Vercel (production + preview): `DATABASE_URL` dan
`GOOGLE_API_KEY` (untuk sync Sheet). Neon project wajib region
`aws-ap-southeast-1` (Singapore) — satu database dengan AbsensiKu.
