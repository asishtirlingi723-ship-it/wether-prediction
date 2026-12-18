const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const HISTORICAL_URL = 'https://archive-api.open-meteo.com/v1/archive';

const CACHE_TTL_MS = Number(process.env.WEATHER_CACHE_TTL_SECONDS || 300) * 1000;
const REQUEST_TIMEOUT_MS = Number(process.env.OPEN_METEO_TIMEOUT_MS || 12000);

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs = CACHE_TTL_MS): void {
  if (memoryCache.size > 200) {
    const firstKey = memoryCache.keys().next().value;
    if (firstKey) memoryCache.delete(firstKey);
  }
  memoryCache.set(key, { expiresAt: Date.now() + ttlMs, data });
}

async function fetchJsonWithTimeout<T>(url: string, headers?: Record<string, string>): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, headers });
    if (!res.ok) {
      throw new Error(`Upstream weather service returned HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

export interface ServerCityLocation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  countryCode?: string;
  admin1?: string;
  timezone?: string;
}

export async function geocodeCity(query: string): Promise<ServerCityLocation[]> {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < 2) return [];

  const cacheKey = `geo:${normalized}`;
  const cached = getCached<ServerCityLocation[]>(cacheKey);
  if (cached) return cached;

  const url = `${GEOCODING_URL}?name=${encodeURIComponent(query.trim())}&count=8&language=en&format=json`;
  const data = await fetchJsonWithTimeout<{
    results?: Array<{
      name: string;
      latitude: number;
      longitude: number;
      country?: string;
      country_code?: string;
      admin1?: string;
      timezone?: string;
    }>;
  }>(url);

  const mapped = (data.results ?? []).map((item) => ({
    id: `${item.latitude.toFixed(4)},${item.longitude.toFixed(4)}`,
    name: item.name,
    latitude: item.latitude,
    longitude: item.longitude,
    country: item.country,
    countryCode: item.country_code,
    admin1: item.admin1,
    timezone: item.timezone,
  }));

  setCached(cacheKey, mapped, 15 * 60 * 1000);
  return mapped;
}

export async function reverseGeocodeServer(lat: number, lon: number): Promise<ServerCityLocation> {
  const cacheKey = `rev:${lat.toFixed(3)},${lon.toFixed(3)}`;
  const cached = getCached<ServerCityLocation>(cacheKey);
  if (cached) return cached;

  const fallback: ServerCityLocation = {
    id: `${lat.toFixed(4)},${lon.toFixed(4)}`,
    name: 'Current Location',
    latitude: lat,
    longitude: lon,
    admin1: `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
  };

  try {
    const data = await fetchJsonWithTimeout<{
      address?: {
        city?: string;
        town?: string;
        village?: string;
        municipality?: string;
        county?: string;
        state?: string;
        country?: string;
        country_code?: string;
      };
    }>(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=10`, {
      'User-Agent': 'SkyCastWeatherAI/1.0',
      Accept: 'application/json',
    });

    const addr = data.address;
    if (!addr) return fallback;

    const result: ServerCityLocation = {
      id: `${lat.toFixed(4)},${lon.toFixed(4)}`,
      name: addr.city || addr.town || addr.village || addr.municipality || addr.county || 'Current Location',
      latitude: lat,
      longitude: lon,
      admin1: addr.state,
      country: addr.country,
      countryCode: addr.country_code?.toUpperCase(),
    };
    setCached(cacheKey, result, 30 * 60 * 1000);
    return result;
  } catch {
    return fallback;
  }
}

export interface OpenMeteoRawForecast {
  latitude: number;
  longitude: number;
  elevation: number;
  utc_offset_seconds: number;
  timezone: string;
  timezone_abbreviation: string;
  current: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    is_day: number;
    precipitation: number;
    rain: number;
    showers: number;
    snowfall: number;
    weather_code: number;
    cloud_cover: number;
    pressure_msl: number;
    surface_pressure: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
    wind_gusts_10m: number;
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
    relative_humidity_2m: number[];
    apparent_temperature: number[];
    precipitation_probability: number[];
    precipitation: number[];
    rain: number[];
    weather_code: number[];
    pressure_msl: number[];
    visibility: number[];
    wind_speed_10m: number[];
    wind_direction_10m: number[];
    uv_index: number[];
    cloud_cover: number[];
    shortwave_radiation: number[];
    is_day: number[];
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    apparent_temperature_max: number[];
    apparent_temperature_min: number[];
    sunrise: string[];
    sunset: string[];
    uv_index_max: number[];
    precipitation_sum: number[];
    rain_sum: number[];
    precipitation_probability_max: number[];
    wind_speed_10m_max: number[];
    wind_gusts_10m_max: number[];
    wind_direction_10m_dominant: number[];
  };
}

export async function fetchOpenMeteoForecast(
  lat: number,
  lon: number,
  days = 14,
  forceRefresh = false
): Promise<OpenMeteoRawForecast> {
  const safeDays = Math.max(1, Math.min(16, days));
  const cacheKey = `forecast:${lat.toFixed(3)},${lon.toFixed(3)}:${safeDays}`;
  if (!forceRefresh) {
    const cached = getCached<OpenMeteoRawForecast>(cacheKey);
    if (cached) return cached;
  }

  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'is_day',
      'precipitation',
      'rain',
      'showers',
      'snowfall',
      'weather_code',
      'cloud_cover',
      'pressure_msl',
      'surface_pressure',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
    ].join(','),
    hourly: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'precipitation_probability',
      'precipitation',
      'rain',
      'weather_code',
      'pressure_msl',
      'visibility',
      'wind_speed_10m',
      'wind_direction_10m',
      'uv_index',
      'cloud_cover',
      'shortwave_radiation',
      'is_day',
    ].join(','),
    daily: [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'apparent_temperature_max',
      'apparent_temperature_min',
      'sunrise',
      'sunset',
      'uv_index_max',
      'precipitation_sum',
      'rain_sum',
      'precipitation_probability_max',
      'wind_speed_10m_max',
      'wind_gusts_10m_max',
      'wind_direction_10m_dominant',
    ].join(','),
    timezone: 'auto',
    forecast_days: String(safeDays),
  });

  const data = await fetchJsonWithTimeout<OpenMeteoRawForecast>(`${FORECAST_URL}?${params.toString()}`);
  setCached(cacheKey, data, CACHE_TTL_MS);
  return data;
}

export async function fetchOpenMeteoBatchForecast(
  coords: Array<{ latitude: number; longitude: number }>
): Promise<OpenMeteoRawForecast[]> {
  if (coords.length === 0) return [];
  const cacheKey = `batch:${coords.map((c) => `${c.latitude.toFixed(2)},${c.longitude.toFixed(2)}`).join('|')}`;
  const cached = getCached<OpenMeteoRawForecast[]>(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    latitude: coords.map((c) => c.latitude).join(','),
    longitude: coords.map((c) => c.longitude).join(','),
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'is_day',
      'precipitation',
      'rain',
      'snowfall',
      'weather_code',
      'cloud_cover',
      'pressure_msl',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
    ].join(','),
    daily: [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'precipitation_probability_max',
      'uv_index_max',
    ].join(','),
    timezone: 'auto',
    forecast_days: '7',
  });

  const raw = await fetchJsonWithTimeout<OpenMeteoRawForecast | OpenMeteoRawForecast[]>(
    `${FORECAST_URL}?${params.toString()}`
  );
  const result = Array.isArray(raw) ? raw : [raw];
  setCached(cacheKey, result, CACHE_TTL_MS);
  return result;
}

export interface HistoricalHourlyObservation {
  time: string;
  temperature: number | null;
  humidity: number | null;
  pressure: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  precipitation: number | null;
  cloudCover: number | null;
  solarRadiation: number | null;
}

export async function fetchHistoricalWeather(
  lat: number,
  lon: number,
  daysBack = 90
): Promise<{
  timezone: string;
  startDate: string;
  endDate: string;
  observations: HistoricalHourlyObservation[];
}> {
  const safeDays = Math.max(14, Math.min(365, daysBack));
  // Open-Meteo historical archive lags ~3-5 days behind real-time
  const endDt = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000);
  const startDt = new Date(endDt.getTime() - safeDays * 24 * 60 * 60 * 1000);

  const startDate = startDt.toISOString().slice(0, 10);
  const endDate = endDt.toISOString().slice(0, 10);

  const cacheKey = `hist:${lat.toFixed(3)},${lon.toFixed(3)}:${startDate}:${endDate}`;
  const cached = getCached<{
    timezone: string;
    startDate: string;
    endDate: string;
    observations: HistoricalHourlyObservation[];
  }>(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    start_date: startDate,
    end_date: endDate,
    hourly: [
      'temperature_2m',
      'relative_humidity_2m',
      'pressure_msl',
      'wind_speed_10m',
      'wind_direction_10m',
      'precipitation',
      'cloud_cover',
      'shortwave_radiation',
    ].join(','),
    timezone: 'auto',
  });

  const raw = await fetchJsonWithTimeout<{
    timezone: string;
    hourly: {
      time: string[];
      temperature_2m: Array<number | null>;
      relative_humidity_2m: Array<number | null>;
      pressure_msl: Array<number | null>;
      wind_speed_10m: Array<number | null>;
      wind_direction_10m: Array<number | null>;
      precipitation: Array<number | null>;
      cloud_cover: Array<number | null>;
      shortwave_radiation: Array<number | null>;
    };
  }>(`${HISTORICAL_URL}?${params.toString()}`);

  const observations: HistoricalHourlyObservation[] = raw.hourly.time.map((t, i) => ({
    time: t,
    temperature: raw.hourly.temperature_2m[i],
    humidity: raw.hourly.relative_humidity_2m[i],
    pressure: raw.hourly.pressure_msl[i],
    windSpeed: raw.hourly.wind_speed_10m[i],
    windDirection: raw.hourly.wind_direction_10m[i],
    precipitation: raw.hourly.precipitation[i],
    cloudCover: raw.hourly.cloud_cover[i],
    solarRadiation: raw.hourly.shortwave_radiation[i],
  }));

  const payload = {
    timezone: raw.timezone,
    startDate,
    endDate,
    observations,
  };
  setCached(cacheKey, payload, 30 * 60 * 1000);
  return payload;
}

export interface ServerWeatherAlert {
  id: string;
  type: 'heavy_rain' | 'thunderstorm' | 'heatwave' | 'strong_wind' | 'extreme_cold' | 'official_advisory';
  severity: 'advisory' | 'watch' | 'warning';
  title: string;
  description: string;
  source: 'Application-Generated Advisory' | 'National Weather Service (Official)';
  metricValue?: string;
  timeframe?: string;
}

export async function fetchWeatherAlertsServer(
  lat: number,
  lon: number,
  forecast: OpenMeteoRawForecast
): Promise<ServerWeatherAlert[]> {
  const alerts: ServerWeatherAlert[] = [];

  // 1. Official NWS alerts for US coordinates
  const isUsRange = lat >= 18 && lat <= 72 && lon >= -170 && lon <= -65;
  if (isUsRange) {
    try {
      const nws = await fetchJsonWithTimeout<{
        features?: Array<{
          id: string;
          properties?: {
            event?: string;
            severity?: string;
            headline?: string;
            description?: string;
            ends?: string;
          };
        }>;
      }>(`https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`, {
        Accept: 'application/geo+json',
        'User-Agent': 'SkyCastWeatherAI/1.0',
      });

      for (const f of (nws.features ?? []).slice(0, 4)) {
        const p = f.properties || {};
        const sevRaw = (p.severity || '').toLowerCase();
        alerts.push({
          id: f.id || `nws-${p.event || 'alert'}`,
          type: 'official_advisory',
          severity:
            sevRaw === 'extreme' || sevRaw === 'severe'
              ? 'warning'
              : sevRaw === 'moderate'
                ? 'watch'
                : 'advisory',
          title: p.event || 'Official Weather Advisory',
          description: p.headline || p.description?.slice(0, 220) || 'Official meteorological advisory active.',
          source: 'National Weather Service (Official)',
          timeframe: p.ends
            ? `Until ${new Date(p.ends).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
            : 'Active',
        });
      }
    } catch {
      // Non-US or NWS temporarily unavailable; never fabricate official warnings
    }
  }

  // 2. Threshold-based application-generated advisories from real forecast observations
  const currentHourPrefix = forecast.current.time.slice(0, 13);
  let startIdx = forecast.hourly.time.findIndex((t) => t.startsWith(currentHourPrefix));
  if (startIdx < 0) startIdx = 0;

  const next24Codes = forecast.hourly.weather_code.slice(startIdx, startIdx + 24);
  const next24Precip = forecast.hourly.precipitation.slice(startIdx, startIdx + 24);
  const next24Wind = forecast.hourly.wind_speed_10m.slice(startIdx, startIdx + 24);
  const next24Times = forecast.hourly.time.slice(startIdx, startIdx + 24);

  const stormIdx = next24Codes.findIndex((c) => c >= 95);
  if (forecast.current.weather_code >= 95 || stormIdx >= 0) {
    alerts.push({
      id: 'app-adv-thunderstorm',
      type: 'thunderstorm',
      severity: forecast.current.weather_code >= 96 ? 'warning' : 'watch',
      title: 'Thunderstorm Risk Advisory',
      description:
        forecast.current.weather_code >= 95
          ? 'Live observations show thunderstorm activity in this region. Stay indoors and avoid exposed high ground.'
          : `Forecast data indicates thunderstorm conditions around ${next24Times[stormIdx]?.slice(11, 16) || 'upcoming hours'}.`,
      source: 'Application-Generated Advisory',
      timeframe: forecast.current.weather_code >= 95 ? 'Active now' : 'Next 24h',
    });
  }

  const peakRain = Math.max(forecast.current.precipitation, ...next24Precip);
  const maxDailyRain = Math.max(...forecast.daily.precipitation_sum.slice(0, 3));
  if (peakRain >= 8 || maxDailyRain >= 35) {
    alerts.push({
      id: 'app-adv-heavy-rain',
      type: 'heavy_rain',
      severity: peakRain >= 15 || maxDailyRain >= 55 ? 'warning' : 'advisory',
      title: 'Heavy Rainfall Advisory',
      description: `Projected precipitation reaches ${peakRain.toFixed(1)} mm/h (3-day daily peak ${maxDailyRain.toFixed(1)} mm). Watch for localized water accumulation.`,
      source: 'Application-Generated Advisory',
      metricValue: `${Math.max(peakRain, maxDailyRain).toFixed(1)} mm`,
      timeframe: 'Next 72h',
    });
  }

  const peakWind = Math.max(
    forecast.current.wind_gusts_10m,
    ...next24Wind,
    ...forecast.daily.wind_gusts_10m_max.slice(0, 3)
  );
  if (forecast.current.wind_speed_10m >= 42 || peakWind >= 60) {
    alerts.push({
      id: 'app-adv-strong-wind',
      type: 'strong_wind',
      severity: peakWind >= 80 ? 'warning' : 'advisory',
      title: 'Strong Wind & Gust Advisory',
      description: `Wind speeds or gusts projected up to ${Math.round(peakWind)} km/h. Secure loose outdoor equipment.`,
      source: 'Application-Generated Advisory',
      metricValue: `${Math.round(peakWind)} km/h`,
      timeframe: 'Next 72h',
    });
  }

  const peakHeat = Math.max(forecast.current.temperature_2m, ...forecast.daily.temperature_2m_max.slice(0, 3));
  if (peakHeat >= 36) {
    alerts.push({
      id: 'app-adv-heatwave',
      type: 'heatwave',
      severity: peakHeat >= 40 ? 'warning' : 'advisory',
      title: 'Heatwave & Extreme Heat Advisory',
      description: `Highs reaching ${Math.round(peakHeat)}°C (${Math.round((peakHeat * 9) / 5 + 32)}°F). Maintain hydration and limit midday outdoor exposure.`,
      source: 'Application-Generated Advisory',
      metricValue: `${Math.round(peakHeat)}°C`,
      timeframe: 'Next 72h',
    });
  }

  const minCold = Math.min(forecast.current.temperature_2m, ...forecast.daily.temperature_2m_min.slice(0, 3));
  if (minCold <= -12) {
    alerts.push({
      id: 'app-adv-extreme-cold',
      type: 'extreme_cold',
      severity: minCold <= -20 ? 'warning' : 'advisory',
      title: 'Extreme Cold Temperature Advisory',
      description: `Temperatures dropping to ${Math.round(minCold)}°C (${Math.round((minCold * 9) / 5 + 32)}°F). Protect sensitive plumbing and wear insulated layers.`,
      source: 'Application-Generated Advisory',
      metricValue: `${Math.round(minCold)}°C`,
      timeframe: 'Next 72h',
    });
  }

  return alerts;
}
