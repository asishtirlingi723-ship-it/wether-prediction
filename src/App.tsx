import { useCallback, useEffect, useState } from 'react';
import { CloudSun, Clock } from 'lucide-react';
import { CurrentWeatherCard } from './components/CurrentWeatherCard';
import { DailyForecast } from './components/DailyForecast';
import { FavoritesAndCompare } from './components/FavoritesAndCompare';
import { HourlyForecast } from './components/HourlyForecast';
import { Navbar } from './components/Navbar';
import { WeatherAlerts } from './components/WeatherAlerts';
import { WeatherAnalytics } from './components/WeatherAnalytics';
import { WeatherErrorBanner, WeatherSkeleton } from './components/WeatherSkeleton';
import { fetchWeatherForecast, reverseGeocode } from './services/weatherApi';
import { CityLocation, TemperatureUnit, ThemeMode, WeatherData } from './types/weather';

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

const STORAGE_KEYS = {
  theme: 'skycast_theme_v1',
  unit: 'skycast_unit_v1',
  selectedCity: 'skycast_selected_city_v1',
  favorites: 'skycast_favorites_v1',
  recent: 'skycast_recent_v1',
  compare: 'skycast_compare_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = readStorage<ThemeMode | null>(STORAGE_KEYS.theme, null);
    if (saved === 'dark' || saved === 'light') return saved;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  });

  const [unit, setUnit] = useState<TemperatureUnit>(() =>
    readStorage<TemperatureUnit>(STORAGE_KEYS.unit, 'C')
  );

  const [selectedCity, setSelectedCity] = useState<CityLocation>(() =>
    readStorage<CityLocation>(STORAGE_KEYS.selectedCity, DEFAULT_CITY)
  );

  const [favorites, setFavorites] = useState<CityLocation[]>(() =>
    readStorage<CityLocation[]>(STORAGE_KEYS.favorites, [DEFAULT_CITY, DEFAULT_COMPARE_CITIES[2]])
  );

  const [recentSearches, setRecentSearches] = useState<CityLocation[]>(() =>
    readStorage<CityLocation[]>(STORAGE_KEYS.recent, [])
  );

  const [compareCities, setCompareCities] = useState<CityLocation[]>(() =>
    readStorage<CityLocation[]>(STORAGE_KEYS.compare, DEFAULT_COMPARE_CITIES)
  );

  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.unit, JSON.stringify(unit));
  }, [unit]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.selectedCity, JSON.stringify(selectedCity));
  }, [selectedCity]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.recent, JSON.stringify(recentSearches));
  }, [recentSearches]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.compare, JSON.stringify(compareCities));
  }, [compareCities]);

  const loadWeather = useCallback(async (city: CityLocation, backgroundRefresh = false) => {
    if (backgroundRefresh) {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const liveData = await fetchWeatherForecast(city);
      setWeatherData(liveData);
    } catch (err) {
      setError((err as Error).message || 'Unable to retrieve live weather forecast.');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // Load weather whenever selectedCity changes
  useEffect(() => {
    loadWeather(selectedCity, false);
  }, [selectedCity, loadWeather]);

  // Periodic automatic live refresh every 5 minutes
  useEffect(() => {
    const intervalId = setInterval(() => {
      loadWeather(selectedCity, true);
      setRefreshTrigger((n) => n + 1);
    }, 5 * 60 * 1000);
    return () => clearInterval(intervalId);
  }, [selectedCity, loadWeather]);

  function handleSelectCity(city: CityLocation) {
    setGeoNotice(null);
    setSelectedCity(city);
    setRecentSearches((prev) => {
      const filtered = prev.filter((item) => item.id !== city.id);
      return [city, ...filtered].slice(0, 8);
    });
  }

  function handleManualRefresh() {
    loadWeather(selectedCity, true);
    setRefreshTrigger((n) => n + 1);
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
          handleSelectCity(resolvedCity);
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

  function handleToggleFavorite() {
    setFavorites((prev) => {
      if (prev.some((f) => f.id === selectedCity.id)) {
        return prev.filter((f) => f.id !== selectedCity.id);
      }
      return [selectedCity, ...prev];
    });
  }

  function handleToggleCompare() {
    setCompareCities((prev) => {
      if (prev.some((c) => c.id === selectedCity.id)) {
        return prev.filter((c) => c.id !== selectedCity.id);
      }
      if (prev.length >= 4) {
        return [...prev.slice(0, 3), selectedCity];
      }
      return [...prev, selectedCity];
    });
  }

  // Dynamic sky canvas gradient matching day/night & weather mood
  const isDay = weatherData ? weatherData.current.isDay : theme === 'light';
  const canvasBackground =
    theme === 'dark'
      ? 'bg-gradient-to-br from-[#060D1A] via-[#0B172A] to-[#0F233E]'
      : isDay
        ? 'bg-gradient-to-br from-sky-100 via-blue-50 to-slate-100'
        : 'bg-gradient-to-br from-slate-200 via-sky-100 to-indigo-100';

  return (
    <div id="top" className={`min-h-screen transition-colors duration-300 ${canvasBackground}`}>
      <Navbar
        unit={unit}
        onToggleUnit={setUnit}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onSelectCity={handleSelectCity}
        onUseCurrentLocation={handleUseCurrentLocation}
        isLocating={isLocating}
        onRefresh={handleManualRefresh}
        isRefreshing={isRefreshing}
        recentSearches={recentSearches}
        onClearRecent={() => setRecentSearches([])}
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
              {/* Weather Alerts Section */}
              <WeatherAlerts alerts={weatherData.alerts} cityName={weatherData.location.name} />

              {/* Main Current Weather Card */}
              <CurrentWeatherCard
                data={weatherData}
                unit={unit}
                isFavorite={isCurrentFavorite}
                onToggleFavorite={handleToggleFavorite}
                isInCompare={isCurrentInCompare}
                onToggleCompare={handleToggleCompare}
              />

              {/* Hourly Forecast */}
              <HourlyForecast hourly={weatherData.hourlyNext24} unit={unit} />

              {/* 7-Day / 14-Day Forecast */}
              <DailyForecast daily14={weatherData.daily14} unit={unit} />

              {/* Interactive Recharts Analytics */}
              <WeatherAnalytics
                hourlyNext24={weatherData.hourlyNext24}
                hourlyAll={weatherData.hourlyAll}
                daily14={weatherData.daily14}
                unit={unit}
                theme={theme}
              />

              {/* Favorite Cities & Multi-City Comparison */}
              <FavoritesAndCompare
                currentCity={weatherData.location}
                favorites={favorites}
                onSelectCity={handleSelectCity}
                onRemoveFavorite={(id) => setFavorites((prev) => prev.filter((f) => f.id !== id))}
                onSaveCurrentAsFavorite={() => {
                  if (!isCurrentFavorite) handleToggleFavorite();
                }}
                isCurrentFavorite={isCurrentFavorite}
                compareCities={compareCities}
                onAddCompareCity={(city) => {
                  setCompareCities((prev) => {
                    if (prev.some((c) => c.id === city.id) || prev.length >= 4) return prev;
                    return [...prev, city];
                  });
                }}
                onRemoveCompareCity={(id) =>
                  setCompareCities((prev) => prev.filter((c) => c.id !== id))
                }
                unit={unit}
                theme={theme}
                refreshTrigger={refreshTrigger}
              />
            </>
          )
        )}
      </main>

      {/* Footer with Real API Attribution */}
      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 mt-10 bg-white/60 dark:bg-slate-950/60 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <CloudSun className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
            <span>
              SkyCast Weather Platform · Live forecasts & geocoding powered by{' '}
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
  );
}
