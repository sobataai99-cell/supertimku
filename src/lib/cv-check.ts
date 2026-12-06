/**
 * Pemeriksaan tautan CV (Drive) saat menampilkan detail pelamar.
 *
 * Kejujuran yang penting di sini: tautan `drive.google.com/open?id=...`
 * yang tidak dibagikan publik akan mendarat di halaman login Google —
 * dan dari server (tanpa login Google siapa pun) tautan file yang ADA
 * tapi privat TIDAK BISA dibedakan dari file yang sudah DIHAPUS: keduanya
 * berakhir di accounts.google.com. Karena itu pemeriksaannya dua lapis:
 *
 * 1. Bila GOOGLE_API_KEY tersedia: Drive API v3 files.get — bisa
 *    membedakan 200 (file ada & publik), 404 (file tidak ditemukan),
 *    dan 403 (file ada tapi tidak dibagikan).
 * 2. Tanpa kunci: ikuti rantai redirect secara manual (tanpa mengunduh
 *    isi). Bila berakhir di accounts.google.com -> "login" (tautan
 *    membutuhkan login Google — tombol tetap ditampilkan DENGAN
 *    penjelasan, bukan diam-diam). Bila HTTP >= 400 -> "dead".
 *
 * Hasil: { kind: "ok" | "login" | "dead" | "unknown", note }.
 */
export type CvCheck = {
  kind: "ok" | "login" | "dead" | "unknown";
  status: number | null;
  note: string;
};

function fileIdFromUrl(url: string): string | null {
  const m = url.match(/[?&]id=([A-Za-z0-9_-]+)/) ?? url.match(/\/d\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

export async function checkCvLink(url: string): Promise<CvCheck> {
  if (!url) return { kind: "dead", status: null, note: "Belum ada tautan CV." };

  // Lapis 1: Drive API (bila kunci tersedia) — satu-satunya cara yang
  // bisa membedakan file yang dihapus (404) dari file privat (403).
  const apiKey = process.env.GOOGLE_API_KEY;
  const fileId = fileIdFromUrl(url);
  if (apiKey && fileId) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?key=${encodeURIComponent(apiKey)}&fields=id,name`,
        { signal: controller.signal },
      );
      clearTimeout(timer);
      if (res.status === 200) {
        return { kind: "ok", status: 200, note: "Tautan CV bisa dibuka (file ditemukan di Drive)." };
      }
      if (res.status === 404) {
        return {
          kind: "dead",
          status: 404,
          note: "Tautan CV tidak bisa dibuka (404 — file tidak ditemukan di Drive). File mungkin sudah dihapus — minta pelamar mengirim ulang CV-nya.",
        };
      }
      if (res.status === 403) {
        return {
          kind: "login",
          status: 403,
          note: "File CV ada di Drive tapi belum dibagikan — tautan ini meminta login Google dan akses ke file tersebut. Minta pemilik file membagikannya ke akun HRD.",
        };
      }
      return { kind: "unknown", status: res.status, note: `Drive API mengembalikan HTTP ${res.status} — status tautan belum bisa dipastikan.` };
    } catch {
      // Jatuh ke lapis 2.
    }
  }

  // Lapis 2: ikuti redirect manual (tanpa unduh isi halaman login).
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    let current = url;
    for (let hop = 0; hop < 6; hop++) {
      const res = await fetch(current, { redirect: "manual", signal: controller.signal });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) return { kind: "unknown", status: res.status, note: "Tautan CV mengarah ke tempat yang tidak dikenal." };
        current = new URL(loc, current).toString();
        const host = new URL(current).hostname;
        if (host === "accounts.google.com") {
          return {
            kind: "login",
            status: res.status,
            note: "Tautan CV ini meminta login Google — file belum dibagikan sebagai tautan publik. Pastikan Anda login Google dengan akun yang punya akses ke file ini; bila sudah login dan tetap tidak terbuka, file mungkin sudah dihapus atau belum dibagikan.",
          };
        }
        continue;
      }
      if (res.status >= 400) {
        return {
          kind: "dead",
          status: res.status,
          note: `Tautan CV tidak bisa dibuka (HTTP ${res.status}). File mungkin sudah dihapus — minta pelamar mengirim ulang CV-nya.`,
        };
      }
      return { kind: "ok", status: res.status, note: "Tautan CV bisa dibuka." };
    }
    return { kind: "unknown", status: null, note: "Rantai redirect tautan CV terlalu panjang — status belum bisa dipastikan." };
  } catch {
    return {
      kind: "unknown",
      status: null,
      note: "Tautan CV tidak bisa diperiksa saat ini (koneksi gagal). Coba buka manual — bila mendarat di halaman login Google, file belum dibagikan ke akun ini.",
    };
  } finally {
    clearTimeout(timer);
  }
}
