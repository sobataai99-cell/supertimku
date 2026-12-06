# EVALUASI SUPERTIM — Aplikasi Screening Pelamar Inpack Solution

**Tanggal evaluasi:** 6 Desember 2026 (pukul 05.35–06.00 WIB)
**Aplikasi:** https://lamarin-inpack.vercel.app — **LIVE sejak 5 Desember 2026**
**Kode yang diaudit:** `~/workspace/projects/lamarin-inpack`, commit lokal `9bd3ebe`
(HEAD GitHub `afaa58d` — deployment live berasal dari commit itu; `9bd3ebe` belum di-push)
**Stack:** Next.js 16 + TypeScript + Tailwind 4, Drizzle + Neon Postgres (Singapore)

## Ringkasan eksekutif

Aplikasi ini **bukan aplikasi kosong** — tiga menunya tampil, datanya nyata (29 pelamar),
dan fondasi teknisnya rapi (skema database benar, Server Action sudah ditulis).
Tapi jujur saja: **sebagai alat kerja harian HRD, aplikasi ini baru setengah jalan.**

- **Yang benar-benar jalan:** menampilkan 29 pelamar + detail + CV (tautan), filter dan
  pencarian, Tes WA dengan 5 pertanyaan dan tombol WA, keputusan Lanjut/Cadangan/Tidak
  (di kode terbaru, tapi **belum live**).
- **Yang belum jalan:** alur 6 tahap screening **berhenti di Tes WA** — tidak ada jalan ke
  Wawancara, Masa Percobaan, atau Kontrak Kerja di mana pun di UI. Pelamar baru dari Form
  **tidak pernah sampai ke aplikasi** (Form belum tersambung ke Sheet, dan tidak ada
  sinkronisasi Sheet → database). Skor "AI" **bukan penilaian AI** — sama persis dengan skor
  jawaban Form. Dua dari dua CV yang saya cek **tidak bisa dibuka** dari akun Google yang
  memiliki proyek ini. Dan karena **tidak ada login**, siapa pun yang punya link bisa
  melihat semua data pribadi pelamar dan mengubah keputusan.
- **Yang paling mendesak untuk Ifa:** (1) deploy perubahan Server Action supaya keputusan
  tersimpan bersama di database; (2) perbaiki antrean Screening yang saat ini
  menampilkan Trifano — pelamar berstatus Gugur — sebagai kandidat pertama; (3) putuskan
  status Trifano dan Reno; (4) sambungkan Form → Sheet dan buat sinkronisasi ke database.

## Metode — apa yang saya periksa

- Membaca **seluruh kode** `src/` (17 file): `src/app/*`, `src/components/*`,
  `src/lib/data.ts`, `src/db/*` (schema, seed, index).
- Mengecek **situs live** lewat fetch halaman: `/`, `/screening` (6 Des 2026, 05.38 WIB).
- Mengecek **database Neon (baca saja, tidak ada yang diubah)**: jumlah pelamar, status,
  `screening_steps`, `activity_log`, baris Trifano dan Reno.
- Mengecek **alur data** lewat konektor Google: Form `1tNYhdPKBWyThXnmhrQ9wT0D3r00EUE6O5pRQahmKHls`
  (`linkedSheetId`, jumlah respons) dan Sheet `1hVlzQHxv76k6yPF1tvnn3uC7RvqXy-Eit9ezVoAeQw0`
  (jumlah baris `Form Responses 1`).
- Mengecek **tautan CV** lewat Drive: file CV Trifano dan Fairus, dan isi folder
  `SuperTim - CV & Lamaran`.
- `npm run build` lokal: **berhasil** (compiled 8,4 dtk, TypeScript lolos, 7/7 halaman).

---

## (a) Apakah 3 menu benar-benar menjalankan fungsinya ujung ke ujung?

**Jawaban singkat: menampilkan data — ya. Menjalankan proses sampai selesai — tidak.**

### 1. Dashboard Eksekutif — sebagian besar angkanya tidak dihitung, tapi ditulis tangan

- Corong rekrutmen (`src/app/page.tsx:27-34`) memakai `sheetFunnel`
  (`src/lib/data.ts:118-131`) — sebuah konstanta yang **ditulis manual di kode**
  (Masuk 29, Layak 6, Info WA 4, Lanjut 2, Tes WA 2, Gugur 8). Angka-angka ini
  **tidak berubah** kalau Ifa mengambil keputusan baru di aplikasi. Corong ini
  beku di kondisi 30 November.
- Kartu **"Pelamar Baru Hari Ini"** (`src/app/page.tsx:57`) mengambil hari terakhir
  yang ada pelamarnya (`stats.perDay.at(-1)`), bukan hari ini. Buktinya di live:
  hari ini 6 Desember, tapi kartunya menampilkan **"1 — 27 Nov 2026"**. Labelnya
  salah dan menyesatkan.
- Kartu **"Dipilih / Cadangan"** (`src/app/page.tsx:59`) menampilkan `0 / 5` dengan
  sub-teks hardcode **"Target terisi 0 dari 6 orang"**, dan kartu "Target vs Terisi"
  (`src/app/page.tsx:123`) menulis **"0 dari 6 terisi"** secara hardcode. Kalau nanti
  ada yang dipilih, angka ini tetap 0 sampai kodenya diubah.
- Teks **"Rekomendasi AI: Prioritas 9 • Cadangan 5 • Review manual 9 • Tidak lolos 6"**
  (`src/app/page.tsx:143`) — angka 9 dan 6 ditulis tangan di teks, hanya Prioritas
  dan Cadangan yang dihitung dari data. Akan meleset diam-diam saat data berubah.
- **"Menunggu Terlalu Lama"** memakai batas tanggal hardcode 21 Nov 2026
  (`src/lib/data.ts:256`). Hari ini semua 19 pelamar "Baru" sudah menunggu 9 hari
  lebih, tapi yang dihitung hanya yang masuk sebelum 21 Nov (16 orang). Daftarnya
  juga dibatasi 8 orang tanpa tombol "lihat semua".
- Yang **benar-benar dihitung dari data**: total pelamar, grafik pelamar baru harian,
  jumlah Prioritas (skor 80+) dan Cadangan.
- **Satu kejujuran yang bagus di dashboard:** tertulis jelas bahwa Form tidak mencatat
  sumber per pelamar, jadi peringkat platform (Instagram/TikTok/dll) belum bisa
  dihitung — dan disarankan menambah pertanyaan sumber di Form.

### 2. Data Seluruh Pelamar — menu yang paling fungsional

- 29 kartu, klik → detail lengkap (alamat, umur, SIM C, kerja terakhir, gaji, jobdesk,
  checklist persyaratan, CV, keputusan). Filter nama/domisi/ID, posisi, dan status
  bekerja. Ini menu yang paling selesai.
- Kekurangan: filter status tidak punya opsi Wawancara / Masa Percobaan / Kontrak /
  Dipilih (`src/components/PelamarFilter.tsx`) — status-status itu memang tidak bisa
  terjadi lewat UI saat ini. Tidak ada paginasi (belum masalah di 29 data, akan
  terasa di ratusan). Teks "Campaign CMP-202611-001" ditulis tangan di komponen.

### 3. Screening — antreannya salah isi, dan jalannya buntu

- Antrean (`src/app/screening/page.tsx:11`) mengambil pelamar berstatus layak/tes_wa/
  wawancara **ATAU skor AI ≥ 80 — tanpa peduli statusnya**. Akibatnya pelamar yang
  sudah Gugur tapi skornya ≥ 80 tetap masuk antrean.
- **Bukti live (6 Des 2026, `/screening`): kandidat pertama yang tampil adalah
  Trifano Novandika — yang statusnya GUGUR.** Ifa bisa tanpa sengaja melakukan Tes WA
  ke orang yang sudah digugurkan.
- Setelah Tes WA disimpan, tulisannya: *"lanjutkan kandidat ke Wawancara dari menu
  Data Pelamar"* — tapi di Data Pelamar **tidak ada tombol atau pilihan Wawancara**.
  Jalannya buntu (lihat bagian (b)).
- Tes WA bisa disimpan dalam keadaan kosong (tidak ada skor, tidak ada centang) dan
  tetap tercatat "selesai" dengan skor null — tidak ada validasi
  (`src/components/ScreeningClient.tsx`, `saveResult()`; `src/app/actions.ts:saveWaTest`).
- Skor Tes WA disimpan ke database sebagai `rata-rata × 20` (skala 0–100) sementara
  UI menampilkan skala 1–5 — dua skala yang berbeda tanpa penjelasan.

---

## (b) Apakah 6 tahap screening bisa dijalankan sampai kontrak?

**Tidak. Alurnya berhenti di tahap ke-3 (Tes WA).**

Tahapan yang dijanjikan: Berkas Lolos → Rekomendasi AI → Tes WA → Wawancara →
Masa Percobaan/Training → Kontrak Kerja.

Yang bisa dilakukan di UI saat ini:

| Tahap | Bisa dilakukan? |
|---|---|
| Berkas Lolos | Tidak ada aksi khusus — status awal "Baru" saja |
| Rekomendasi AI | Hanya label dari Sheet, tidak ada penilaian |
| Tes WA | Ya — 5 pertanyaan, skor 1–5, simpan hasil |
| Wawancara | **Tidak ada** — tidak ada penjadwalan, tidak ada tombol lanjut, tidak ada tempat mencatat hasil |
| Masa Percobaan / Training | **Tidak ada** |
| Kontrak Kerja | **Tidak ada** |

Bukti di kode:

- `saveDecision` (`src/app/actions.ts:26-31`) hanya memetakan tiga keputusan ke tiga
  status: Lanjut → `tes_wa`, Cadangan → `cadangan`, Tidak → `gugur`. Tidak ada
  pemetaan ke `wawancara`, `percobaan`, `kontrak`, atau `dipilih` — padahal keempat
  status itu sudah ada di skema (`src/db/schema.ts`) dan labelnya (`STATUS_LABEL`).
- Status `layak` juga tidak bisa dicapai lewat UI (hanya dari data seed). Status
  `dipilih` tidak bisa dicapai sama sekali.
- Tabel `screening_steps` di database **kosong (0 baris)** — tidak pernah ada
  langkah tahap apa pun yang tercatat, termasuk Tes WA yang katanya sudah selesai
  untuk 2 pelamar (Fairus dan Ariel). Tahap-tahap itu hanya hidup sebagai teks di
  layar.
- Indikator tahap di halaman Screening (`src/components/ScreeningClient.tsx:106`)
  mewarnai 3 tahap pertama (`i <= 2`) untuk **semua** kandidat, apa pun status
  sebenarnya. Bukan indikator progres — hanya hiasan statis. Hal yang sama di
  halaman detail (`src/app/pelamar/[id]/page.tsx`).

**Dampak untuk Ifa:** setelah Tes WA selesai, Ifa harus mencatat wawancara,
percobaan, dan kontrak di luar aplikasi (Sheet/WA/catatan). Aplikasi tidak bisa
menjawab "siapa yang sedang wawancara minggu ini" atau "siapa yang sudah kontrak".

---

## (c) Skor dan label "Rekomendasi AI" — dari mana dan seberapa jujur labelnya?

**Skornya dari jawaban Form. Label "AI"-nya tidak jujur.**

- Di database, untuk **29 dari 29 pelamar, `form_score` sama persis dengan
  `ai_score`** (dicek langsung di Neon, 6 Des 2026). Tidak ada satu pun pelamar yang
  skor "AI"-nya berbeda dari skor jawaban Form-nya.
- Aplikasi tidak memanggil layanan AI apa pun (tidak ada SDK AI di `package.json`,
  tidak ada kode penilaian di `src/`). Skor dan rekomendasi hanya **dibaca dari
  kolom yang sudah ada** di data seed.
- Rekomendasi (`PRIORITAS AWAL - REVIEW CV`, `CADANGAN AWAL - REVIEW CV`,
  `REVIEW MANUAL`, `TIDAK LOLOS`) juga ikut dari Sheet, bukan dihitung aplikasi.
- Yang menyesatkan: halaman detail menulis sub-judul *"Skor dari jawaban Form +
  kualitas / prestasi CV (sesuai tab Screening di Sheet)"*
  (`src/app/pelamar/[id]/page.tsx:69`). **Penilaian kualitas/prestasi CV tidak
  pernah terjadi** — tidak ada yang membaca CV pelamar, baik manusia maupun AI.
- Label "Rekomendasi AI" di dashboard dan di kartu pelamar membuat skor jawaban
  Form terlihat seperti hasil analisis cerdas. Untuk HRD yang memakai label ini
  sebagai dasar keputusan, ini menyesatkan.

**Yang benar:** skor adalah nilai jawaban Form (kemungkinan dari mode kuis Google
Form). Itu saja. Label yang jujur: "Skor Form" + "Rekomendasi (dari Sheet)".

---

## (d) Keputusan HRD dan Tes WA tersimpan di mana, terlihat di perangkat lain?

**Di aplikasi live: masih di perangkat masing-masing (localStorage). Perbaikan
sudah ditulis tapi belum live.**

- Deployment live berasal dari commit `afaa58d` (5 Des 2026). Di commit itu,
  keputusan HRD dan hasil Tes WA hanya tersimpan di `localStorage` per perangkat.
  Kalau Ifa menekan "Lanjut" di HP-nya, Amir tidak melihatnya di perangkatnya.
- Commit lokal `9bd3ebe` ("keputusan HRD dan Tes WA tersimpan di database (Server
  Action)", 5 Des 2026, belum di-push) memperbaiki ini: `src/app/actions.ts`
  berisi `saveDecision` (menulis `applicants.status` + `activity_log`) dan
  `saveWaTest` (menulis `screening_steps` + `activity_log`), dan halaman-halaman
  dimuat dinamis dari database (`await connection()` di semua halaman).
- **Bukti database (6 Des 2026, baca saja): `activity_log` berisi 0 baris dan
  `screening_steps` berisi 0 baris.** Tidak satu pun keputusan HRD yang pernah
  tersimpan di database. Semua keputusan yang mungkin sudah dibuat Ifa selama ini
  hanya ada di perangkatnya.
- Catatan tambahan: kalaupun Server Action sudah live, kolom `actor` selalu diisi
  `"Ifa"` (`src/app/actions.ts:34,106`) — siapa pun yang mengklik, tercatat sebagai
  Ifa. Tidak ada identitas pengguna, karena memang tidak ada login (lihat (g)).
- Fallback-nya juga berisiko: kalau database tidak bisa dijangkau, `loadApplicants`
  diam-diam kembali memakai data seed lokal (`src/lib/data.ts`, blok `catch`) —
  tanpa peringatan di layar. Aplikasi bisa menampilkan data basi 30 November
  seolah-olah itu data terbaru.

---

## (e) Alur data pelamar baru — Form → Sheet → aplikasi

**Macet di dua tempat. Pelamar baru tidak akan pernah sampai ke aplikasi.**

Alur yang seharusnya: Form → Sheet → database Neon → aplikasi.
Keadaan sebenarnya (dicek 6 Des 2026):

1. **Form belum tersambung ke Sheet.** Form "Lamaran Inpack Solution - SuperTim"
   (`linkedSheetId: None`) — tidak terhubung ke Sheet mana pun. Ini langkah manual
   1 menit di tampilan Google Forms yang belum dilakukan.
2. **Form itu sendiri belum menerima satu pun respons.** `responses list` = 0.
   (Entah belum disebar, atau pelamar masih memakai Form lama.)
3. **Sheet terakhir diperbarui 27 Nov 2026.** Tab `Form Responses 1` berisi 30 baris
   (header + 29 pelamar), respons terakhir 27/11/2026 10:40:12. Sudah **9 hari**
   tidak ada data baru.
4. **Tidak ada sinkronisasi Sheet → database.** Tidak ada API route (`src/app/api`
   tidak ada), tidak ada cron/job, tidak ada kode yang membaca Sheet. Satu-satunya
   jembatan adalah `npm run db:seed` yang dijalankan manual dari data JSON yang
   disalin tangan pada 30 November.
5. **`seed.ts` tidak bisa memperbarui data yang sudah ada.** Semua insert memakai
   `.onConflictDoNothing()` (`src/db/seed.ts:23,27`) — kalau Sheet dikoreksi
   (misalnya status Trifano/Reno diperbaiki), menjalankan seed ulang **tidak akan
   mengubah apa pun** di database. Dan log-nya menyesatkan: variabel `inserted`
   dihitung dari jumlah iterasi, bukan baris yang benar-benar masuk
   (`src/db/seed.ts:28`) — seed akan selalu melaporkan "29 pelamar" walau 0 yang
   masuk.
6. **Data di aplikasi adalah foto tanggal 30 November.** Terakhir dicek, pelamar
   terakhir di database masuk 27/11/2026 10:40:12. Semua yang terjadi sesudah itu
   tidak ada di aplikasi.

---

## (f) CV / lamaran dari Drive — bisa dibuka dan diverifikasi, atau hanya tautan?

**Hanya tautan, tanpa verifikasi. Dan tautan yang saya cek tidak bisa dibuka
dari akun yang memiliki proyek ini.**

- Aplikasi hanya menampilkan `<a href={cvLink}>` — tidak pernah memeriksa apakah
  tautan itu masih hidup, apakah filenya ada, atau apakah Ifa punya akses.
- **Dicek 6 Des 2026, akun Google Kenzi (pemilik Sheet dan folder SuperTim):**
  - CV Trifano (`drive.google.com/open?id=1uLtWc2Gu3iRkFZFV2xAIcNq0_j22gK7t`):
    **404 — File not found**.
  - CV Fairus (`drive.google.com/open?id=1Etjop0TrG3zzYyDO2-U6X3la9RNX5uiH`):
    **404 — File not found**.
  - Folder **"SuperTim - CV & Lamaran"** (milik Kenzi, sudah diverifikasi ada):
    **berisi 0 file** — tidak ada satu pun CV yang pernah dipindahkan ke sana,
    padahal folder itu dibuat khusus untuk itu pada 30 November.
  - Membuka tautan CV di browser tanpa login Google mendarat di halaman
    **"Google Drive: Sign-in"** — tautannya bukan tautan publik.
- Kemungkinan penyebabnya (belum bisa dipastikan tanpa akses akun Google pertama
  Amir): file CV ada di akun Google yang lain (akun pertama, u/0), atau tidak
  pernah dibagikan, atau sudah dihapus. Yang pasti: **dari sisi aplikasi, tombol
  "Buka CV" tidak bisa diandalkan** — Ifa bisa mengklik dan hanya mendapat halaman
  login atau "file tidak ditemukan", tanpa penjelasan.
- Tombol **"Buka Surat Lamaran"** membuka folder "SuperTim - CV & Lamaran" yang
  kosong — jadi tombol itu saat ini tidak berguna.
- Data JSON-nya sendiri rapi: semua 29 pelamar punya `cvLink` (tidak ada yang
  kosong, semua tautan `drive.google.com`, tidak ada duplikat nama atau nomor WA).

---

## (g) Tidak ada login / autentikasi

**Siapa pun yang punya link bisa melihat segalanya dan mengubah apa pun.**

- Tidak ada `middleware.ts`, tidak ada halaman login, tidak ada pemeriksaan
  sesi di `layout.tsx` atau halaman mana pun. Aplikasi terbuka penuh untuk
  publik.
- Yang bisa dilihat siapa pun: nama, **nomor WA**, email, alamat domisili,
  tempat-tanggal lahir, umur, pekerjaan terakhir, alasan keluar, ekspektasi gaji —
  data pribadi 29 orang. Halaman detail menampilkan semuanya tanpa sensor.
- Yang bisa diubah siapa pun: keputusan Lanjut / Cadangan / Tidak Dilanjutkan
  untuk pelamar mana pun, dan hasil Tes WA. Tidak ada jejak siapa yang mengubah
  (kolom `actor` selalu "Ifa").
- Ini bukan sekadar soal teknis: nomor WA dan data pribadi pelamar adalah data
  sensitif. Link aplikasi yang tersebar (misalnya diteruskan ke grup WA) membuka
  seluruh database pelamar ke orang yang tidak berkepentingan.
- Yang paling mendesak: minimal tambahkan kunci sederhana (misalnya halaman login
  dengan satu kata sandi bersama untuk Ifa dan Amir) sebelum link disebar lebih
  luas. Idealnya: login per pengguna (Ifa = admin, Amir = owner) supaya jejak
  keputusannya jelas.

---

## (h) Hal-hal lain yang ditemukan

### Angka yang bertentangan di halaman yang sama

- Corong menampilkan **Gugur 8**, sementara hitungan per pelamar memberi **7**
  (`src/app/page.tsx:34` vs catatan di halaman yang sama). Halaman itu sendiri
  menulis penjelasan panjang untuk meredakan perbedaan ini — tanda bahwa sumber
  angkanya memang tidak konsisten (Dashboard Sheet menghitung 8, data per pelamar
  menghitung 7; sama untuk Layak Dihubungi: 6 vs 1).
- "Dipilih 0" di corong memakai `sheetFunnel.diterima` (hardcode 0), sementara
  "Cadangan 5" dihitung dari data — dua sumber berbeda dalam satu baris.

### Checklist persyaratan yang kasar

- Cek gaji (`src/lib/data.ts:231`): `/2|3/.test(a.gaji)` — lolos kalau teks gaji
  mengandung angka 2 atau 3 di mana saja. "Rp 12 juta" lolos (ada angka 2),
  "Rp 3,5 juta" lolos (ada angka 3) walau di atas kisaran 2–3 juta.
- Cek SIM C hanya melihat jawaban "YA"/"BELUM" persis; cek domisili hanya
  Surabaya/Sidoarjo/Gresik — wajar, tapi tidak ada penjelasan di UI dari mana
  kriteria ini berasal.

### Keputusan yang tidak bisa dibatalkan / tidak ada riwayat

- Tidak ada tombol "batalkan keputusan" — sekali "Tidak Dilanjutkan", satu-satunya
  jalan kembali adalah mengklik "Lanjut" (yang mengubah status jadi `tes_wa`,
  bukan kembali ke "Baru"). Tidak ada halaman riwayat keputusan, padahal tabel
  `activity_log` sudah disiapkan untuk itu.

### Data tidak konsisten (anomali yang masih menunggu keputusan Amir)

| Pelamar | Masalah | Bukti |
|---|---|---|
| **Trifano Novandika** (APP-202611-003) | Status **Gugur**, tapi skor **95** (tertinggi) dan rekomendasi **PRIORITAS AWAL - REVIEW CV**. Alasan gugur hanya "SCREENING AWAL" — generik, tanpa alasan nyata. | Neon + `applicants.json` |
| **Muhammad Reno Al Yazar** (APP-202611-008) | Status **Layak Dihubungi**, tapi skor **0**, rekomendasi **TIDAK LOLOS**, umur **17** (di bawah syarat 18), SIM C **BELUM**, pengalaman sablon **TIDAK**. | Neon + `applicants.json` |
| **Pebry Muhammad Ginting** (APP-202611-027) | Umur **17** — di bawah syarat — tapi statusnya Gugur (konsisten). Perlu dipastikan umurnya benar 17. | `applicants.json` |
| 3 pelamar skor < 50 masih "Baru" | Ari Suyanto (36), M Revando (48), Abshar Antoro (48) — belum ditriase. Wajar sebagai antrean, tapi sudah menunggu sejak 18 Nov. | `applicants.json` |
| Semua 29 pelamar `source` = "Google Form" | Sumber per pelamar (Instagram/TikTok/dll) tidak tercatat di mana pun — dashboard tidak bisa menjawab "lowongan paling efektif dari mana". | `applicants.json`, `src/lib/data.ts` |

### Hal teknis lain

- **Performa OK untuk ukuran sekarang:** 29 baris, halaman dimuat dinamis per
  permintaan (`await connection()` di semua halaman). Tidak ada paginasi — akan
  terasa kalau pelamar sudah ratusan.
- **Tidak ada penanganan error yang terlihat pengguna:** kalau Neon mati, aplikasi
  diam-diam menampilkan data seed lama (lihat (d)). Tidak ada pesan "database
  tidak terhubung".
- **Judul campaign dan target hardcode** di `src/lib/data.ts` (`campaign` const) —
  tidak dibaca dari tabel `campaigns` di database, jadi mengubah campaign di
  database tidak mengubah tampilan.
- **Konsistensi penamaan:** status `tes_wa` tampil sebagai "Tes WA" di badge,
  tapi di beberapa tempat disebut "Tes WA Selesai" — sebutan yang berbeda untuk
  hal yang sama.
- **Tidak ada ekspor data** (misalnya unduh CSV/Excel daftar pelamar) — Ifa tidak
  bisa membawa daftar ke rapat tanpa membuka aplikasi.
- **Tidak ada notifikasi/pengingat** — pelamar yang menunggu 9 hari lebih tidak
  memunculkan peringatan apa pun selain daftar "Menunggu Terlalu Lama" yang
  batasnya hardcode.

---

## Daftar perbaikan yang disarankan (diurutkan dari yang paling berdampak untuk Ifa)

### P0 — Lakukan dulu, sebelum Ifa bekerja lebih jauh

1. **Deploy commit `9bd3ebe`** (Server Action) — supaya keputusan HRD dan Tes WA
   tersimpan di database dan terlihat di semua perangkat. Tanpa ini, keputusan
   Ifa bisa hilang atau berbeda-beda per perangkat. *(Butuh persetujuan Amir;
   kode sudah siap dan lolos build.)*
2. **Perbaiki antrean Screening** (`src/app/screening/page.tsx:11`): keluarkan
   pelamar berstatus Gugur dari antrean — syarat skor ≥ 80 saja tidak cukup.
   Trifano yang sudah Gugur tidak boleh muncul sebagai kandidat pertama.
3. **Tambahkan login sederhana** — minimal satu kata sandi bersama untuk Ifa dan
   Amir — sebelum link aplikasi disebar lebih luas. Data pribadi 29 pelamar saat
   ini terbuka untuk siapa pun yang punya link.
4. **Putuskan status Trifano dan Reno** (menunggu Amir): Trifano tetap Gugur atau
   kembali ke proses; Reno koreksi jadi Gugur atau tetap Layak. Perbaiki juga di
   database, bukan hanya di Sheet — karena seed tidak bisa memperbarui data lama.

### P1 — Supaya alur kerja benar-benar jalan ujung ke ujung

5. **Lengkapi tahap Wawancara → Percobaan → Kontrak**: tombol "Lanjut ke
   Wawancara" (dengan jadwal + alamat), pencatatan hasil wawancara, lalu lanjut
   ke Masa Percobaan dan Kontrak. Isi tabel `screening_steps` yang saat ini kosong,
   dan tampilkan progres tahap per pelamar (bukan pil statis).
6. **Perbaiki alur data pelamar baru**: (a) sambungkan Form ke Sheet (manual, 1
   menit di Google Forms); (b) buat sinkronisasi Sheet → Neon (skrip terjadwal
   atau tombol "Tarik data terbaru" di aplikasi) — termasuk logika *update*,
   bukan hanya insert, supaya koreksi di Sheet ikut masuk ke database.
7. **Perbaiki label "Rekomendasi AI"**: ganti jadi "Skor Form" dan hapus klaim
   "kualitas/prestasi CV" di halaman detail sampai benar-benar ada penilaian CV.
   Kalau mau sungguhan, tambahkan penilaian CV (manual oleh Ifa, atau AI) sebagai
   kolom terpisah.
8. **Perbaiki CV Drive**: pastikan file CV bisa dibuka Ifa (cek akun mana yang
   memiliki file, atau pindahkan salinannya ke folder "SuperTim - CV & Lamaran"
   yang saat ini kosong). Tambahkan pengecekan tautan di aplikasi — tampilkan
   peringatan kalau tautan mati, bukan tombol yang mengarah ke halaman login.
9. **Hitung angka dashboard dari data, bukan dari konstanta**: corong, "Pelamar
   Baru Hari Ini" (harus benar-benar hari ini, atau ganti labelnya), "Target
   terisi", "Review manual / Tidak lolos", dan batas "Menunggu Terlalu Lama"
   (pakai "lebih dari 3 hari" yang dinamis, bukan tanggal 21 Nov 2026).

### P2 — Kualitas dan kenyamanan

10. **Validasi input**: alasan "Tidak Dilanjutkan" yang katanya wajib harus
    benar-benar wajib; Tes WA kosong tidak boleh tersimpan sebagai "selesai";
    satukan skala skor Tes WA (1–5 di UI dan di database).
11. **Halaman riwayat keputusan** dari `activity_log` + tombol batalkan keputusan.
12. **Perbaiki cek gaji** di checklist (urai angka kisaran, bukan regex `/2|3/`).
13. **Tambahkan pertanyaan sumber di Form** ("Dari mana Anda tahu lowongan ini?")
    supaya dashboard bisa menampilkan platform paling efektif.
14. **Ekspor CSV** daftar pelamar untuk rapat, dan pencarian di dashboard.
15. **Pesan error yang jujur** kalau database tidak terhubung — jangan diam-diam
    menampilkan data lama.

---

## Catatan penutup

Aplikasi ini **layak dipakai sebagai papan tampil** (melihat 29 pelamar, detail,
dan CV) dan **belum layak sebagai alat proses** (menjalankan screening sampai
kontrak dan menerima pelamar baru). Jarak antara keduanya bukan soal tampilan —
fondasinya sudah benar (skema database, Server Action, pemisahan data) — tapi
soal menyelesaikan alurnya: keputusan yang tersimpan bersama, tahap yang bisa
dijalankan sampai akhir, data baru yang mengalir, dan label yang jujur.

*Catatan restyle: dalam sesi yang sama, tampilan aplikasi juga diubah mengikuti
tema ERP 4 Pilar / OperationKu (sidebar navy, kartu statistik gradien, footer
"by Rancang Alur"). Perubahan tampilan tidak mengubah data atau skema database.*
