"use client";

import { useState } from "react";
import { undoDecision } from "@/app/actions";

export default function UndoButton({ logId, label }: { logId: number; label: string }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function undo() {
    if (!window.confirm("Batalkan keputusan ini dan kembalikan status pelamar ke sebelumnya?")) return;
    setBusy(true);
    const res = await undoDecision(logId);
    setBusy(false);
    if (res.ok) {
      setMsg("Keputusan dibatalkan — status dikembalikan.");
      window.location.reload();
    } else {
      setMsg(res.error ?? "Gagal membatalkan.");
    }
  }
  return (
    <span className="shrink-0 text-right">
      <button
        type="button"
        disabled={busy}
        onClick={undo}
        className="rounded-full border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
      >
        {busy ? "Membatalkan…" : label}
      </button>
      {msg && <span className="mt-1 block text-xs font-semibold text-red-700">{msg}</span>}
    </span>
  );
}
