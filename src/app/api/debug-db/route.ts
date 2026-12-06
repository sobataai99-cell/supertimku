import { db } from "@/db";
import * as schema from "@/db/schema";
import { verifyPin } from "@/lib/pin";
import { eq } from "drizzle-orm";

/**
 * RUTE DIAGNOSTIK SEMENTARA — meniru langkah login satu per satu
 * (pilih user → verifikasi PIN salah → buat+hapus sesi) untuk mencari
 * langkah mana yang melempar "Connection closed". HAPUS setelah ketemu.
 */
export async function GET() {
  const out: Record<string, unknown> = {};
  try {
    if (!db) return Response.json({ ok: false, error: "no db" });
    // Langkah 1: pilih user seperti loginAction
    try {
      const rows = await db.select().from(schema.users).where(eq(schema.users.username, "amir")).limit(1);
      out.step1_select_user = { ok: true, found: rows.length, username: rows[0]?.username ?? null };
      // Langkah 2: verifyPin dengan PIN salah (harus false, bukan throw)
      try {
        const good = await verifyPin("000000", rows[0].pinHash);
        out.step2_verify_wrong_pin = { ok: true, result: good };
      } catch (e: any) {
        out.step2_verify_wrong_pin = { ok: false, error: String(e?.message ?? e), name: e?.name };
      }
      // Langkah 3: buat sesi lalu hapus (seperti createSession)
      try {
        const token = "debug-" + Math.random().toString(36).slice(2);
        const expiresAt = new Date(Date.now() + 60000);
        await db.insert(schema.userSessions).values({ token, userId: rows[0].id, expiresAt });
        await db.delete(schema.userSessions).where(eq(schema.userSessions.token, token));
        out.step3_insert_delete_session = { ok: true };
      } catch (e: any) {
        out.step3_insert_delete_session = { ok: false, error: String(e?.message ?? e), name: e?.name, cause: String(e?.cause?.message ?? "") };
      }
    } catch (e: any) {
      out.step1_select_user = { ok: false, error: String(e?.message ?? e), name: e?.name, cause: String(e?.cause?.message ?? ""), sourceError: String(e?.sourceError?.message ?? "") };
    }
    return Response.json({ ok: true, ...out });
  } catch (e: any) {
    return Response.json({ ok: false, fatal: String(e?.message ?? e), stack: String(e?.stack ?? "").slice(0, 800) });
  }
}
