import { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BrainCircuit,
  Droplets,
  Info,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Wind,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  HourlyForecastPoint,
  MlPredictionResponse,
  TemperatureUnit,
  ThemeMode,
} from '../types/weather';
import {
  convertTemp,
  convertWindSpeed,
  formatTemp,
  formatWindSpeed,
} from '../utils/weatherCodes';

interface AiWeatherPredictionProps {
  cityName: string;
  mlData: MlPredictionResponse | null;
  mlLoading: boolean;
  mlTraining: boolean;
  mlError: string | null;
  onTrainModel: (daysBack: number) => void;
  hourlyForecast: HourlyForecastPoint[];
  unit: TemperatureUnit;
  theme: ThemeMode;
}

export function AiWeatherPrediction({
  cityName,
  mlData,
  mlLoading,
  mlTraining,
  mlError,
  onTrainModel,
  hourlyForecast,
  unit,
  theme,
}: AiWeatherPredictionProps) {
  const [daysBack, setDaysBack] = useState<number>(90);

  const isDark = theme === 'dark';
  const gridStroke = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)';
  const axisTickColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255, 255, 255, 0.96)',
    borderColor: isDark ? 'rgba(51, 65, 85, 0.9)' : 'rgba(203, 213, 225, 0.9)',
    borderRadius: '12px',
    fontSize: '12px',
    color: isDark ? '#F1F5F9' : '#0F172A',
  };

  const predictions = mlData?.predictions ?? [];
  const summary = mlData?.modelSummary;

  const summaryStats = useMemo(() => {
    if (predictions.length === 0) return null;
    const temps = predictions.map((p) => p.predictedTemp);
    const maxTemp = Math.max(...temps);
    const minTemp = Math.min(...temps);
    const avgHumidity = Math.round(
      predictions.reduce((acc, p) => acc + p.predictedHumidity, 0) / predictions.length
    );
    const maxWind = Math.max(...predictions.map((p) => p.predictedWindSpeed));
    const totalPrecip = predictions.reduce((acc, p) => acc + p.predictedPrecipitation, 0);
    const maxRainLikelihood = Math.max(...predictions.map((p) => p.rainLikelihood));
    const firstTemp = predictions[0].predictedTemp;
    const lastTemp = predictions[predictions.length - 1].predictedTemp;
    const overallTrend =
      lastTemp - firstTemp > 1.0
        ? 'Warming'
        : lastTemp - firstTemp < -1.0
          ? 'Cooling'
          : 'Steady';

    return {
      maxTemp,
      minTemp,
      avgHumidity,
      maxWind,
      totalPrecip,
      maxRainLikelihood,
      overallTrend,
    };
  }, [predictions]);

  const mlVsApiChartData = useMemo(() => {
    if (predictions.length === 0) return [];
    return predictions.map((p, idx) => {
      const apiPoint = hourlyForecast[idx + 1] ?? hourlyForecast[idx];
      return {
        label: p.hourLabel,
        mlTemp: Number(convertTemp(p.predictedTemp, unit).toFixed(1)),
        apiTemp: apiPoint ? Number(convertTemp(apiPoint.temperature, unit).toFixed(1)) : null,
        rainLikelihood: p.rainLikelihood,
      };
    });
  }, [predictions, hourlyForecast, unit]);

  return (
    <section
      aria-label="AI-powered weather prediction"
      className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 backdrop-blur-xl bg-white/80 dark:bg-slate-900/75 shadow-sm p-5 sm:p-6 space-y-6"
    >
      {/* Header & Train Control */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <BrainCircuit className="w-5 h-5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              AI-Powered Weather Prediction
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            24-hour multi-output machine learning estimates trained on historical Open-Meteo archive data for {cityName}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <span>Training Window</span>
            <select
              value={daysBack}
              onChange={(e) => setDaysBack(Number(e.target.value))}
              aria-label="Historical training window"
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value={60}>60 Days</option>
              <option value={90}>90 Days</option>
              <option value={120}>120 Days</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => onTrainModel(daysBack)}
            disabled={mlTraining || mlLoading}
            className="h-9 px-4 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${mlTraining ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{mlTraining ? 'Training ML Pipeline...' : 'Train / Retrain Model'}</span>
          </button>
        </div>
      </div>

      {/* Explicit Disclaimer Distinguishing ML Estimates from Official Meteorological Forecasts */}
      <div className="rounded-xl border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/75 dark:bg-sky-950/35 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
        <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            ML-Generated Estimate (Not an Official Meteorological Forecast):
          </span>{' '}
          These predictions are generated by regression models ({summary?.bestModelName || 'Linear / Random Forest / Gradient Boosting'}) trained on historical observations and lagged weather features. Always rely on official Open-Meteo and national weather agencies for safety decisions.
        </p>
      </div>

      {/* Loading State */}
      {(mlLoading || mlTraining) && (
        <div className="space-y-4 animate-pulse" aria-busy="true">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-16 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
            ))}
          </div>
          <div className="h-64 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
        </div>
      )}

      {/* Error or Insufficient Historical Data State */}
      {!mlLoading && !mlTraining && (mlError || mlData?.status === 'insufficient_data') && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/40 p-5 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-100">
              Machine Learning Model Unavailable
            </h3>
            <p className="text-xs sm:text-sm text-amber-800 dark:text-amber-200 mt-1">
              {mlError || mlData?.message}
            </p>
          </div>
        </div>
      )}

      {/* Ready State */}
      {!mlLoading && !mlTraining && mlData?.status === 'ready' && summaryStats && summary && (
        <>
          {/* ML Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 py-4 border-y border-slate-200/80 dark:border-slate-800/80 tabular-nums">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Selected Model</div>
              <div className="text-sm font-semibold text-sky-700 dark:text-sky-300 mt-1">
                {summary.bestModelName}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">24h Temp Range</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                {formatTemp(summaryStats.minTemp, unit)} – {formatTemp(summaryStats.maxTemp, unit)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Avg Humidity</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                {summaryStats.avgHumidity}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Est. Precipitation</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                {summaryStats.totalPrecip.toFixed(1)} mm · {summaryStats.maxRainLikelihood}% max
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Peak Wind</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                {formatWindSpeed(summaryStats.maxWind, unit)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">24h Thermal Trend</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1 inline-flex items-center gap-1">
                {summaryStats.overallTrend === 'Warming' ? (
                  <TrendingUp className="w-4 h-4 text-amber-500" aria-hidden="true" />
                ) : summaryStats.overallTrend === 'Cooling' ? (
                  <TrendingDown className="w-4 h-4 text-sky-500" aria-hidden="true" />
                ) : (
                  <Activity className="w-4 h-4 text-emerald-500" aria-hidden="true" />
                )}
                <span>{summaryStats.overallTrend}</span>
              </div>
            </div>
          </div>

          {/* Chart: ML Estimated Temperature vs Open-Meteo API Forecast */}
          <div>
            <div className="mb-3">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                ML Prediction vs Open-Meteo Forecast (Next 24 Hours)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Compare {summary.bestModelName} temperature estimates (°{unit}) against the official Open-Meteo forecast curve.
              </p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={mlVsApiChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: axisTickColor }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: axisTickColor }}
                    tickLine={false}
                    axisLine={false}
                    unit="°"
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    type="monotone"
                    dataKey="mlTemp"
                    name={`ML Estimate (${summary.bestModelName})`}
                    stroke="#8B5CF6"
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="apiTemp"
                    name="Open-Meteo Forecast"
                    stroke="#0EA5E9"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Hourly ML Predictions Strip */}
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Hourly ML Prediction Breakdown
            </h3>
            <div className="weather-scroll flex items-stretch gap-2.5 overflow-x-auto pb-2">
              {predictions.map((p) => (
                <div
                  key={p.time}
                  className="min-w-[106px] rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3 flex flex-col justify-between gap-2 shrink-0 tabular-nums"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {p.hourLabel}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {p.weatherTrend}
                    </span>
                  </div>

                  <div className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    {formatTemp(p.predictedTemp, unit)}
                  </div>

                  <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1">
                        <Droplets className="w-3 h-3 text-sky-500" aria-hidden="true" />
                        Rain
                      </span>
                      <span>{p.rainLikelihood}%</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1">
                        <Wind className="w-3 h-3 text-indigo-500" aria-hidden="true" />
                        Wind
                      </span>
                      <span>{convertWindSpeed(p.predictedWindSpeed, unit)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Hum</span>
                      <span>{p.predictedHumidity}%</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
