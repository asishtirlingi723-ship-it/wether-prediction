import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Droplets, Wind } from 'lucide-react';
import { HourlyForecastPoint, TemperatureUnit } from '../types/weather';
import {
  describeWmoCode,
  formatTemp,
  formatVisibility,
  formatWindSpeed,
  getWindCompassDirection,
} from '../utils/weatherCodes';
import { WeatherConditionIcon } from './WeatherIllustration';

interface HourlyForecastProps {
  hourly: HourlyForecastPoint[];
  unit: TemperatureUnit;
}

export function HourlyForecast({ hourly, unit }: HourlyForecastProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const activeHour = hourly[selectedIndex] ?? hourly[0];

  function scrollByAmount(dir: 'left' | 'right') {
    if (!scrollRef.current) return;
    const offset = dir === 'left' ? -320 : 320;
    scrollRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  }

  return (
    <section
      aria-label="24-hour hourly forecast"
      className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 backdrop-blur-xl bg-white/80 dark:bg-slate-900/75 shadow-sm p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            24-Hour Hourly Forecast
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Select an hour to inspect detailed temperature, precipitation, wind, and UV data.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => scrollByAmount('left')}
            aria-label="Scroll hourly forecast left"
            className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount('right')}
            aria-label="Scroll hourly forecast right"
            className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Horizontal Hourly Cards */}
      <div
        ref={scrollRef}
        className="weather-scroll flex items-stretch gap-2.5 overflow-x-auto pb-2"
      >
        {hourly.map((hour, idx) => {
          const isSelected = idx === selectedIndex;
          return (
            <button
              key={hour.time}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className={`min-w-[84px] sm:min-w-[92px] py-3 px-2.5 rounded-xl border text-center flex flex-col items-center justify-between gap-2.5 transition-all cursor-pointer shrink-0 ${
                isSelected
                  ? 'border-sky-500 bg-sky-50/90 dark:bg-sky-950/60 dark:border-sky-500/80 shadow-xs'
                  : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800/80'
              }`}
            >
              <span
                className={`text-xs font-medium tabular-nums ${
                  idx === 0
                    ? 'text-sky-700 dark:text-sky-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {hour.hourLabel}
              </span>

              <WeatherConditionIcon code={hour.weatherCode} isDay={hour.isDay} className="w-6 h-6" />

              <span className="text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                {formatTemp(hour.temperature, unit)}
              </span>

              <span className="inline-flex items-center gap-1 text-[11px] font-medium tabular-nums text-sky-700 dark:text-sky-300">
                <Droplets className="w-3 h-3" aria-hidden="true" />
                {hour.precipitationProbability}%
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Hour Detail Bar */}
      {activeHour && (
        <div className="mt-4 pt-3.5 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {activeHour.hourLabel === 'Now' ? 'Current Hour' : activeHour.hourLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span>{describeWmoCode(activeHour.weatherCode).label}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span>Feels {formatTemp(activeHour.apparentTemperature, unit)}</span>
            <span className="inline-flex items-center gap-1">
              <Wind className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
              {formatWindSpeed(activeHour.windSpeed, unit)} {getWindCompassDirection(activeHour.windDirection)}
            </span>
            <span>Humidity {activeHour.humidity}%</span>
            <span>Rain {activeHour.precipitation.toFixed(1)} mm</span>
            <span>UV {activeHour.uvIndex.toFixed(1)}</span>
            <span>Visibility {formatVisibility(activeHour.visibilityKm, unit)}</span>
          </div>
        </div>
      )}
    </section>
  );
}
