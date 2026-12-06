import { db } from "@/db";
import { sql } from "drizzle-orm";

/**
 * RUTE DIAGNOSTIK SEMENTARA — untuk mencari tahu kenapa login gagal
 * dengan "Connection closed" di Vercel. HAPUS setelah masalah ketemu.
 */
export async function GET() {
  try {
    if (!db) return Response.json({ ok: false, error: "no db (DATABASE_URL kosong)" });
    const r: any = await db.execute(sql`SELECT 1 AS one`);
    return Response.json({ ok: true, rows: r?.rows ?? r });
  } catch (e: any) {
    return Response.json({
      ok: false,
      name: e?.name,
      message: String(e?.message ?? e),
      code: e?.code,
      causeName: e?.cause?.name,
      causeMessage: String(e?.cause?.message ?? e?.cause ?? ""),
      causeCode: (e?.cause as any)?.code,
      sourceError: String(e?.sourceError?.message ?? ""),
      stack: String(e?.stack ?? "").slice(0, 1500),
    });
  }
}
