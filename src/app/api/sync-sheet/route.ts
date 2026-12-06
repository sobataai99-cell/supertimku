import { NextResponse } from "next/server";
import { syncFromSheet } from "@/lib/sheet-sync";
import { getSessionUser } from "@/lib/auth";
import { hasDb } from "@/db";

/** GET: status kesiapan sinkronisasi (tanpa menjalankan sync). */
export async function GET() {
  return NextResponse.json({
    sheetId: "1hVlzQHxv76k6yPF1tvnn3uC7RvqXy-Eit9ezVoAeQw0",
    formId: "1tNYhdPKBWyThXnmhrQ9wT0D3r00EUE6O5pRQahmKHls",
    databaseConnected: hasDb,
    googleApiKeyConfigured: Boolean(process.env.GOOGLE_API_KEY),
    ready: hasDb && Boolean(process.env.GOOGLE_API_KEY),
    hint: !hasDb
      ? "DATABASE_URL belum diisi."
      : !process.env.GOOGLE_API_KEY
        ? "GOOGLE_API_KEY belum diisi — lihat DEPLOY_NOTES.md."
        : "Siap. Tekan tombol sync untuk menarik data terbaru.",
  });
}

/** POST: tarik data terbaru dari Sheet ke Neon (hanya Owner/HRD yang login). */
export async function POST() {
  if (hasDb) {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ ok: false, error: "Belum login — masuk dulu lewat /login." }, { status: 401 });
    if (user.role !== "owner" && user.role !== "hrd") {
      return NextResponse.json({ ok: false, error: "Peran Anda tidak boleh menjalankan sinkronisasi." }, { status: 403 });
    }
  }
  const result = await syncFromSheet();
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
