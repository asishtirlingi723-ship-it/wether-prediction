import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Droplets,
  GitCompareArrows,
  Heart,
  MapPin,
  Plus,
  Search,
  Trash2,
  Wind,
  X,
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
import { fetchBatchCitiesWeather, searchCities } from '../services/weatherApi';
import { BatchCitySnapshot, CityLocation, TemperatureUnit, ThemeMode } from '../types/weather';
import {
  convertTemp,
  describeWmoCode,
  formatTemp,
  formatWindSpeed,
} from '../utils/weatherCodes';
import { WeatherConditionIcon } from './WeatherIllustration';

interface FavoritesAndCompareProps {
  currentCity: CityLocation;
  favorites: CityLocation[];
  onSelectCity: (city: CityLocation) => void;
  onRemoveFavorite: (cityId: string) => void;
  onSaveCurrentAsFavorite: () => void;
  isCurrentFavorite: boolean;
  compareCities: CityLocation[];
  onAddCompareCity: (city: CityLocation) => void;
  onRemoveCompareCity: (cityId: string) => void;
  unit: TemperatureUnit;
  theme: ThemeMode;
  refreshTrigger: number;
}

const COMPARE_COLORS = ['#0EA5E9', '#F59E0B', '#10B981', '#8B5CF6'];

export function FavoritesAndCompare({
  currentCity,
  favorites,
  onSelectCity,
  onRemoveFavorite,
  onSaveCurrentAsFavorite,
  isCurrentFavorite,
  compareCities,
  onAddCompareCity,
  onRemoveCompareCity,
  unit,
  theme,
  refreshTrigger,
}: FavoritesAndCompareProps) {
  const [favoriteSnapshots, setFavoriteSnapshots] = useState<BatchCitySnapshot[]>([]);
  const [favLoading, setFavLoading] = useState(false);

  const [compareSnapshots, setCompareSnapshots] = useState<BatchCitySnapshot[]>([]);
  const [compareLoading, setCompareLoading] = useState(false);

  // Live city search inside Compare panel
  const [compareQuery, setCompareQuery] = useState('');
  const [compareSuggestions, setCompareSuggestions] = useState<CityLocation[]>([]);
  const [isSearchingCompare, setIsSearchingCompare] = useState(false);
  const compareDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (compareDropdownRef.current && !compareDropdownRef.current.contains(e.target as Node)) {
        setCompareSuggestions([]);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Fetch live Open-Meteo snapshots for favorites
  useEffect(() => {
    let active = true;
    if (favorites.length === 0) {
      setFavoriteSnapshots([]);
      return;
    }
    setFavLoading(true);
    fetchBatchCitiesWeather(favorites)
      .then((res) => {
        if (active) setFavoriteSnapshots(res);
      })
      .catch(() => {
        // Keep existing snapshots if transient refresh fails
      })
      .finally(() => {
        if (active) setFavLoading(false);
      });
    return () => {
      active = false;
    };
  }, [favorites, refreshTrigger]);

  // Fetch live Open-Meteo snapshots for compare cities
  useEffect(() => {
    let active = true;
    if (compareCities.length === 0) {
      setCompareSnapshots([]);
      return;
    }
    setCompareLoading(true);
    fetchBatchCitiesWeather(compareCities)
      .then((res) => {
        if (active) setCompareSnapshots(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCompareLoading(false);
      });
    return () => {
      active = false;
    };
  }, [compareCities, refreshTrigger]);

  // Autocomplete search for adding cities to Compare
  useEffect(() => {
    const trimmed = compareQuery.trim();
    if (trimmed.length < 2) {
      setCompareSuggestions([]);
      return;
    }
    const controller = new AbortController();
    setIsSearchingCompare(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchCities(trimmed, controller.signal);
        setCompareSuggestions(res.slice(0, 5));
      } catch {
        // Ignore abort
      } finally {
        setIsSearchingCompare(false);
      }
    }, 280);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [compareQuery]);

  // Build 7-day multi-city temperature comparison chart data
  const compareChartData = useMemo(() => {
    if (compareSnapshots.length === 0) return [];
    const baseDays = compareSnapshots[0]?.daily7 ?? [];
    return baseDays.map((day, idx) => {
      const row: Record<string, string | number> = {
        day: day.dayName,
      };
      compareSnapshots.forEach((snap) => {
        const d = snap.daily7[idx];
        if (d) {
          row[snap.location.id] = Number(convertTemp(d.tempMax, unit).toFixed(1));
        }
      });
      return row;
    });
  }, [compareSnapshots, unit]);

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

  return (
    <div className="space-y-8">
      {/* Favorite Cities Section */}
      <section aria-label="Favorite cities" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Favorite Cities
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Quickly monitor live conditions across your saved locations.
            </p>
          </div>

          {!isCurrentFavorite && (
            <button
              type="button"
              onClick={onSaveCurrentAsFavorite}
              className="h-9 px-3.5 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Save {currentCity.name}
            </button>
          )}
        </div>

        {favorites.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900/50 p-8 text-center">
            <Heart className="w-6 h-6 text-slate-400 mx-auto mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No favorite cities saved yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
              Save cities to keep live temperatures and forecasts one click away.
            </p>
            <button
              type="button"
              onClick={onSaveCurrentAsFavorite}
              className="px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 transition-colors cursor-pointer"
            >
              Save {currentCity.name} to Favorites
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {favorites.map((city) => {
              const snap = favoriteSnapshots.find((s) => s.location.id === city.id);
              const isSelected = city.id === currentCity.id;
              const cond = snap ? describeWmoCode(snap.current.weatherCode) : null;

              return (
                <div
                  key={city.id}
                  className={`group relative rounded-2xl border backdrop-blur-xl transition-all p-4 ${
                    isSelected
                      ? 'border-sky-500 bg-sky-50/85 dark:bg-sky-950/45 shadow-sm'
                      : 'border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/75 hover:border-sky-300 dark:hover:border-sky-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectCity(city)}
                      className="text-left min-w-0 flex-1 cursor-pointer focus-visible:outline-none"
                    >
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
                        <span className="font-display font-semibold text-base text-slate-900 dark:text-white truncate">
                          {city.name}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {[city.admin1, city.country].filter(Boolean).join(', ') || 'Saved Location'}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemoveFavorite(city.id)}
                      aria-label={`Remove ${city.name} from favorites`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectCity(city)}
                    className="w-full text-left mt-4 cursor-pointer focus-visible:outline-none"
                  >
                    {snap ? (
                      <>
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatTemp(snap.current.temperature, unit)}
                          </span>
                          <WeatherConditionIcon
                            code={snap.current.weatherCode}
                            isDay={snap.current.isDay}
                            className="w-7 h-7"
                          />
                        </div>
                        <div className="mt-2 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                          <span className="truncate">{cond?.shortLabel}</span>
                          <span>
                            H {formatTemp(snap.todayMax, unit)} · L {formatTemp(snap.todayMin, unit)}
                          </span>
                        </div>
                        <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Droplets className="w-3 h-3 text-sky-500" aria-hidden="true" />
                            {snap.current.humidity}%
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Wind className="w-3 h-3 text-sky-500" aria-hidden="true" />
                            {formatWindSpeed(snap.current.windSpeed, unit)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="h-20 flex items-center text-xs text-slate-400">
                        {favLoading ? 'Loading live conditions...' : 'Tap to load weather'}
                      </div>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Multi-City Weather Comparison Section */}
      <section
        aria-label="Compare weather between cities"
        className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 backdrop-blur-xl bg-white/80 dark:bg-slate-900/75 shadow-sm p-5 sm:p-6 space-y-6"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <GitCompareArrows className="w-5 h-5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Compare Multiple Cities
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compare live conditions and 7-day peak temperature forecasts across up to 4 cities side-by-side.
            </p>
          </div>

          {/* Add city to comparison */}
          <div ref={compareDropdownRef} className="relative w-full md:w-72">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={compareQuery}
                onChange={(e) => setCompareQuery(e.target.value)}
                disabled={compareCities.length >= 4}
                placeholder={
                  compareCities.length >= 4 ? 'Max 4 cities selected' : 'Add city to compare...'
                }
                aria-label="Add city to compare"
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/70 disabled:opacity-60"
              />
            </div>

            {compareQuery.trim().length >= 2 && (compareSuggestions.length > 0 || isSearchingCompare) && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg z-30 overflow-hidden">
                {isSearchingCompare ? (
                  <div className="px-3 py-2.5 text-xs text-slate-500">Searching...</div>
                ) : (
                  <ul>
                    {compareSuggestions.map((city) => {
                      const alreadyAdded = compareCities.some((c) => c.id === city.id);
                      return (
                        <li key={city.id}>
                          <button
                            type="button"
                            disabled={alreadyAdded}
                            onClick={() => {
                              onAddCompareCity(city);
                              setCompareQuery('');
                              setCompareSuggestions([]);
                            }}
                            className="w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-sky-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                          >
                            <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {city.name}{' '}
                              <span className="text-slate-500 font-normal">
                                {[city.admin1, city.country].filter(Boolean).join(', ')}
                              </span>
                            </span>
                            <span className="text-sky-600 dark:text-sky-400 font-medium shrink-0 ml-2">
                              {alreadyAdded ? 'Added' : '+ Add'}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Active Compared City Chips */}
        {compareCities.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {compareCities.map((city, idx) => (
              <div
                key={city.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/70 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: COMPARE_COLORS[idx % COMPARE_COLORS.length] }}
                  aria-hidden="true"
                />
                <span>{city.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveCompareCity(city.id)}
                  aria-label={`Remove ${city.name} from comparison`}
                  className="text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}

        {compareCities.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Search above or click "Compare" on any city card to compare weather side-by-side.
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Comparison Table */}
            <div className="xl:col-span-7 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs">
                    <th className="py-2.5 pr-4 font-medium">City</th>
                    <th className="py-2.5 px-3 font-medium text-right">Now</th>
                    <th className="py-2.5 px-3 font-medium text-right">Feels</th>
                    <th className="py-2.5 px-3 font-medium text-right">H / L</th>
                    <th className="py-2.5 px-3 font-medium text-right">Humidity</th>
                    <th className="py-2.5 px-3 font-medium text-right">Wind</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Rain %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 tabular-nums">
                  {compareLoading && compareSnapshots.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-xs text-slate-400">
                        Loading comparison metrics...
                      </td>
                    </tr>
                  ) : (
                    compareSnapshots.map((snap, idx) => {
                      const cond = describeWmoCode(snap.current.weatherCode);
                      return (
                        <tr
                          key={snap.location.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 pr-4">
                            <button
                              type="button"
                              onClick={() => onSelectCity(snap.location)}
                              className="flex items-center gap-2 text-left hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                            >
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: COMPARE_COLORS[idx % COMPARE_COLORS.length] }}
                                aria-hidden="true"
                              />
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {snap.location.name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {cond.shortLabel}
                                </div>
                              </div>
                            </button>
                          </td>
                          <td className="py-3 px-3 text-right font-semibold text-slate-900 dark:text-white">
                            {formatTemp(snap.current.temperature, unit)}
                          </td>
                          <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-300">
                            {formatTemp(snap.current.apparentTemperature, unit)}
                          </td>
                          <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatTemp(snap.todayMax, unit)} / {formatTemp(snap.todayMin, unit)}
                          </td>
                          <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-300">
                            {snap.current.humidity}%
                          </td>
                          <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatWindSpeed(snap.current.windSpeed, unit)}
                          </td>
                          <td className="py-3 pl-3 text-right text-sky-600 dark:text-sky-400 font-medium">
                            {snap.todayPrecipProb}%
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* 7-Day High Temperature Multi-City Chart */}
            <div className="xl:col-span-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                7-Day Daily High Comparison (°{unit})
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={compareChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: axisTickColor }} tickLine={false} axisLine={false} unit="°" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    {compareSnapshots.map((snap, idx) => (
                      <Line
                        key={snap.location.id}
                        type="monotone"
                        dataKey={snap.location.id}
                        name={snap.location.name}
                        stroke={COMPARE_COLORS[idx % COMPARE_COLORS.length]}
                        strokeWidth={2.5}
                        dot={{ r: 2.5 }}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
