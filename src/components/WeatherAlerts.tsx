import {
  AlertTriangle,
  CloudLightning,
  CloudRain,
  Flame,
  ShieldCheck,
  Snowflake,
  Wind,
} from 'lucide-react';
import { WeatherAlert } from '../types/weather';

interface WeatherAlertsProps {
  alerts: WeatherAlert[];
  cityName: string;
}

function getAlertIcon(type: WeatherAlert['type']) {
  switch (type) {
    case 'thunderstorm':
      return CloudLightning;
    case 'heavy_rain':
      return CloudRain;
    case 'heatwave':
      return Flame;
    case 'strong_wind':
      return Wind;
    case 'extreme_cold':
      return Snowflake;
    default:
      return AlertTriangle;
  }
}

export function WeatherAlerts({ alerts, cityName }: WeatherAlertsProps) {
  if (alerts.length === 0) {
    return (
      <section
        aria-label="Weather alerts"
        className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 backdrop-blur-md bg-white/75 dark:bg-slate-900/65 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="font-medium text-slate-900 dark:text-slate-100">Weather Advisories</span>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span>No active storm, heatwave, flood, or high-wind warnings detected for {cityName}.</span>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Active weather alerts" className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Active Weather Advisories & Warnings ({alerts.length})
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {alerts.map((alert) => {
          const Icon = getAlertIcon(alert.type);
          const isWarning = alert.severity === 'warning';
          const containerClasses = isWarning
            ? 'border-rose-300 dark:border-rose-800/70 bg-rose-50/90 dark:bg-rose-950/45'
            : 'border-amber-300 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/40';
          const iconColor = isWarning
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-amber-600 dark:text-amber-400';
          const labelColor = isWarning
            ? 'text-rose-800 dark:text-rose-200'
            : 'text-amber-800 dark:text-amber-200';

          return (
            <div
              key={alert.id}
              role="alert"
              className={`rounded-2xl border backdrop-blur-md p-4 sm:p-5 ${containerClasses}`}
            >
              <div className="flex items-start gap-3">
                <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className={`text-sm font-semibold ${labelColor}`}>{alert.title}</h3>
                    <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {[alert.severity.toUpperCase(), alert.timeframe, alert.metricValue]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200 mt-1.5 leading-relaxed">
                    {alert.description}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                    Source: {alert.source}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
