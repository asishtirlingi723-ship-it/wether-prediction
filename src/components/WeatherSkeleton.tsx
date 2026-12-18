import { AlertTriangle, RefreshCw } from 'lucide-react';

export function WeatherSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading live weather forecast">
      {/* Main Hero Skeleton */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/75 dark:bg-slate-900/70 p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3">
            <div className="h-7 w-56 rounded-lg bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-72 rounded bg-slate-200/80 dark:bg-slate-800/80" />
            <div className="pt-4 flex items-center gap-6">
              <div className="h-20 w-36 rounded-xl bg-slate-200 dark:bg-slate-800" />
              <div className="space-y-2">
                <div className="h-5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-40 rounded bg-slate-200/80 dark:bg-slate-800/80" />
              </div>
            </div>
          </div>
          <div className="h-32 w-32 rounded-full bg-slate-200 dark:bg-slate-800 self-start lg:self-center" />
        </div>

        <div className="mt-8 pt-6 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="h-3.5 w-16 rounded bg-slate-200/80 dark:bg-slate-800/80" />
              <div className="h-5 w-20 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      </div>

      {/* Hourly Strip Skeleton */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/75 dark:bg-slate-900/70 p-6">
        <div className="h-5 w-44 rounded bg-slate-200 dark:bg-slate-800 mb-5" />
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
          ))}
        </div>
      </div>

      {/* Two-Column Forecast & Analytics Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 h-96 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/75 dark:bg-slate-900/70 p-6" />
        <div className="lg:col-span-7 h-96 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/75 dark:bg-slate-900/70 p-6" />
      </div>
    </div>
  );
}

interface WeatherErrorProps {
  message: string;
  onRetry: () => void;
}

export function WeatherErrorBanner({ message, onRetry }: WeatherErrorProps) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-rose-300 dark:border-rose-800/70 bg-rose-50/90 dark:bg-rose-950/50 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-semibold text-rose-900 dark:text-rose-100">Unable to load live weather data</h3>
          <p className="text-sm text-rose-700 dark:text-rose-300 mt-1">{message}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-rose-600 text-white hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <RefreshCw className="w-4 h-4" aria-hidden="true" />
        Retry
      </button>
    </div>
  );
}
