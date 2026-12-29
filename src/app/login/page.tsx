"use client";

import { useActionState } from "react";
import { loginAction } from "@/app/actions";
import { inputCls, btnPrimary } from "@/components/ui";
import { PasswordInput } from "@/components/PasswordInput";

/**
 * Halaman masuk SuperTimKu. Satu akun per orang (Owner / HRD / Karyawan),
 * PIN di-hash di server — tidak ada PIN default di kode.
 * Bila database belum terhubung, loginAction mengembalikan pesan jujur.
 */
export default function LoginPage() {
  const [state, formAction, pending] = useActionState(loginAction, { ok: false });
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-[0_2px_10px_rgba(10,15,56,0.07)]">
        <img src="/logo-supertimku.png" alt="Logo SuperTimKu" className="mx-auto h-auto w-56" />
        <p className="mt-3 text-sm text-muted">Rekrutmen &amp; HRD — Inpack Solution</p>
      </div>
      <form action={formAction} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_2px_10px_rgba(10,15,56,0.07)]">
        <h1 className="text-xl font-bold">Masuk SuperTimKu</h1>
        <p className="text-sm text-muted">
          Masuk dengan username dan PIN Anda. Owner: Amir. HRD / Admin: Ifa.
          Karyawan memakai AbsensiKu, bukan aplikasi ini.
        </p>
        <label className="block text-sm font-semibold">
          Username
          <input name="username" autoComplete="username" placeholder="mis. ifa" className={`${inputCls} mt-1`} />
        </label>
        <label className="block text-sm font-semibold">
          PIN
          <PasswordInput name="pin" inputMode="numeric" autoComplete="current-password" placeholder="••••••" className="mt-1" />
        </label>
        {state.error && (
          <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{state.error}</p>
        )}
        <button type="submit" disabled={pending} className={`${btnPrimary} w-full py-2.5`}>
          {pending ? "Memeriksa…" : "Masuk"}
        </button>
      </form>
      <p className="text-center text-xs text-muted">
        Lupa PIN? Minta HRD / Owner mengatur ulang — PIN tidak bisa dilihat
        siapa pun, hanya bisa diganti lewat seed ulang akun (lihat DEPLOY_NOTES.md).
      </p>
    </div>
  );
}
