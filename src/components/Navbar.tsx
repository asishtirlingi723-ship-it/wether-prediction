import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  LocateFixed,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { searchCities } from '../services/weatherApi';
import { CityLocation, TemperatureUnit, ThemeMode } from '../types/weather';

interface NavbarProps {
  unit: TemperatureUnit;
  onToggleUnit: (unit: TemperatureUnit) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSelectCity: (city: CityLocation) => void;
  onUseCurrentLocation: () => void;
  isLocating: boolean;
  onRefresh: () => void;
  isRefreshing: boolean;
  recentSearches: CityLocation[];
  onClearRecent: () => void;
}

export function Navbar({
  unit,
  onToggleUnit,
  theme,
  onToggleTheme,
  onSelectCity,
  onUseCurrentLocation,
  isLocating,
  onRefresh,
  isRefreshing,
  recentSearches,
  onClearRecent,
}: NavbarProps) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<CityLocation[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearchError(null);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    setIsSearching(true);
    setSearchError(null);

    const timer = setTimeout(async () => {
      try {
        const results = await searchCities(trimmed, controller.signal);
        setSuggestions(results);
        if (results.length === 0) {
          setSearchError(`No cities matched "${trimmed}". Try a major city or spelling.`);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchError((err as Error).message || 'City search failed.');
        }
      } finally {
        setIsSearching(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function handlePickCity(city: CityLocation) {
    onSelectCity(city);
    setQuery('');
    setSuggestions([]);
    setSearchError(null);
    setDropdownOpen(false);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (suggestions.length > 0) {
      handlePickCity(suggestions[0]);
    }
  }

  const showRecent = dropdownOpen && query.trim().length < 2 && recentSearches.length > 0;
  const showResults = dropdownOpen && query.trim().length >= 2;

  return (
    <header className="sticky top-0 z-40 backdrop-blur-xl bg-white/80 dark:bg-[#0B1324]/85 border-b border-slate-200/80 dark:border-slate-800/80 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 sm:gap-6">
        {/* Brand */}
        <a
          href="#top"
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-lg"
        >
          <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-blue-700 flex items-center justify-center shadow-sm">
            <Sun className="w-4 h-4 text-amber-200" aria-hidden="true" />
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            SkyCast
          </span>
        </a>

        {/* Smart City Search Bar */}
        <div ref={containerRef} className="relative flex-1 min-w-[240px] max-w-xl order-3 lg:order-2 w-full lg:w-auto">
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setDropdownOpen(true);
                }}
                onFocus={() => setDropdownOpen(true)}
                placeholder="Search any city worldwide (e.g., Tokyo, London, Nairobi)..."
                aria-label="Search city worldwide"
                className="w-full h-10 pl-10 pr-9 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-900/90 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/70 focus:border-sky-500 transition-colors"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSuggestions([]);
                    setSearchError(null);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onUseCurrentLocation}
              disabled={isLocating}
              title="Use my current location"
              className="h-10 px-3 sm:px-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-800 hover:border-sky-300 dark:hover:border-sky-700 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <LocateFixed className={`w-4 h-4 text-sky-600 dark:text-sky-400 ${isLocating ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span className="hidden sm:inline">{isLocating ? 'Locating...' : 'My Location'}</span>
            </button>
          </form>

          {/* Search Suggestions & Recent History Dropdown */}
          {(showResults || showRecent) && (
            <div className="absolute left-0 right-0 mt-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden z-50">
              {showRecent && (
                <div className="py-2">
                  <div className="px-3.5 py-1.5 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      Recent Searches
                    </span>
                    <button
                      type="button"
                      onClick={onClearRecent}
                      className="text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                  <ul>
                    {recentSearches.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handlePickCity(item)}
                          className="w-full px-3.5 py-2.5 text-left flex items-center justify-between hover:bg-sky-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <MapPin className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {item.name}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {[item.admin1, item.country].filter(Boolean).join(', ')}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {showResults && (
                <div className="py-1.5">
                  {isSearching && (
                    <div className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">
                      Searching worldwide locations...
                    </div>
                  )}
                  {!isSearching && searchError && (
                    <div className="px-4 py-3 text-sm text-rose-600 dark:text-rose-400">
                      {searchError}
                    </div>
                  )}
                  {!isSearching && suggestions.length > 0 && (
                    <ul>
                      {suggestions.map((city) => (
                        <li key={city.id}>
                          <button
                            type="button"
                            onClick={() => handlePickCity(city)}
                            className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 hover:bg-sky-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <MapPin className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                                  {city.name}
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {[city.admin1, city.country].filter(Boolean).join(', ')}
                                </div>
                              </div>
                            </div>
                            <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                              {city.latitude.toFixed(2)}°, {city.longitude.toFixed(2)}°
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Controls: Unit Toggle, Refresh, Theme Toggle */}
        <div className="flex items-center gap-2 shrink-0 order-2 lg:order-3">
          {/* °C / °F Segmented Toggle */}
          <div
            role="group"
            aria-label="Temperature unit"
            className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80"
          >
            <button
              type="button"
              onClick={() => onToggleUnit('C')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                unit === 'C'
                  ? 'bg-white dark:bg-slate-700 text-sky-700 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              °C
            </button>
            <button
              type="button"
              onClick={() => onToggleUnit('F')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                unit === 'F'
                  ? 'bg-white dark:bg-slate-700 text-sky-700 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              °F
            </button>
          </div>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Refresh weather data"
            title="Refresh live weather data"
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-sky-600' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
