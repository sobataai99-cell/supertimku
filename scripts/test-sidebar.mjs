/**
 * Uji HTTP sidebar SuperTimKu (aturan simbol menu + Pengaturan 2026-12-14).
 *
 * Jalankan server lokal mode arsip dulu (tanpa DATABASE_URL, supaya tidak
 * menyentuh database live dan sidebar bisa dilihat tanpa login), mis.:
 *   DATABASE_URL= npx next start -p <port>
 * lalu:
 *   node scripts/test-sidebar.mjs http://localhost:<port>
 *
 * SuperTimKu tidak punya bagian/halaman Pengaturan dan tidak punya
 * sub-menu (menu datar 4 item), jadi uji toggle sub-menu tidak berlaku;
 * yang diuji: simbol tampil per menu, tidak ada ubin huruf singkatan,
 * title/tooltip nama menu ada (untuk keadaan ciut), tidak ada bagian
 * Pengaturan yang selalu terbuka, dan route tetap sehat.
 */
import { readFileSync } from "node:fs";

const base = (process.argv[2] || "http://localhost:3100").replace(/\/$/, "");
let gagal = 0;
function cek(nama, ok, detail = "") {
  console.log(`${ok ? "LOLOS" : "GAGAL"}  ${nama}${detail ? ` — ${detail}` : ""}`);
  if (!ok) gagal += 1;
}

const MENU = [
  { href: "/", label: "Dashboard", icon: "LayoutDashboard" },
  { href: "/pelamar", label: "Data Pelamar", icon: "Users" },
  { href: "/screening", label: "Screening", icon: "ClipboardCheck" },
  { href: "/riwayat", label: "Riwayat Keputusan", icon: "History" },
];

for (const m of MENU) {
  const r = await fetch(`${base}${m.href}`, { redirect: "manual" });
  const html = await r.text();
  cek(`GET ${m.href} 200 (mode arsip)`, r.status === 200, `status ${r.status}`);
  for (const item of MENU) {
    cek(
      `  simbol ${item.icon} tampil di ${m.href}`,
      html.includes(`data-menu-icon="${item.icon}"`),
    );
    cek(
      `  tooltip title="${item.label}" ada di ${m.href}`,
      html.includes(`title="${item.label}"`),
    );
  }
  cek(`  tidak ada bagian Pengaturan terbuka di ${m.href}`, !html.includes(">Pengaturan<"));
  cek(`  tombol Ciutkan menu ada di ${m.href}`, html.includes("Ciutkan menu"));
}

const login = await fetch(`${base}/login`, { redirect: "manual" });
cek("GET /login 200", login.status === 200, `status ${login.status}`);

// Pemeriksaan sumber: keadaan ciut + tidak ada ubin huruf singkatan.
const shell = readFileSync(new URL("../src/components/AppShell.tsx", import.meta.url), "utf8");
cek("sumber: aria-label nama menu saat ciut", shell.includes("aria-label={collapsed ? n.label : undefined}"));
cek("sumber: ikon gaya Lucide (viewBox 24, stroke 2, round caps)", shell.includes('viewBox="0 0 24 24"') && shell.includes('strokeWidth="2"') && shell.includes('strokeLinecap="round"'));
cek("sumber: tidak ada ubin huruf singkatan menu", !/label\.slice\(0,\s*1\)|label\[0\]|charAt\(0\)/.test(shell));
cek("sumber: tidak ada menu Pengaturan dibuat-buat", !shell.includes('label: "Pengaturan"'));

console.log(gagal === 0 ? "\nSEMUA UJI LOLOS" : `\n${gagal} UJI GAGAL`);
process.exit(gagal === 0 ? 0 : 1);
