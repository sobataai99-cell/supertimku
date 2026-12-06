export default function Loading() {
  return (
    <div className="space-y-4">
      <div className="h-8 w-64 animate-pulse rounded-lg bg-cream" />
      <div className="h-40 animate-pulse rounded-2xl bg-cream" />
      <p className="text-sm text-muted">Memuat data pelamar…</p>
    </div>
  );
}
