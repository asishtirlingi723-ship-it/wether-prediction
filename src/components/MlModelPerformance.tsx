import { Award, BarChart3, CheckCircle2, Database } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MlPredictionResponse, TemperatureUnit, ThemeMode } from '../types/weather';
import { convertTemp } from '../utils/weatherCodes';

interface MlModelPerformanceProps {
  mlData: MlPredictionResponse | null;
  unit: TemperatureUnit;
  theme: ThemeMode;
}

export function MlModelPerformance({ mlData, unit, theme }: MlModelPerformanceProps) {
  const summary = mlData?.modelSummary;
  if (!summary || mlData?.status !== 'ready') {
    return null;
  }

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

  const historicalChartData = summary.historicalComparison.map((pt) => ({
    label: pt.label,
    actual: Number(convertTemp(pt.actualTemp, unit).toFixed(1)),
    predicted: Number(convertTemp(pt.predictedTemp, unit).toFixed(1)),
    linear: Number(convertTemp(pt.linearTemp, unit).toFixed(1)),
  }));

  const metricChartData = summary.comparisonMetrics.map((m) => ({
    name: m.modelName,
    MAE: m.mae,
    RMSE: m.rmse,
    R2: Number((m.r2 * 100).toFixed(1)),
  }));

  return (
    <section
      aria-label="Machine learning model performance"
      className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 backdrop-blur-xl bg-white/80 dark:bg-slate-900/75 shadow-sm p-5 sm:p-6 space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Machine Learning Model Performance & Validation
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Chronological 80/20 split ({summary.trainCount} train / {summary.testCount} test hourly samples from {summary.startDate} to {summary.endDate})
          </p>
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2 tabular-nums">
          <Database className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
          <span>
            Winner: <strong className="text-slate-900 dark:text-white">{summary.bestModelName}</strong> · Trained{' '}
            {new Date(summary.trainedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
          </span>
        </div>
      </div>

      {/* Model Comparison Table + Historical vs Predicted Temperature Comparison Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Evaluation Table & Error Comparison */}
        <div className="lg:col-span-5 space-y-5">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs">
                  <th className="py-2 pr-3 font-medium">Model (Temperature)</th>
                  <th className="py-2 px-2 font-medium text-right">MAE (°C)</th>
                  <th className="py-2 px-2 font-medium text-right">RMSE (°C)</th>
                  <th className="py-2 pl-2 font-medium text-right">R²</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 tabular-nums">
                {summary.comparisonMetrics.map((m) => {
                  const isWinner = m.modelName === summary.bestModelName;
                  return (
                    <tr key={m.modelName}>
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                        <div className="flex items-center gap-1.5">
                          {isWinner && (
                            <Award className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
                          )}
                          <span>{m.modelName}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-700 dark:text-slate-300">
                        {m.mae.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold text-slate-900 dark:text-white">
                        {m.rmse.toFixed(3)}
                      </td>
                      <td className="py-2.5 pl-2 text-right text-emerald-700 dark:text-emerald-400 font-medium">
                        {m.r2.toFixed(4)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Multi-target Evaluation Summary */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-2 gap-3 text-xs tabular-nums">
            <div>
              <div className="text-slate-500 dark:text-slate-400">Humidity RMSE / R²</div>
              <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {summary.targetMetrics.humidity.rmse}% · R² {summary.targetMetrics.humidity.r2}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Wind Speed RMSE / R²</div>
              <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {summary.targetMetrics.windSpeed.rmse} km/h · R² {summary.targetMetrics.windSpeed.r2}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Precipitation MAE / RMSE</div>
              <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {summary.targetMetrics.precipitation.mae} / {summary.targetMetrics.precipitation.rmse} mm
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Engineered Features</div>
              <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                {summary.featureNames.length} features (lags + cyclic)
              </div>
            </div>
          </div>

          {/* Bar Chart comparing MAE & RMSE */}
          <div className="h-44 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metricChartData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: axisTickColor }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 10, fill: axisTickColor }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="MAE" name="MAE (°C)" fill="#38BDF8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="RMSE" name="RMSE (°C)" fill="#6366F1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Historical Actual vs Predicted Temperature Comparison Chart */}
        <div className="lg:col-span-7">
          <div className="mb-3">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Historical vs Predicted Temperature Comparison (Test Set)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Chronological out-of-sample validation comparing observed historical temperatures (°{unit}) against {summary.bestModelName} and the Linear Regression baseline.
            </p>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={historicalChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: axisTickColor }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={22}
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
                  dataKey="actual"
                  name="Actual Historical Temp"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="predicted"
                  name={`${summary.bestModelName} Predicted`}
                  stroke="#8B5CF6"
                  strokeWidth={2.2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="linear"
                  name="Linear Baseline"
                  stroke="#F59E0B"
                  strokeWidth={1.6}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}
