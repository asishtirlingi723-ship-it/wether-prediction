import { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Clock, CloudSun } from 'lucide-react';
import { AiWeatherPrediction } from './components/AiWeatherPrediction';
import { AnimatedWeatherBackdrop } from './components/AnimatedWeatherBackdrop';
import { CurrentWeatherCard } from './components/CurrentWeatherCard';
import { DailyForecast } from './components/DailyForecast';
import { FavoritesAndCompare } from './components/FavoritesAndCompare';
import { HourlyForecast } from './components/HourlyForecast';
import { MlModelPerformance } from './components/MlModelPerformance';
import { Navbar } from './components/Navbar';
import { WeatherAlerts } from './components/WeatherAlerts';
import { WeatherAnalytics } from './components/WeatherAnalytics';
import { WeatherErrorBanner, WeatherSkeleton } from './components/WeatherSkeleton';
import {
  addFavoriteCity,
  clearSearchHistoryApi,
  fetchFavorites,
  fetchMlPredictions,
  fetchPreferences,
  fetchSearchHistory,
  fetchWeatherForecast,
  recordSearchHistory,
  removeFavoriteCity,
  reverseGeocode,
  savePreference,
  trainMlModels,
} from './services/weatherApi';
import {
  CityLocation,
  MlPredictionResponse,
  TemperatureUnit,
  ThemeMode,
  WeatherData,
} from './types/weather';

const DEFAULT_CITY: CityLocation = {
  id: '51.5085,-0.1257',
  name: 'London',
  latitude: 51.5085,
  longitude: -0.1257,
  admin1: 'Greater London',
  country: 'United Kingdom',
  countryCode: 'GB',
  timezone: 'Europe/London',
};

const DEFAULT_COMPARE_CITIES: CityLocation[] = [
  DEFAULT_CITY,
  {
    id: '40.7143,-74.0060',
    name: 'New York',
    latitude: 40.7143,
    longitude: -74.006,
    admin1: 'New York',
    country: 'United States',
    countryCode: 'US',
    timezone: 'America/New_York',
  },
  {
    id: '35.6895,139.6917',
    name: 'Tokyo',
    latitude: 35.6895,
    longitude: 139.6917,
    admin1: 'Tokyo',
    country: 'Japan',
    countryCode: 'JP',
    timezone: 'Asia/Tokyo',
  },
];

export default function App() {
  const shouldReduceMotion = useReducedMotion();

  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  });
  const [unit, setUnit] = useState<TemperatureUnit>('C');
  const [selectedCity, setSelectedCity] = useState<CityLocation>(DEFAULT_CITY);
  const [favorites, setFavorites] = useState<CityLocation[]>([
    DEFAULT_CITY,
    DEFAULT_COMPARE_CITIES[2],
  ]);
  const [recentSearches, setRecentSearches] = useState<CityLocation[]>([]);
  const [compareCities, setCompareCities] = useState<CityLocation[]>(DEFAULT_COMPARE_CITIES);

  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Machine Learning Prediction & Model State
  const [mlData, setMlData] = useState<MlPredictionResponse | null>(null);
  const [mlLoading, setMlLoading] = useState(false);
  const [mlTraining, setMlTraining] = useState(false);
  const [mlError, setMlError] = useState<string | null>(null);

  // Hydrate favorites, search history, and preferences from SQLite backend on initial boot
  useEffect(() => {
    let active = true;
    Promise.all([fetchFavorites(), fetchSearchHistory(), fetchPreferences()])
      .then(([favs, hist, prefs]) => {
        if (!active) return;
        if (favs.length > 0) setFavorites(favs);
        setRecentSearches(hist);
        if (prefs.theme === 'dark' || prefs.theme === 'light') {
          setTheme(prefs.theme);
        }
        if (prefs.unit === 'C' || prefs.unit === 'F') {
          setUnit(prefs.unit);
        }
        if (prefs.selectedCity && typeof (prefs.selectedCity as CityLocation).latitude === 'number') {
          setSelectedCity(prefs.selectedCity as CityLocation);
        }
        if (Array.isArray(prefs.compareCities) && prefs.compareCities.length > 0) {
          setCompareCities(prefs.compareCities as CityLocation[]);
        }
      })
      .catch(() => {
        // Initial fallback values remain active if DB bootstrap fails
      });
    return () => {
      active = false;
    };
  }, []);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const loadWeather = useCallback(async (city: CityLocation, backgroundRefresh = false) => {
    if (backgroundRefresh) {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const liveData = await fetchWeatherForecast(city, backgroundRefresh);
      setWeatherData(liveData);
    } catch (err) {
      setError((err as Error).message || 'Unable to retrieve live weather forecast.');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  const loadMlForecast = useCallback(async (city: CityLocation) => {
    setMlLoading(true);
    setMlError(null);
    try {
      const res = await fetchMlPredictions(city, true);
      setMlData(res);
    } catch (err) {
      setMlError((err as Error).message || 'Unable to load ML prediction.');
      setMlData(null);
    } finally {
      setMlLoading(false);
    }
  }, []);

  // Load live weather + ML forecast whenever selectedCity changes
  useEffect(() => {
    loadWeather(selectedCity, false);
    loadMlForecast(selectedCity);
  }, [selectedCity, loadWeather, loadMlForecast]);

  // Automatic periodic weather refresh every 5 minutes
  useEffect(() => {
    const intervalId = setInterval(() => {
      loadWeather(selectedCity, true);
      setRefreshTrigger((n) => n + 1);
    }, 5 * 60 * 1000);
    return () => clearInterval(intervalId);
  }, [selectedCity, loadWeather]);

  async function handleSelectCity(city: CityLocation) {
    setGeoNotice(null);
    setSelectedCity(city);
    savePreference('selectedCity', city).catch(() => {});
    try {
      const updatedHistory = await recordSearchHistory(city);
      setRecentSearches(updatedHistory);
    } catch {
      setRecentSearches((prev) => [city, ...prev.filter((i) => i.id !== city.id)].slice(0, 8));
    }
  }

  function handleToggleUnit(nextUnit: TemperatureUnit) {
    setUnit(nextUnit);
    savePreference('unit', nextUnit).catch(() => {});
  }

  function handleToggleTheme() {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      savePreference('theme', next).catch(() => {});
      return next;
    });
  }

  function handleManualRefresh() {
    loadWeather(selectedCity, true);
    loadMlForecast(selectedCity);
    setRefreshTrigger((n) => n + 1);
  }

  async function handleTrainModel(daysBack: number) {
    setMlTraining(true);
    setMlError(null);
    try {
      await trainMlModels(selectedCity, daysBack);
      const refreshedPreds = await fetchMlPredictions(selectedCity, false);
      setMlData(refreshedPreds);
    } catch (err) {
      setMlError((err as Error).message || 'ML training pipeline failed.');
    } finally {
      setMlTraining(false);
    }
  }

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setGeoNotice('Geolocation is not supported by your browser. Please search for your city.');
      return;
    }

    setIsLocating(true);
    setGeoNotice(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const resolvedCity = await reverseGeocode(latitude, longitude);
          await handleSelectCity(resolvedCity);
        } catch {
          setGeoNotice('Could not determine your city name, please try searching manually.');
        } finally {
          setIsLocating(false);
        }
      },
      (geoErr) => {
        setIsLocating(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setGeoNotice('Location access was denied. Enable browser location permission or search a city above.');
        } else {
          setGeoNotice('Unable to retrieve your current GPS location. Please search for a city.');
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }

  const isCurrentFavorite = favorites.some((f) => f.id === selectedCity.id);
  const isCurrentInCompare = compareCities.some((c) => c.id === selectedCity.id);

  async function handleToggleFavorite() {
    try {
      if (isCurrentFavorite) {
        const updated = await removeFavoriteCity(selectedCity.id);
        setFavorites(updated);
      } else {
        const updated = await addFavoriteCity(selectedCity);
        setFavorites(updated);
      }
    } catch {
      setFavorites((prev) =>
        isCurrentFavorite
          ? prev.filter((f) => f.id !== selectedCity.id)
          : [selectedCity, ...prev]
      );
    }
  }

  async function handleRemoveFavorite(id: string) {
    try {
      const updated = await removeFavoriteCity(id);
      setFavorites(updated);
    } catch {
      setFavorites((prev) => prev.filter((f) => f.id !== id));
    }
  }

  function handleToggleCompare() {
    setCompareCities((prev) => {
      const next = prev.some((c) => c.id === selectedCity.id)
        ? prev.filter((c) => c.id !== selectedCity.id)
        : prev.length >= 4
          ? [...prev.slice(0, 3), selectedCity]
          : [...prev, selectedCity];
      savePreference('compareCities', next).catch(() => {});
      return next;
    });
  }

  async function handleClearRecent() {
    setRecentSearches([]);
    clearSearchHistoryApi().catch(() => {});
  }

  const isDay = weatherData ? weatherData.current.isDay : theme === 'light';
  const canvasBackground =
    theme === 'dark'
      ? 'bg-gradient-to-br from-[#060D1A] via-[#0B172A] to-[#0F233E]'
      : isDay
        ? 'bg-gradient-to-br from-sky-100 via-blue-50 to-slate-100'
        : 'bg-gradient-to-br from-slate-200 via-sky-100 to-indigo-100';

  const sectionAnim = shouldReduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 12 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] as const },
      };

  return (
    <div id="top" className={`relative min-h-screen transition-colors duration-300 ${canvasBackground}`}>
      <AnimatedWeatherBackdrop
        weatherCode={weatherData?.current.weatherCode}
        isDay={isDay}
        theme={theme}
      />

      <div className="relative z-10">
        {/* 1. Top Navigation */}
        <Navbar
          unit={unit}
          onToggleUnit={handleToggleUnit}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onSelectCity={handleSelectCity}
          onUseCurrentLocation={handleUseCurrentLocation}
          isLocating={isLocating}
          onRefresh={handleManualRefresh}
          isRefreshing={isRefreshing}
          recentSearches={recentSearches}
          onClearRecent={handleClearRecent}
        />

        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
          {geoNotice && (
            <div
              role="status"
              className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/50 px-4 py-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex items-center justify-between gap-4"
            >
              <span>{geoNotice}</span>
              <button
                type="button"
                onClick={() => setGeoNotice(null)}
                className="text-xs font-semibold hover:underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {error && !loading && (
            <WeatherErrorBanner message={error} onRetry={() => loadWeather(selectedCity, false)} />
          )}

          {loading ? (
            <WeatherSkeleton />
          ) : (
            weatherData && (
              <>
                {/* 2 & 3. Current Weather Overview & Weather Statistics Cards */}
                <motion.div {...sectionAnim}>
                  <CurrentWeatherCard
                    data={weatherData}
                    unit={unit}
                    isFavorite={isCurrentFavorite}
                    onToggleFavorite={handleToggleFavorite}
                    isInCompare={isCurrentInCompare}
                    onToggleCompare={handleToggleCompare}
                  />
                </motion.div>

                {/* 4. 24-Hour Hourly Forecast */}
                <motion.div {...sectionAnim}>
                  <HourlyForecast hourly={weatherData.hourlyNext24} unit={unit} />
                </motion.div>

                {/* 5. 7-Day & 14-Day Extended Weather Forecast */}
                <motion.div {...sectionAnim}>
                  <DailyForecast daily14={weatherData.daily14} unit={unit} />
                </motion.div>

                {/* 6. AI-Powered Weather Prediction */}
                <motion.div {...sectionAnim}>
                  <AiWeatherPrediction
                    cityName={weatherData.location.name}
                    mlData={mlData}
                    mlLoading={mlLoading}
                    mlTraining={mlTraining}
                    mlError={mlError}
                    onTrainModel={handleTrainModel}
                    hourlyForecast={weatherData.hourlyNext24}
                    unit={unit}
                    theme={theme}
                  />
                </motion.div>

                {/* 7. Weather Analytics Charts */}
                <motion.div {...sectionAnim}>
                  <WeatherAnalytics
                    hourlyNext24={weatherData.hourlyNext24}
                    hourlyAll={weatherData.hourlyAll}
                    daily14={weatherData.daily14}
                    unit={unit}
                    theme={theme}
                  />
                </motion.div>

                {/* 8. Weather Alerts & Advisories */}
                <motion.div {...sectionAnim}>
                  <WeatherAlerts alerts={weatherData.alerts} cityName={weatherData.location.name} />
                </motion.div>

                {/* 9 & 10. Favorite Cities & Multi-City Weather Comparison */}
                <motion.div {...sectionAnim}>
                  <FavoritesAndCompare
                    currentCity={weatherData.location}
                    favorites={favorites}
                    onSelectCity={handleSelectCity}
                    onRemoveFavorite={handleRemoveFavorite}
                    onSaveCurrentAsFavorite={() => {
                      if (!isCurrentFavorite) handleToggleFavorite();
                    }}
                    isCurrentFavorite={isCurrentFavorite}
                    compareCities={compareCities}
                    onAddCompareCity={(city) => {
                      setCompareCities((prev) => {
                        if (prev.some((c) => c.id === city.id) || prev.length >= 4) return prev;
                        const next = [...prev, city];
                        savePreference('compareCities', next).catch(() => {});
                        return next;
                      });
                    }}
                    onRemoveCompareCity={(id) => {
                      setCompareCities((prev) => {
                        const next = prev.filter((c) => c.id !== id);
                        savePreference('compareCities', next).catch(() => {});
                        return next;
                      });
                    }}
                    unit={unit}
                    theme={theme}
                    refreshTrigger={refreshTrigger}
                  />
                </motion.div>

                {/* 11. Machine Learning Model Performance */}
                <motion.div {...sectionAnim}>
                  <MlModelPerformance mlData={mlData} unit={unit} theme={theme} />
                </motion.div>
              </>
            )
          )}
        </main>

        {/* 12. Footer with Open-Meteo API Attribution */}
        <footer className="border-t border-slate-200/80 dark:border-slate-800/80 mt-10 bg-white/60 dark:bg-slate-950/60 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <CloudSun className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
              <span>
                SkyCast AI Weather Platform · Live forecasts, historical archives & geocoding by{' '}
                <a
                  href="https://open-meteo.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-sky-700 dark:text-sky-400 hover:underline"
                >
                  Open-Meteo API
                </a>
                {' '}and{' '}
                <a
                  href="https://www.weather.gov/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-sky-700 dark:text-sky-400 hover:underline"
                >
                  NOAA / NWS
                </a>
                .
              </span>
            </div>

            {weatherData && (
              <div className="flex items-center gap-1.5 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>
                  Last synced{' '}
                  {new Intl.DateTimeFormat('en-US', {
                    hour: 'numeric',
                    minute: '2-digit',
                    second: '2-digit',
                  }).format(new Date(weatherData.lastUpdatedIso))}{' '}
                  · Auto-updates every 5 min
                </span>
              </div>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
