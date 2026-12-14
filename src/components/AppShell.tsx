"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/actions";
import type { SessionUser } from "@/lib/auth";

/**
 * Simbol menu (aturan tetap 2026-12-14): tiap menu sidebar bersimbol yang
 * mewakili maknanya, BUKAN ubin huruf singkatan — saat menu diciutkan hanya
 * simbol yang tampil, jadi harus tetap dikenali (+ title/tooltip nama menu).
 * lucide-react belum jadi dependensi SuperTimKu, jadi dipakai SVG inline
 * gaya Lucide (viewBox 24, stroke 2, round caps/joins), set yang sama antar
 * aplikasi Rancang Alur. Pemetaan: Dashboard=LayoutDashboard,
 * Data Pelamar=Users, Screening=ClipboardCheck,
 * Riwayat Keputusan=History.
 *
 * Pengaturan (aturan tetap 2026-12-14): SuperTimKu saat ini TIDAK punya
 * bagian/halaman Pengaturan di sidebar (menu datar 4 item, tanpa sub-menu),
 * jadi tidak ada menu Pengaturan yang dibuat-buat. Bila kelak halaman
 * pengaturan ditambah, ia wajib masuk sebagai satu menu berpanah
 * (▸ tertutup, ▾ terbuka, seluruh baris tombol toggle termasuk saat aktif)
 * dengan item-itemnya sebagai sub-menu, bukan label bagian yang selalu
 * terbuka. Visibilitas menu per role tidak diubah oleh aturan ini.
 */
const ICON_PATHS: Record<string, React.ReactNode> = {
  LayoutDashboard: (
    <>
      <rect width="7" height="9" x="3" y="3" rx="1" />
      <rect width="7" height="5" x="14" y="3" rx="1" />
      <rect width="7" height="9" x="14" y="12" rx="1" />
      <rect width="7" height="5" x="3" y="16" rx="1" />
    </>
  ),
  Users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  ClipboardCheck: (
    <>
      <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <path d="m9 14 2 2 4-4" />
    </>
  ),
  History: (
    <>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l4 2" />
    </>
  ),
  Menu: (
    <>
      <line x1="4" x2="20" y1="6" y2="6" />
      <line x1="4" x2="20" y1="12" y2="12" />
      <line x1="4" x2="20" y1="18" y2="18" />
    </>
  ),
  X: (
    <>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </>
  ),
  ChevronsLeft: (
    <>
      <path d="m11 17-5-5 5-5" />
      <path d="m18 17-5-5 5-5" />
    </>
  ),
  ChevronsRight: (
    <>
      <path d="m6 17 5-5-5-5" />
      <path d="m13 17 5-5-5-5" />
    </>
  ),
};

function MenuIcon({ name, className = "h-5 w-5 shrink-0" }: { name: string; className?: string }) {
  return (
    <svg
      data-menu-icon={name}
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

const NAV = [
  { href: "/", label: "Dashboard", icon: "LayoutDashboard" },
  { href: "/pelamar", label: "Data Pelamar", icon: "Users" },
  { href: "/screening", label: "Screening", icon: "ClipboardCheck" },
  { href: "/riwayat", label: "Riwayat Keputusan", icon: "History" },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({ pathname, collapsed, onNavigate }: { pathname: string; collapsed?: boolean; onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1 px-3" aria-label="Menu utama">
      {NAV.map((n) => {
        const active = isActive(pathname, n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            onClick={onNavigate}
            title={n.label}
            aria-label={collapsed ? n.label : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
              active
                ? "bg-blue-800 text-white shadow-[0_2px_8px_rgba(0,0,0,0.35)]"
                : "text-blue-100 hover:bg-blue-900/60 hover:text-white"
            } ${collapsed ? "justify-center px-2" : ""}`}
          >
            <MenuIcon name={n.icon} />
            {!collapsed && <span>{n.label}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

function NavLinksLive({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return <NavLinks pathname={pathname} collapsed={collapsed} onNavigate={onNavigate} />;
}

function NavLinksSuspense({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  return (
    <Suspense fallback={<NavLinks pathname="" collapsed={collapsed} onNavigate={onNavigate} />}>
      <NavLinksLive collapsed={collapsed} onNavigate={onNavigate} />
    </Suspense>
  );
}

function BrandRow({ collapsed }: { collapsed?: boolean }) {
  return (
    <Link
      href="/"
      title={collapsed ? "SuperTimKu — Dashboard" : undefined}
      aria-label={collapsed ? "SuperTimKu — Dashboard" : undefined}
      className={`flex items-center gap-3 px-4 py-4 ${collapsed ? "justify-center px-2" : ""}`}
    >
      <img
        src="/logo-icon.png"
        alt="Logo SuperTimKu"
        className="h-10 w-10 shrink-0 rounded-xl bg-white object-cover p-0.5"
      />
      {!collapsed && (
        <span>
          <span className="block text-base font-bold tracking-tight text-white">SuperTimKu</span>
          <span className="block text-xs text-blue-200">Inpack Solution</span>
        </span>
      )}
    </Link>
  );
}

/**
 * Blok brand Rancang Alur — PALING BAWAH sidebar, di bawah tombol
 * "Ciutkan menu" (aturan branding terbaru). Logo lockup lengkap di
 * dalam kotak putih kecil yang rapat (w-[140px]).
 */
function BrandFooter({ collapsed }: { collapsed?: boolean }) {
  if (collapsed) return null;
  return (
    <div className="border-t border-white/15 px-4 pt-2 pb-4 text-center">
      <p className="text-[11px] leading-tight text-blue-300/70">by</p>
      <div className="mx-auto mt-1 w-[140px] rounded-xl bg-white p-1.5">
        <img src="/rancang-alur.png" alt="RancangAlur" className="h-auto w-full" />
      </div>
      <p className="mt-1.5 text-[11px] font-medium leading-tight text-blue-200">Rancang Sistem Sesuai Alurmu</p>
    </div>
  );
}

function UserBox({ user, collapsed }: { user: SessionUser | null; collapsed?: boolean }) {
  if (collapsed || !user) return null;
  const roleLabel = user.role === "owner" ? "Owner" : user.role === "hrd" ? "HRD / Admin" : "Karyawan";
  return (
    <div className="mx-3 mt-4 rounded-xl border border-blue-800/60 bg-blue-950/70 px-3 py-2 text-xs font-semibold text-blue-100">
      Masuk sebagai: {user.nama} ({roleLabel})
      <form action={logoutAction} className="mt-1">
        <button type="submit" className="text-[11px] font-bold text-blue-300 underline hover:text-white">
          Keluar
        </button>
      </form>
    </div>
  );
}

export default function AppShell({
  children,
  user,
  dbConnected,
}: {
  children: React.ReactNode;
  user: SessionUser | null;
  dbConnected: boolean;
}) {
  // Info pengguna diambil dari /api/me setelah halaman dimuat — layout root
  // harus tetap statis (tidak boleh membaca sesi), jadi badge "Masuk sebagai"
  // diisi dari sini. Prop `user` dari server selalu null.
  const [me, setMe] = useState<SessionUser | null>(user);
  useEffect(() => {
    let aktif = true;
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (aktif && d && d.user) setMe(d.user);
      })
      .catch(() => {});
    return () => {
      aktif = false;
    };
  }, []);
  // usePathname() di dalam AppShellInner dibungkus Suspense supaya shell
  // tetap bisa diprerender (Next.js 16 + cacheComponents).
  return (
    <Suspense
      fallback={
        <div className="min-h-full">
          <main className="mx-auto w-full max-w-6xl px-4 py-8">{children}</main>
        </div>
      }
    >
      <AppShellInner user={me} dbConnected={dbConnected}>
        {children}
      </AppShellInner>
    </Suspense>
  );
}

function AppShellInner({
  children,
  user,
  dbConnected,
}: {
  children: React.ReactNode;
  user: SessionUser | null;
  dbConnected: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();

  // Halaman login tampil tanpa sidebar (layar masuk saja).
  if (pathname === "/login") {
    return (
      <div className="min-h-full">
        <main className="mx-auto w-full max-w-md px-4 py-10">{children}</main>
      </div>
    );
  }

  const sidebarBody = (isDrawer: boolean) => (
    <div className="flex h-full flex-col">
      <BrandRow collapsed={isDrawer ? false : collapsed} />
      <div className="border-t border-blue-900/60" />
      <div className="mt-3 flex-1 overflow-y-auto">
        <NavLinksSuspense
          collapsed={isDrawer ? false : collapsed}
          onNavigate={isDrawer ? () => setDrawerOpen(false) : undefined}
        />
        <UserBox user={user} collapsed={isDrawer ? false : collapsed} />
      </div>
      {/* Ciutkan menu — DI ATAS blok brand (aturan terbaru). */}
      {!isDrawer && (
        <div className="border-t border-white/15 p-3">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-blue-300/70 hover:bg-white/10 hover:text-white ${
              collapsed ? "justify-center px-2" : "text-left"
            }`}
            aria-label={collapsed ? "Perlebar menu" : "Ciutkan menu"}
            title={collapsed ? "Perlebar menu" : "Ciutkan menu"}
          >
            <MenuIcon name={collapsed ? "ChevronsRight" : "ChevronsLeft"} className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Ciutkan menu</span>}
          </button>
        </div>
      )}
      <BrandFooter collapsed={isDrawer ? false : collapsed} />
    </div>
  );

  return (
    <div className="min-h-full">
      {/* Sidebar desktop — gradien navy seperti ERP 4 Pilar / OperationKu */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col bg-gradient-to-b from-[#0a0f38] to-[#141a52] transition-all lg:flex ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        {sidebarBody(false)}
      </aside>

      {/* Drawer HP */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#0a0f38]/60" onClick={() => setDrawerOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-gradient-to-b from-[#0a0f38] to-[#141a52]">
            <div className="flex justify-end p-2">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup menu"
                className="rounded-lg px-3 py-2 text-blue-300/80 hover:text-white"
              >
                <MenuIcon name="X" />
              </button>
            </div>
            <div className="h-[calc(100%-3rem)]">{sidebarBody(true)}</div>
          </aside>
        </div>
      )}

      {/* Bar atas HP */}
      <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-slate-700"
          aria-label="Buka menu"
        >
          <MenuIcon name="Menu" />
        </button>
        <img src="/logo-icon.png" alt="Logo SuperTimKu" className="h-9 w-9 shrink-0 rounded-lg bg-white object-cover p-0.5" />
        <div className="min-w-0">
          <p className="truncate text-base font-bold text-[#0a0f38]">SuperTimKu</p>
          <p className="truncate text-xs text-slate-500">Inpack Solution — Rekrutmen &amp; HRD</p>
        </div>
        {user && (
          <span className="ml-auto shrink-0 rounded-full bg-blue-800 px-3 py-1 text-xs font-semibold text-white">
            {user.nama}
          </span>
        )}
      </header>

      {/* Konten */}
      <div className={`transition-all ${collapsed ? "lg:pl-20" : "lg:pl-64"}`}>
        <main className="mx-auto w-full max-w-6xl px-4 py-8">
          {!dbConnected && (
            <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900">
              <strong>Mode arsip — database belum terhubung.</strong> Yang tampil di
              bawah ini adalah arsip 29 pelamar (salinan Sheet {`30 Nov 2026`}),
              bukan data terbaru. Login dan semua perubahan dimatikan sampai
              DATABASE_URL diisi dan akun di-seed (lihat DEPLOY_NOTES.md).
              Keputusan baru dari Form tidak akan masuk sampai sinkronisasi
              Sheet diaktifkan.
            </div>
          )}
          {children}
        </main>
        <footer className="mx-auto w-full max-w-6xl px-4 pb-8 text-xs text-slate-500">
          <p>
            SuperTimKu — data dari Google Form “Lamaran Inpack Solution - SuperTim” → Sheet
            “SuperTim - Lamaran Inpack Solution”. WA Bisnis: +62 896-7171-2020.
          </p>
        </footer>
      </div>
    </div>
  );
}
