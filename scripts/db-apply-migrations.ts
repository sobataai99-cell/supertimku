/**
 * Terapkan migrasi Drizzle ke Neon SECARA MANUAL lewat HTTP driver.
 * Jalankan:  npm run db:apply-migrations
 *
 * PELAJARAN DARI SUPERTIM LAMA: `drizzle-kit migrate` dengan driver HTTP
 * @neondatabase/serverless bisa keluar kode 0 TANPA membuat tabel apa pun
 * (diam-diam tidak jalan). Skrip ini TIDAK memakai drizzle-kit migrate:
 * ia membaca tiap file drizzle/NNNN_*.sql, menjalankan tiap pernyataan
 * (dipisah "--> statement-breakpoint") lewat neon HTTP (client.query,
 * pola yang sudah terbukti di ERP 4 Pilar), lalu MEMVERIFIKASI bahwa
 * semua tabel benar-benar ada di information_schema — dan gagal dengan
 * jelas bila ada yang hilang.
 *
 * Idempotent: migrasi yang hash-nya sudah ada di jurnal drizzle dilewati;
 * pernyataan CREATE yang sudah ada ditangkap ("already exists") dan dilewati.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";

const EXPECTED_TABLES = [
  "campaigns",
  "applicants",
  "screening_steps",
  "activity_log",
  "interviews",
  "users",
  "user_sessions",
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL belum diisi di .env.local");
  const client = neon(url);
  const dir = join(process.cwd(), "drizzle");
  const files = readdirSync(dir)
    .filter((f) => /^\d+_.*\.sql$/.test(f))
    .sort();
  if (files.length === 0) throw new Error("Tidak ada file migrasi di ./drizzle");

  await client`CREATE SCHEMA IF NOT EXISTS "drizzle"`;
  await client`
    CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint
    )`;

  for (const file of files) {
    const text = readFileSync(join(dir, file), "utf8");
    const hash = createHash("sha256").update(text).digest("hex");
    const done = await client`SELECT id FROM "drizzle"."__drizzle_migrations" WHERE hash = ${hash}`;
    if (done.length > 0) {
      console.log(`Migrasi ${file} sudah diterapkan sebelumnya. Dilewati.`);
      continue;
    }
    const statements = text
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    let applied = 0;
    for (const st of statements) {
      try {
        await client.query(st);
        applied++;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/already exists/i.test(msg)) continue; // idempotent
        throw new Error(`Migrasi ${file} gagal pada pernyataan:\n${st}\nAlasan: ${msg}`);
      }
    }
    await client`INSERT INTO "drizzle"."__drizzle_migrations" (hash, created_at) VALUES (${hash}, ${Date.now()})`;
    console.log(`Migrasi ${file}: ${applied} pernyataan dijalankan.`);
  }

  // VERIFIKASI: semua tabel harus benar-benar ada.
  const rows = await client`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = ANY(${EXPECTED_TABLES})`;
  const found = new Set((rows as Array<{ table_name: string }>).map((r) => r.table_name));
  const missing = EXPECTED_TABLES.filter((t) => !found.has(t));
  if (missing.length > 0) {
    throw new Error(
      `VERIFIKASI GAGAL — tabel berikut TIDAK ADA di database setelah migrasi: ${missing.join(", ")}. Jangan lanjut ke seed.`,
    );
  }
  console.log(`Verifikasi OK — semua ${EXPECTED_TABLES.length} tabel ada: ${EXPECTED_TABLES.join(", ")}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
