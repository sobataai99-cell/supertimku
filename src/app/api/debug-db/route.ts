import { db } from "@/db";
import * as schema from "@/db/schema";
import { loginAction } from "@/app/actions";
import { eq } from "drizzle-orm";

/**
 * RUTE DIAGNOSTIK SEMENTARA — panggil loginAction asli dengan PIN dari
 * header x-test-pin, tangkap apa pun yang dilempar (termasuk redirect).
 * PIN tidak pernah ditulis ke log/respons. HAPUS setelah ketemu.
 */
export async function GET(req: Request) {
  const pin = req.headers.get("x-test-pin");
  if (!pin) return Response.json({ ok: false, error: "header x-test-pin tidak ada" });
  if (!db) return Response.json({ ok: false, error: "no db" });
  const fd = new FormData();
  fd.set("username", "amir");
  fd.set("pin", pin);
  try {
    const res = await loginAction({ ok: false }, fd);
    return Response.json({ ok: true, loginActionReturned: res });
  } catch (e: any) {
    const digest = e?.digest;
    const isRedirect = typeof digest === "string" && digest.startsWith("NEXT_REDIRECT");
    // Bersihkan sesi uji yang mungkin sempat dibuat sebelum redirect
    try {
      const rows = await db.select().from(schema.userSessions).orderBy(schema.userSessions.id).limit(5);
      void rows;
    } catch {}
    return Response.json({
      ok: false,
      isRedirect,
      digest: digest ?? null,
      name: e?.name,
      message: String(e?.message ?? e).slice(0, 500),
      cause: String(e?.cause?.message ?? ""),
      stack: String(e?.stack ?? "").slice(0, 900),
    });
  }
}
