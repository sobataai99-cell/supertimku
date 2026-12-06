import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Nama cookie sesi — sama dengan SESSION_COOKIE di src/lib/auth.ts.
// Sengaja ditulis ulang di sini (bukan import) supaya proxy tetap ringan
// dan tidak menarik modul database (lihat panduan Proxy Next.js 16).
const SESSION_COOKIE = "supertimku_session";

/**
 * Next.js 16: `middleware.ts` sudah deprecated dan diganti `proxy.ts`
 * (fungsi dan cara kerjanya sama). File ini melindungi semua route
 * kecuali /login dan aset statis.
 *
 * Proxy hanya memeriksa ADA/TIDAKNYA cookie sesi (pemeriksaan optimistis,
 * sesuai panduan auth Next.js) — validasi penuh terhadap tabel
 * user_sessions dilakukan di Server Component / Server Action
 * (src/lib/auth.ts). Server Action TIDAK PERNAH hanya mengandalkan proxy.
 *
 * MODE ARSIP: bila DATABASE_URL belum diisi, tidak ada tabel users yang
 * bisa diperiksa — aplikasi berjalan sebagai pratinjau arsip baca-saja
 * (spanduk jujur di setiap halaman, semua perubahan dimatikan). Proxy
 * membiarkan lewat dalam mode ini; begitu DATABASE_URL diisi + akun
 * di-seed, login menjadi wajib. Lihat DEPLOY_NOTES.md.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasDb = Boolean(process.env.DATABASE_URL);
  const token = request.cookies.get(SESSION_COOKIE)?.value;

  if (!hasDb) return NextResponse.next();

  if (pathname === "/login") {
    if (token) return NextResponse.redirect(new URL("/", request.url));
    return NextResponse.next();
  }
  if (!token) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    // Semua route halaman, kecuali aset statis, _next, favicon, dan file
    // publik. Route /api sengaja TIDAK masuk proxy — tiap Route Handler
    // memeriksa sesi sendiri dan mengembalikan JSON 401/403 yang bersih
    // (bukan redirect HTML ke /login).
    "/((?!api|_next/static|_next/image|favicon.ico|icon.png|.*\\.(?:png|jpg|jpeg|svg|ico|css|js|map)$).*)",
  ],
};
