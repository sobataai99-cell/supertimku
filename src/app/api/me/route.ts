import { getSessionUser } from "@/lib/auth";
import { hasDb } from "@/db";

/**
 * Info pengguna yang sedang login, untuk AppShell (client).
 * Route handler selalu dinamis — dipakai karena layout root harus tetap
 * statis supaya bisa di-prerender (Next.js 16 + cacheComponents):
 * layout TIDAK BOLEH membaca cookies/sesi, kalau tidak build gagal
 * di halaman /_not-found. AppShell mengambil info ini sendiri.
 */
export async function GET() {
  const u = await getSessionUser();
  return Response.json({
    user: u ? { nama: u.nama, role: u.role } : null,
    dbConnected: hasDb,
  });
}
