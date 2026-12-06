import type { ApplicantStatus } from "@/lib/data";
import { STATUS_LABEL } from "@/lib/data";

const STATUS_STYLE: Record<ApplicantStatus, string> = {
  baru: "bg-cream text-charcoal",
  layak: "bg-emerald-100 text-emerald-900",
  tes_wa: "bg-amber-100 text-amber-900",
  wawancara: "bg-sky-100 text-sky-900",
  percobaan: "bg-violet-100 text-violet-900",
  kontrak: "bg-emerald-700 text-white",
  dipilih: "bg-emerald-700 text-white",
  cadangan: "bg-amber-100 text-amber-900",
  gugur: "bg-red-100 text-red-900",
};

export function StatusBadge({ status }: { status: ApplicantStatus }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${STATUS_STYLE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function ScoreBadge({ score }: { score: number | null }) {
  if (score === null) return <span className="text-sm text-muted">—</span>;
  const color = score >= 80 ? "text-emerald-700" : score >= 60 ? "text-amber-700" : "text-red-700";
  return <span className={`text-lg font-bold ${color}`}>{score}</span>;
}

/** Gradien kartu statistik — sama dengan ERP 4 Pilar / OperationKu. */
export const STAT_GRADIENTS = {
  blue: "bg-gradient-to-br from-[#172554] to-[#1e3a8a]",
  green: "bg-gradient-to-br from-[#14532d] to-[#166534]",
  orange: "bg-gradient-to-br from-[#9a3412] to-[#c2410c]",
  red: "bg-gradient-to-br from-[#7f1d1d] to-[#991b1b]",
  cyan: "bg-gradient-to-br from-[#155e75] to-[#0e7490]",
  purple: "bg-gradient-to-br from-[#581c87] to-[#6b21a8]",
} as const;

export type StatTone = keyof typeof STAT_GRADIENTS;

export function StatCard({
  label,
  value,
  sub,
  tone = "blue",
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: StatTone;
}) {
  return (
    <div
      className={`rounded-2xl p-4 text-white shadow-[0_4px_14px_rgba(10,15,56,0.20)] sm:p-5 ${STAT_GRADIENTS[tone]}`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-white/85">{label}</p>
      {/* Angka mengecil otomatis di layar kecil (clamp mengikuti lebar layar),
          jadi nilai panjang tidak pernah keluar dari kartu di HP. */}
      <p className="mt-1 text-[clamp(1rem,5vw,1.875rem)] leading-tight font-bold break-words text-white">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-white/85">{sub}</p>}
    </div>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_10px_rgba(10,15,56,0.07)] ${className}`}
    >
      {children}
    </section>
  );
}

export function SectionTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-3">
      <h2 className="text-lg font-bold">{title}</h2>
      {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
    </div>
  );
}

/** Tombol utama — biru solid seperti ERP 4 Pilar / OperationKu. */
export const btnPrimary =
  "rounded-xl bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50";
export const btnGhost =
  "rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-blue-100 hover:text-blue-900";
export const linkCls = "font-bold text-blue-800 hover:underline";
export const inputCls =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-800 focus:ring-2 focus:ring-blue-800/20";
