import { useEffect, useState } from 'react';
import {
  Compass,
  Droplets,
  Eye,
  Gauge,
  GitCompareArrows,
  Heart,
  MapPin,
  Sun,
  Sunrise,
  Sunset,
  Wind,
} from 'lucide-react';
import { TemperatureUnit, WeatherData } from '../types/weather';
import {
  describeWmoCode,
  formatLocationLocalClock,
  formatSunTime,
  formatTemp,
  formatVisibility,
  formatWindSpeed,
  getUvCategory,
  getWindCompassDirection,
} from '../utils/weatherCodes';
import { WeatherIllustration } from './WeatherIllustration';

interface CurrentWeatherCardProps {
  data: WeatherData;
  unit: TemperatureUnit;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  isInCompare: boolean;
  onToggleCompare: () => void;
}

export function CurrentWeatherCard({
  data,
  unit,
  isFavorite,
  onToggleFavorite,
  isInCompare,
  onToggleCompare,
}: CurrentWeatherCardProps) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const { current, location, daily14, timezone, timezoneAbbreviation, lastUpdatedIso } = data;
  const condition = describeWmoCode(current.weatherCode);
  const today = daily14[0];
  const uvMeta = getUvCategory(current.uvIndex);
  const windCompass = getWindCompassDirection(current.windDirection);
  const { dateStr, timeStr } = formatLocationLocalClock(timezone, now);

  const lastUpdatedFormatted = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(lastUpdatedIso));

  const subtitleLocation = [location.admin1, location.country].filter(Boolean).join(', ');

  return (
    <section
      aria-label="Current weather conditions"
      className="relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800/80 backdrop-blur-xl bg-white/80 dark:bg-slate-900/75 shadow-sm p-6 sm:p-8"
    >
      {/* Subtle atmospheric glow gradient */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full blur-3xl opacity-25 dark:opacity-20 ${
          current.isDay ? 'bg-sky-400' : 'bg-indigo-500'
        }`}
      />

      <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
        {/* Left: Location, Clock, Primary Temp & Condition */}
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                <MapPin className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                  {location.name}
                </h1>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                {subtitleLocation && <span>{subtitleLocation}</span>}
                {subtitleLocation && <span aria-hidden="true">·</span>}
                <span>{dateStr}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                  {timeStr} {timezoneAbbreviation}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleFavorite}
                aria-pressed={isFavorite}
                className={`h-9 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  isFavorite
                    ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`}
                  aria-hidden="true"
                />
                <span>{isFavorite ? 'Saved' : 'Save City'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleCompare}
                aria-pressed={isInCompare}
                className={`h-9 px-3.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  isInCompare
                    ? 'border-sky-400 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <GitCompareArrows className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isInCompare ? 'In Compare' : 'Compare'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <div className="font-display text-6xl sm:text-7xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white leading-none">
              {formatTemp(current.temperature, unit)}
            </div>

            <div className="space-y-1.5">
              <div className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100">
                {condition.label}
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 tabular-nums flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span>Feels like {formatTemp(current.apparentTemperature, unit)}</span>
                {today && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      H {formatTemp(today.temperatureMax, unit)} / L {formatTemp(today.temperatureMin, unit)}
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Last updated {lastUpdatedFormatted} · Elevation {Math.round(data.elevation)} m
              </p>
            </div>
          </div>
        </div>

        {/* Right: Custom Weather Illustration + Sunrise/Sunset */}
        <div className="flex sm:flex-row lg:flex-col items-center justify-between lg:items-end gap-4 shrink-0">
          <WeatherIllustration code={current.weatherCode} isDay={current.isDay} size={136} />
          {today && (
            <div className="flex items-center gap-5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Sunrise className="w-4 h-4 text-amber-500" aria-hidden="true" />
                <span>Sunrise {formatSunTime(today.sunrise)}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sunset className="w-4 h-4 text-orange-500" aria-hidden="true" />
                <span>Sunset {formatSunTime(today.sunset)}</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Atmospheric Telemetry Strip (Hairline Dividers, No Nested Cards) */}
      <div className="mt-8 pt-6 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-y-5 gap-x-6">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Droplets className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
            <span>Humidity</span>
          </div>
          <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {current.humidity}%
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Cloud cover {current.cloudCover}%
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Wind className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
            <span>Wind</span>
          </div>
          <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <span>{formatWindSpeed(current.windSpeed, unit)}</span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 inline-flex items-center gap-0.5">
              <Compass
                className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400"
                style={{ transform: `rotate(${current.windDirection}deg)` }}
                aria-hidden="true"
              />
              {windCompass}
            </span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Gusts {formatWindSpeed(current.windGusts, unit)}
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Gauge className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
            <span>Pressure</span>
          </div>
          <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {Math.round(current.pressureMsl)} hPa
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {current.pressureMsl >= 1020
              ? 'High pressure'
              : current.pressureMsl <= 1005
                ? 'Low pressure'
                : 'Normal sea-level'}
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Eye className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
            <span>Visibility</span>
          </div>
          <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatVisibility(current.visibilityKm, unit)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {current.visibilityKm >= 10 ? 'Clear horizon' : current.visibilityKm >= 4 ? 'Moderate haze' : 'Reduced range'}
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Sun className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
            <span>UV Index</span>
          </div>
          <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100 flex items-baseline gap-2">
            <span>{current.uvIndex.toFixed(1)}</span>
            <span className={`text-xs font-semibold ${uvMeta.colorClass}`}>{uvMeta.label}</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Daily max {today ? today.uvIndexMax.toFixed(1) : '—'}
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Droplets className="w-3.5 h-3.5 text-blue-500" aria-hidden="true" />
            <span>Precipitation</span>
          </div>
          <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {current.precipitation.toFixed(1)} mm
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {today ? `Max chance ${today.precipitationProbabilityMax}%` : 'Live rate'}
          </div>
        </div>
      </div>
    </section>
  );
}
