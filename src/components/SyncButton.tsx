"use client";

import { useState } from "react";
import { btnPrimary } from "@/components/ui";

/**
 * Tombol "Tarik data terbaru dari Sheet". Memanggil POST /api/sync-sheet.
 * Bila GOOGLE_API_KEY / DATABASE_URL belum ada, API mengembalikan pesan
 * jujur apa yang kurang — tombol menampilkannya, bukan mengarang sukses.
 */
export default function SyncButton() {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function sync() {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/sync-sheet", { method: "POST" });
      const json = (await res.json()) as {
        ok: boolean;
        inserted?: number;
        updated?: number;
        skipped?: number;
        totalRows?: number;
        error?: string;
      };
      if (json.ok) {
        setMsg(
          `Sinkronisasi selesai: ${json.totalRows ?? 0} baris di Sheet — ${json.inserted ?? 0} pelamar baru masuk, ${json.updated ?? 0} diperbarui, ${json.skipped ?? 0} dilewati. Halaman dimuat ulang.`,
        );
        setTimeout(() => window.location.reload(), 1200);
      } else {
        setMsg(json.error ?? "Sinkronisasi gagal.");
      }
    } catch {
      setMsg("Tidak bisa menghubungi server sinkronisasi. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shrink-0 text-right">
      <button type="button" disabled={busy} onClick={sync} className={btnPrimary}>
        {busy ? "Menarik data…" : "Tarik data terbaru dari Sheet"}
      </button>
      {msg && <p className="mt-2 max-w-xs text-xs leading-relaxed text-muted">{msg}</p>}
    </div>
  );
}
