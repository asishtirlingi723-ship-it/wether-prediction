import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DailyForecastPoint, HourlyForecastPoint, TemperatureUnit, ThemeMode } from '../types/weather';
import { convertTemp, convertWindSpeed } from '../utils/weatherCodes';

interface WeatherAnalyticsProps {
  hourlyNext24: HourlyForecastPoint[];
  hourlyAll: HourlyForecastPoint[];
  daily14: DailyForecastPoint[];
  unit: TemperatureUnit;
  theme: ThemeMode;
}

type HorizonMode = '24h' | '7d' | '14d';

export function WeatherAnalytics({
  hourlyNext24,
  hourlyAll,
  daily14,
  unit,
  theme,
}: WeatherAnalyticsProps) {
  const [horizon, setHorizon] = useState<HorizonMode>('24h');
  const [dateWindow, setDateWindow] = useState<'all' | 'week1' | 'week2'>('all');

  const isDark = theme === 'dark';
  const gridStroke = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)';
  const axisTickColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255, 255, 255, 0.96)',
    borderColor: isDark ? 'rgba(51, 65, 85, 0.9)' : 'rgba(203, 213, 225, 0.9)',
    borderRadius: '12px',
    fontSize: '12px',
    color: isDark ? '#F1F5F9' : '#0F172A',
    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.15)',
  };

  const windUnit = unit === 'F' ? 'mph' : 'km/h';

  // Compute daily average humidity from hourlyAll for 7d/14d views
  const dailyHumidityByDate = useMemo(() => {
    const map = new Map<string, { sum: number; count: number }>();
    for (const h of hourlyAll) {
      const date = h.time.slice(0, 10);
      const prev = map.get(date) ?? { sum: 0, count: 0 };
      map.set(date, { sum: prev.sum + h.humidity, count: prev.count + 1 });
    }
    const avgMap = new Map<string, number>();
    map.forEach((val, key) => {
      avgMap.set(key, Math.round(val.sum / val.count));
    });
    return avgMap;
  }, [hourlyAll]);

  const hourlyChartData = useMemo(
    () =>
      hourlyNext24.map((h) => ({
        label: h.hourLabel,
        temp: Number(convertTemp(h.temperature, unit).toFixed(1)),
        feelsLike: Number(convertTemp(h.apparentTemperature, unit).toFixed(1)),
        precipProb: h.precipitationProbability,
        rainMm: Number(h.precipitation.toFixed(2)),
        humidity: h.humidity,
        wind: convertWindSpeed(h.windSpeed, unit),
      })),
    [hourlyNext24, unit]
  );

  const filteredDailySlice = useMemo(() => {
    if (horizon === '7d') return daily14.slice(0, 7);
    if (dateWindow === 'week1') return daily14.slice(0, 7);
    if (dateWindow === 'week2') return daily14.slice(7, 14);
    return daily14;
  }, [daily14, horizon, dateWindow]);

  const dailyChartData = useMemo(() => {
    return filteredDailySlice.map((d) => ({
      label: horizon === '14d' || dateWindow === 'week2' ? d.shortDate : d.dayName,
      high: Number(convertTemp(d.temperatureMax, unit).toFixed(1)),
      low: Number(convertTemp(d.temperatureMin, unit).toFixed(1)),
      precipProb: d.precipitationProbabilityMax,
      rainMm: Number(d.precipitationSum.toFixed(1)),
      humidity: dailyHumidityByDate.get(d.date) ?? 0,
      wind: convertWindSpeed(d.windSpeedMax, unit),
      gusts: convertWindSpeed(d.windGustsMax, unit),
    }));
  }, [filteredDailySlice, dailyHumidityByDate, horizon, dateWindow, unit]);

  const comparisonDays = useMemo(
    () =>
      filteredDailySlice.map((d) => ({
        label: horizon === '14d' || dateWindow === 'week2' ? d.shortDate : d.dayName,
        high: Number(convertTemp(d.temperatureMax, unit).toFixed(1)),
        low: Number(convertTemp(d.temperatureMin, unit).toFixed(1)),
        precipProb: d.precipitationProbabilityMax,
      })),
    [filteredDailySlice, horizon, dateWindow, unit]
  );

  const sharedTelemetrySeries = useMemo(() => {
    const source = horizon === '24h' ? hourlyChartData : dailyChartData;
    return source.map((item) => ({
      label: item.label,
      precipProb: item.precipProb,
      rainMm: item.rainMm,
      humidity: item.humidity,
      wind: item.wind,
    }));
  }, [horizon, hourlyChartData, dailyChartData]);

  return (
    <section aria-label="Weather prediction and analytics" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Weather Analytics Dashboard
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Interactive telemetry trends for temperature, rainfall probability, humidity, wind, and daily comparison.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {horizon === '14d' && (
            <select
              value={dateWindow}
              onChange={(e) => setDateWindow(e.target.value as 'all' | 'week1' | 'week2')}
              aria-label="Filter forecast dates"
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="all">All 14 Days</option>
              <option value="week1">Days 1–7</option>
              <option value="week2">Days 8–14</option>
            </select>
          )}

          <div
            role="group"
            aria-label="Analytics timeframe"
            className="inline-flex items-center p-0.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/80"
          >
            {(['24h', '7d', '14d'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setHorizon(mode)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  horizon === mode
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode === '24h' ? 'Next 24 Hours' : mode === '7d' ? '7 Days' : '14 Days'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Temperature Trend Chart */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 backdrop-blur-xl bg-white/80 dark:bg-slate-900/75 shadow-sm p-5 sm:p-6">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {horizon === '24h' ? 'Temperature & Feels-Like Trend' : 'Daily High & Low Temperature Trend'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Values in °{unit} · {horizon === '24h' ? 'Hourly projection' : `${horizon === '7d' ? '7-day' : '14-day'} projection`}
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {horizon === '24h' ? (
                <AreaChart data={hourlyChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="tempFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} minTickGap={18} />
                  <YAxis tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} unit={`°`} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="temp"
                    name={`Temperature (°${unit})`}
                    stroke="#0EA5E9"
                    strokeWidth={2.5}
                    fill="url(#tempFill)"
                  />
                  <Line
                    type="monotone"
                    dataKey="feelsLike"
                    name={`Feels Like (°${unit})`}
                    stroke="#F59E0B"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={false}
                  />
                </AreaChart>
              ) : (
                <AreaChart data={dailyChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="highFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F97316" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#F97316" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} unit={`°`} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="high"
                    name={`High (°${unit})`}
                    stroke="#F97316"
                    strokeWidth={2.5}
                    fill="url(#highFill)"
                  />
                  <Line
                    type="monotone"
                    dataKey="low"
                    name={`Low (°${unit})`}
                    stroke="#0EA5E9"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Rainfall & Precipitation Probability */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 backdrop-blur-xl bg-white/80 dark:bg-slate-900/75 shadow-sm p-5 sm:p-6">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Rainfall Prediction & Precipitation Probability
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Expected accumulation (mm) alongside chance of precipitation (%)
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={sharedTelemetrySeries}
                margin={{ top: 8, right: -8, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} minTickGap={16} />
                <YAxis
                  yAxisId="prob"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  tickLine={false}
                  axisLine={false}
                  unit="%"
                />
                <YAxis
                  yAxisId="rain"
                  orientation="right"
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  tickLine={false}
                  axisLine={false}
                  unit="mm"
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  yAxisId="rain"
                  dataKey="rainMm"
                  name="Rainfall (mm)"
                  fill="#0284C7"
                  radius={[4, 4, 0, 0]}
                  barSize={horizon === '24h' ? 10 : 18}
                />
                <Line
                  yAxisId="prob"
                  type="monotone"
                  dataKey="precipProb"
                  name="Probability (%)"
                  stroke="#38BDF8"
                  strokeWidth={2.5}
                  dot={{ r: 2.5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Humidity & Wind Speed Trends */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 backdrop-blur-xl bg-white/80 dark:bg-slate-900/75 shadow-sm p-5 sm:p-6">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Humidity & Wind Speed Trends
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Relative humidity (%) vs wind velocity ({windUnit})
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={sharedTelemetrySeries}
                margin={{ top: 8, right: -8, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="humidityFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} minTickGap={16} />
                <YAxis
                  yAxisId="hum"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  tickLine={false}
                  axisLine={false}
                  unit="%"
                />
                <YAxis
                  yAxisId="wind"
                  orientation="right"
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  yAxisId="hum"
                  type="monotone"
                  dataKey="humidity"
                  name="Humidity (%)"
                  stroke="#14B8A6"
                  strokeWidth={2}
                  fill="url(#humidityFill)"
                />
                <Line
                  yAxisId="wind"
                  type="monotone"
                  dataKey="wind"
                  name={`Wind (${windUnit})`}
                  stroke="#6366F1"
                  strokeWidth={2.5}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Daily Weather Comparison */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 backdrop-blur-xl bg-white/80 dark:bg-slate-900/75 shadow-sm p-5 sm:p-6">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Daily Weather Comparison ({horizon === '14d' ? '14-Day' : '7-Day'})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Day-by-day comparison of maximum vs minimum temperatures (°{unit})
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonDays} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} unit="°" />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="high" name={`Day High (°${unit})`} fill="#F59E0B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="low" name={`Night Low (°${unit})`} fill="#0284C7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}
