import { useState } from 'react';
import { ChevronDown, ChevronUp, Droplets, Sun, Sunrise, Sunset, Wind } from 'lucide-react';
import { DailyForecastPoint, TemperatureUnit } from '../types/weather';
import {
  describeWmoCode,
  formatSunTime,
  formatTemp,
  formatTempNumber,
  formatWindSpeed,
} from '../utils/weatherCodes';
import { WeatherConditionIcon } from './WeatherIllustration';

interface DailyForecastProps {
  daily14: DailyForecastPoint[];
  unit: TemperatureUnit;
}

export function DailyForecast({ daily14, unit }: DailyForecastProps) {
  const [range, setRange] = useState<'7d' | '14d'>('7d');
  const [expandedDate, setExpandedDate] = useState<string | null>(null);

  const visibleDays = range === '7d' ? daily14.slice(0, 7) : daily14;

  // Global min/max for proportional temperature range bars
  const globalMin = Math.min(...visibleDays.map((d) => d.temperatureMin));
  const globalMax = Math.max(...visibleDays.map((d) => d.temperatureMax));
  const span = Math.max(globalMax - globalMin, 1);

  return (
    <section
      aria-label="Multi-day weather forecast"
      className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 backdrop-blur-xl bg-white/80 dark:bg-slate-900/75 shadow-sm p-5 sm:p-6 flex flex-col"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {range === '7d' ? '7-Day Forecast' : '14-Day Extended Forecast'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {range === '14d'
              ? `Showing ${visibleDays.length}-day Open-Meteo extended outlook. Medium-range accuracy decreases beyond day 7.`
              : 'Click any day for sunrise, UV peak, and wind gusts.'}
          </p>
        </div>

        <div
          role="group"
          aria-label="Forecast duration"
          className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80"
        >
          <button
            type="button"
            onClick={() => setRange('7d')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              range === '7d'
                ? 'bg-white dark:bg-slate-700 text-sky-700 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            7 Days
          </button>
          <button
            type="button"
            onClick={() => setRange('14d')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              range === '14d'
                ? 'bg-white dark:bg-slate-700 text-sky-700 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            14-Day Extended
          </button>
        </div>
      </div>

      <div className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
        {visibleDays.map((day) => {
          const isExpanded = expandedDate === day.date;
          const condition = describeWmoCode(day.weatherCode);
          const leftPct = ((day.temperatureMin - globalMin) / span) * 100;
          const widthPct = Math.max(((day.temperatureMax - day.temperatureMin) / span) * 100, 6);

          return (
            <div key={day.date} className="py-2.5 first:pt-1 last:pb-1">
              <button
                type="button"
                onClick={() => setExpandedDate(isExpanded ? null : day.date)}
                aria-expanded={isExpanded}
                className="w-full py-1.5 px-2 -mx-2 rounded-xl hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors grid grid-cols-12 items-center gap-2 text-left cursor-pointer"
              >
                {/* Day & Date */}
                <div className="col-span-4 sm:col-span-3 min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {day.dayName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {day.shortDate}
                  </div>
                </div>

                {/* Condition + Rain Prob */}
                <div className="col-span-3 sm:col-span-3 flex items-center gap-2 min-w-0">
                  <WeatherConditionIcon code={day.weatherCode} isDay={true} className="w-5 h-5 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate hidden sm:block">
                      {condition.shortLabel}
                    </div>
                    <div className="inline-flex items-center gap-0.5 text-[11px] font-medium text-sky-600 dark:text-sky-400 tabular-nums">
                      <Droplets className="w-3 h-3" aria-hidden="true" />
                      {day.precipitationProbabilityMax}%
                    </div>
                  </div>
                </div>

                {/* Min - Range Bar - Max */}
                <div className="col-span-4 sm:col-span-5 flex items-center gap-2 tabular-nums">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 w-9 text-right shrink-0">
                    {formatTempNumber(day.temperatureMin, unit)}°
                  </span>

                  <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 relative overflow-hidden">
                    <div
                      className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-orange-500"
                      style={{
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                      }}
                    />
                  </div>

                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 w-9 text-left shrink-0">
                    {formatTempNumber(day.temperatureMax, unit)}°
                  </span>
                </div>

                {/* Expand Chevron */}
                <div className="col-span-1 flex justify-end text-slate-400">
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  )}
                </div>
              </button>

              {isExpanded && (
                <div className="mt-2 pt-2.5 pb-1 px-2 border-t border-slate-100 dark:border-slate-800/70 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <div>
                    <div className="text-slate-400 dark:text-slate-500">Feels Like Range</div>
                    <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                      {formatTemp(day.apparentTemperatureMin, unit)} – {formatTemp(day.apparentTemperatureMax, unit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 dark:text-slate-500">Rainfall Volume</div>
                    <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                      {day.precipitationSum.toFixed(1)} mm total
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 dark:text-slate-500 inline-flex items-center gap-1">
                      <Wind className="w-3 h-3" aria-hidden="true" /> Wind / Gusts
                    </div>
                    <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                      {formatWindSpeed(day.windSpeedMax, unit)} / {formatWindSpeed(day.windGustsMax, unit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 dark:text-slate-500 inline-flex items-center gap-1">
                      <Sun className="w-3 h-3" aria-hidden="true" /> UV Peak & Sun
                    </div>
                    <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 flex items-center gap-2">
                      <span>UV {day.uvIndexMax.toFixed(1)}</span>
                      <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-500">
                        <Sunrise className="w-3 h-3 text-amber-500" aria-hidden="true" />
                        {formatSunTime(day.sunrise)}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-500">
                        <Sunset className="w-3 h-3 text-orange-500" aria-hidden="true" />
                        {formatSunTime(day.sunset)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
