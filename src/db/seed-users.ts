/**
 * Seed akun awal SuperTimKu (Owner + HRD/Admin) ke Neon.
 * Jalankan:  npm run db:apply-migrations && npm run db:seed-users
 *
 * PIN dibaca dari environment (.env.local):
 *   INITIAL_OWNER_PIN  — PIN akun Owner (username: amir)
 *   INITIAL_HRD_PIN    — PIN akun HRD/Admin (username: ifa)
 * Bila env tidak ada, skrip membuat PIN acak 6 digit, meng-hash-nya, dan
 * MENCETAKNYA SEKALI ke stdout — sampaikan ke pemilik akun lewat jalur
 * aman, jangan tempel ke file/chat lain.
 *
 * PIN TIDAK PERNAH ditulis ke file mana pun dan TIDAK PERNAH disimpan
 * apa adanya di database — hanya hash scrypt + salt acak (src/lib/auth.ts).
 * TIDAK ADA PIN default/hardcode di kode.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "./index";
import * as schema from "./schema";
import { hashPin } from "../lib/pin";

function pinFromEnv(name: string): { pin: string; fromEnv: boolean } {
  const v = (process.env[name] ?? "").trim();
  if (v) return { pin: v, fromEnv: true };
  return { pin: String(100000 + randomInt(900000)), fromEnv: false };
}

async function upsertUser(
  username: string,
  nama: string,
  role: string,
  pin: string,
) {
  const pinHash = await hashPin(pin);
  const existing = await db!
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.username, username))
    .limit(1);
  if (existing.length > 0) {
    await db!
      .update(schema.users)
      .set({ nama, pinHash, role, aktif: 1 })
      .where(eq(schema.users.id, existing[0].id));
    return "diperbarui (PIN diganti)";
  }
  await db!.insert(schema.users).values({ nama, username, pinHash, role, aktif: 1 });
  return "dibuat";
}

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  const owner = pinFromEnv("INITIAL_OWNER_PIN");
  const hrd = pinFromEnv("INITIAL_HRD_PIN");

  const ownerRes = await upsertUser("amir", "Amir", "owner", owner.pin);
  const hrdRes = await upsertUser("ifa", "Ifa", "hrd", hrd.pin);

  console.log(`Akun Owner (username: amir) ${ownerRes}.`);
  console.log(`Akun HRD/Admin (username: ifa) ${hrdRes}.`);
  if (!owner.fromEnv) {
    console.log(`PIN AWAL OWNER (amir) — hanya tampil sekali di sini: ${owner.pin}`);
  } else {
    console.log("PIN Owner diambil dari INITIAL_OWNER_PIN (tidak ditampilkan).");
  }
  if (!hrd.fromEnv) {
    console.log(`PIN AWAL HRD (ifa) — hanya tampil sekali di sini: ${hrd.pin}`);
  } else {
    console.log("PIN HRD diambil dari INITIAL_HRD_PIN (tidak ditampilkan).");
  }
  console.log("Simpan PIN di atas ke pemilik akun lewat jalur aman, lalu hapus jejaknya dari terminal.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
