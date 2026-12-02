export default function WorkspaceLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Header skeleton */}
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-lg bg-slate-200" />
        <div className="h-4 w-72 max-w-full rounded-md bg-slate-200/70" />
      </div>

      {/* Stat cards skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="h-24 rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
          <div className="h-3 w-24 rounded bg-slate-200" />
          <div className="h-6 w-12 rounded bg-slate-200" />
        </div>
        <div className="h-24 rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
          <div className="h-3 w-24 rounded bg-slate-200" />
          <div className="h-6 w-12 rounded bg-slate-200" />
        </div>
        <div className="hidden lg:block h-24 rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
          <div className="h-3 w-32 rounded bg-slate-200" />
          <div className="h-5 w-44 rounded bg-slate-200" />
        </div>
      </div>

      {/* Main content card skeleton */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="h-4 w-40 rounded bg-slate-200" />
        <div className="space-y-3">
          <div className="h-12 w-full rounded-xl bg-slate-100" />
          <div className="h-12 w-full rounded-xl bg-slate-100" />
          <div className="h-12 w-full rounded-xl bg-slate-100" />
          <div className="h-12 w-full rounded-xl bg-slate-100" />
        </div>
      </div>
    </div>
  );
}
