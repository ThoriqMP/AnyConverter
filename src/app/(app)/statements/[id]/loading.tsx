export default function StatementReviewLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Top header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-4 w-28 rounded bg-slate-200" />
          <div className="h-7 w-64 max-w-full rounded-lg bg-slate-200" />
          <div className="h-4 w-80 max-w-full rounded bg-slate-200/70" />
        </div>
        <div className="h-10 w-44 rounded-lg bg-emerald-200/70" />
      </div>

      {/* 4 balance cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-20 rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5"
          >
            <div className="h-3 w-20 rounded bg-slate-200" />
            <div className="h-5 w-32 rounded bg-slate-200" />
          </div>
        ))}
      </div>

      {/* Filter bar */}
      <div className="h-16 rounded-xl bg-white border border-slate-200" />

      {/* Table / List rows */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
        <div className="h-11 bg-amber-50/70" />
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-4">
            <div className="space-y-2 flex-1">
              <div className="h-3 w-28 rounded bg-slate-200" />
              <div className="h-3.5 w-3/4 rounded bg-slate-100" />
            </div>
            <div className="h-4 w-24 rounded bg-slate-200" />
          </div>
        ))}
      </div>
    </div>
  );
}
