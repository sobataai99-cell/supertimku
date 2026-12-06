/**
 * Seed SuperTimKu ke Neon — UPSERT berdasarkan ID pelamar.
 * Jalankan:  npm run db:apply-migrations && npm run db:seed
 * Membutuhkan DATABASE_URL di .env.local. TIDAK memakai drizzle-kit push --force.
 *
 * Berbeda dengan seed SuperTim lama (onConflictDoNothing): koreksi di
 * applicants.json / Sheet ikut mengubah database — baris yang sudah ada
 * di-UPDATE, bukan dilewati diam-diam. Log menghitung baris yang
 * benar-benar masuk vs diubah (bukan jumlah iterasi).
 *
 * Data: 29 pelamar arsip (salinan Sheet 30 Nov 2026) + campaign
 * CMP-202611-001. Anomali Trifano (skor 95 tapi Gugur) dan Reno (umur 17
 * tapi Layak) DIBIARKAN apa adanya — menunggu keputusan Amir.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { db } from "./index";
import * as schema from "./schema";
import applicants from "./applicants.json";

async function main() {
  if (!db) throw new Error("DATABASE_URL belum diisi di .env.local");
  await db
    .insert(schema.campaigns)
    .values({
      id: "CMP-202611-001",
      name: "Sablon & Gudang Batch Nov 2026",
      positions: "Operator Mesin Sablon, Gudang & Pengiriman",
      sources: "Instagram, TikTok, Glints, JobStreet, Referensi, Spanduk, Google Form",
      status: "Aktif",
      targetHires: 6,
    })
    .onConflictDoUpdate({
      target: schema.campaigns.id,
      set: {
        name: "Sablon & Gudang Batch Nov 2026",
        positions: "Operator Mesin Sablon, Gudang & Pengiriman",
        sources: "Instagram, TikTok, Glints, JobStreet, Referensi, Spanduk, Google Form",
        status: "Aktif",
        targetHires: 6,
      },
    });

  let inserted = 0;
  let updated = 0;
  for (const a of applicants as typeof schema.applicants.$inferInsert[]) {
    const existing = await db
      .select({ id: schema.applicants.id })
      .from(schema.applicants)
      .where(eq(schema.applicants.id, a.id))
      .limit(1);
    if (existing.length > 0) {
      // Koreksi ikut masuk — tapi status hasil keputusan HRD di aplikasi
      // TIDAK ditimpa oleh seed arsip.
      const { status, ...rest } = a;
      void status;
      await db.update(schema.applicants).set(rest).where(eq(schema.applicants.id, a.id));
      updated++;
    } else {
      await db.insert(schema.applicants).values(a);
      inserted++;
    }
  }
  console.log(
    `Seed selesai: ${inserted} pelamar baru masuk, ${updated} pelamar diperbarui (dari ${applicants.length} baris arsip), 1 campaign (CMP-202611-001).`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
