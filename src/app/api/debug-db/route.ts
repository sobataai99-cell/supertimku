import { db } from "@/db";
import * as schema from "@/db/schema";
import { verifyPin, createSession } from "@/lib/auth";
import { eq } from "drizzle-orm";

/**
 * RUTE DIAGNOSTIK SEMENTARA — uji createSession persis seperti loginAction,
 * dan uji verifyPin dengan PIN yang dikirim lewat header x-test-pin
 * (PIN tidak pernah ditulis ke log/respons). HAPUS setelah ketemu.
 */
export async function GET(req: Request) {
  const out: Record<string, unknown> = {};
  try {
    if (!db) return Response.json({ ok: false, error: "no db" });
    const rows = await db.select().from(schema.users).where(eq(schema.users.username, "amir")).limit(1);
    if (rows.length === 0) return Response.json({ ok: false, error: "user amir tidak ada" });
    // Langkah A: createSession persis seperti loginAction
    try {
      const token = await createSession(rows[0].id);
      const found = await db.select().from(schema.userSessions).where(eq(schema.userSessions.token, token)).limit(1);
      await db.delete(schema.userSessions).where(eq(schema.userSessions.token, token));
      out.stepA_createSession = { ok: true, sessionRowCreated: found.length === 1 };
    } catch (e: any) {
      out.stepA_createSession = { ok: false, error: String(e?.message ?? e), name: e?.name, cause: String(e?.cause?.message ?? "") };
    }
    // Langkah B: verifyPin dengan PIN dari header (tidak pernah di-echo)
    const pin = req.headers.get("x-test-pin");
    if (pin) {
      try {
        const good = await verifyPin(pin, rows[0].pinHash);
        out.stepB_verifyPin = { ok: true, result: good };
      } catch (e: any) {
        out.stepB_verifyPin = { ok: false, error: String(e?.message ?? e), name: e?.name };
      }
    } else {
      out.stepB_verifyPin = { ok: false, error: "header x-test-pin tidak ada" };
    }
    return Response.json({ ok: true, ...out });
  } catch (e: any) {
    return Response.json({ ok: false, fatal: String(e?.message ?? e), stack: String(e?.stack ?? "").slice(0, 800) });
  }
}
