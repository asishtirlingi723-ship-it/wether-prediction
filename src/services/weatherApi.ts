import axios from 'axios';
import {
  BatchCitySnapshot,
  CityLocation,
  DailyForecastPoint,
  HourlyForecastPoint,
  MlModelSummary,
  MlPredictionResponse,
  WeatherAlert,
  WeatherData,
} from '../types/weather';
import { formatDayName, formatHourLabel } from '../utils/weatherCodes';

const api = axios.create({
  baseURL: '/api',
  timeout: 25000,
});

interface OpenMeteoForecastPayload {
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

function getAxiosErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const serverMsg = (err.response?.data as { error?: string } | undefined)?.error;
    return serverMsg || err.message || fallback;
  }
  return (err as Error)?.message || fallback;
}

export async function searchCities(query: string, signal?: AbortSignal): Promise<CityLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  try {
    const { data } = await api.get<{ results: CityLocation[] }>('/weather/geocode', {
      params: { q: trimmed },
      signal,
    });
    return data.results ?? [];
  } catch (err) {
    if (axios.isCancel(err)) throw err;
    throw new Error(getAxiosErrorMessage(err, 'City search failed.'));
  }
}

export async function reverseGeocode(lat: number, lon: number): Promise<CityLocation> {
  const { data } = await api.get<{ location: CityLocation }>('/weather/geocode', {
    params: { lat, lon },
  });
  return data.location;
}

export async function fetchWeatherForecast(
  location: CityLocation,
  forceRefresh = false
): Promise<WeatherData> {
  try {
    const { data } = await api.get<{
      forecast: OpenMeteoForecastPayload;
      alerts: WeatherAlert[];
      lastUpdatedIso: string;
    }>('/weather/current', {
      params: {
        lat: location.latitude,
        lon: location.longitude,
        refresh: forceRefresh ? 'true' : 'false',
      },
    });

    const raw = data.forecast;
    const currentHourPrefix = raw.current.time.slice(0, 13);
    let currentHourIdx = raw.hourly.time.findIndex((t) => t.startsWith(currentHourPrefix));
    if (currentHourIdx < 0) currentHourIdx = 0;

    const currentVisibilityKm = (raw.hourly.visibility?.[currentHourIdx] ?? 10000) / 1000;
    const currentUvIndex = raw.hourly.uv_index?.[currentHourIdx] ?? 0;

    const current: WeatherData['current'] = {
      time: raw.current.time,
      temperature: raw.current.temperature_2m,
      apparentTemperature: raw.current.apparent_temperature,
      humidity: raw.current.relative_humidity_2m,
      isDay: raw.current.is_day === 1,
      precipitation: raw.current.precipitation,
      rain: raw.current.rain,
      snowfall: raw.current.snowfall,
      weatherCode: raw.current.weather_code,
      cloudCover: raw.current.cloud_cover,
      pressureMsl: raw.current.pressure_msl,
      windSpeed: raw.current.wind_speed_10m,
      windDirection: raw.current.wind_direction_10m,
      windGusts: raw.current.wind_gusts_10m,
      visibilityKm: currentVisibilityKm,
      uvIndex: currentUvIndex,
    };

    const hourlyAll: HourlyForecastPoint[] = raw.hourly.time.map((timeStr, idx) => ({
      time: timeStr,
      hourLabel: idx === currentHourIdx ? 'Now' : formatHourLabel(timeStr),
      fullTimeLabel: timeStr.replace('T', ' '),
      temperature: raw.hourly.temperature_2m[idx],
      apparentTemperature: raw.hourly.apparent_temperature[idx],
      humidity: raw.hourly.relative_humidity_2m[idx],
      precipitationProbability: raw.hourly.precipitation_probability[idx] ?? 0,
      precipitation: raw.hourly.precipitation[idx] ?? 0,
      weatherCode: raw.hourly.weather_code[idx],
      pressureMsl: raw.hourly.pressure_msl[idx],
      visibilityKm: (raw.hourly.visibility[idx] ?? 10000) / 1000,
      windSpeed: raw.hourly.wind_speed_10m[idx],
      windDirection: raw.hourly.wind_direction_10m[idx],
      uvIndex: raw.hourly.uv_index[idx] ?? 0,
      isDay: raw.hourly.is_day[idx] === 1,
    }));

    const hourlyNext24 = hourlyAll.slice(currentHourIdx, currentHourIdx + 24);

    const daily14: DailyForecastPoint[] = raw.daily.time.map((dateStr, idx) => {
      const { dayName, shortDate } = formatDayName(dateStr, idx);
      return {
        date: dateStr,
        dayName,
        shortDate,
        weatherCode: raw.daily.weather_code[idx],
        temperatureMax: raw.daily.temperature_2m_max[idx],
        temperatureMin: raw.daily.temperature_2m_min[idx],
        apparentTemperatureMax: raw.daily.apparent_temperature_max[idx],
        apparentTemperatureMin: raw.daily.apparent_temperature_min[idx],
        sunrise: raw.daily.sunrise[idx],
        sunset: raw.daily.sunset[idx],
        uvIndexMax: raw.daily.uv_index_max[idx] ?? 0,
        precipitationSum: raw.daily.precipitation_sum[idx] ?? 0,
        rainSum: raw.daily.rain_sum[idx] ?? 0,
        precipitationProbabilityMax: raw.daily.precipitation_probability_max[idx] ?? 0,
        windSpeedMax: raw.daily.wind_speed_10m_max[idx] ?? 0,
        windGustsMax: raw.daily.wind_gusts_10m_max[idx] ?? 0,
        windDirectionDominant: raw.daily.wind_direction_10m_dominant[idx] ?? 0,
      };
    });

    return {
      location: {
        ...location,
        timezone: raw.timezone,
      },
      timezone: raw.timezone,
      timezoneAbbreviation: raw.timezone_abbreviation,
      utcOffsetSeconds: raw.utc_offset_seconds,
      elevation: raw.elevation,
      current,
      hourlyNext24,
      hourlyAll,
      daily14,
      extendedSupportedDays: daily14.length,
      alerts: data.alerts ?? [],
      lastUpdatedIso: data.lastUpdatedIso || new Date().toISOString(),
    };
  } catch (err) {
    throw new Error(getAxiosErrorMessage(err, 'Failed to load live weather forecast.'));
  }
}

export async function fetchBatchCitiesWeather(
  locations: CityLocation[]
): Promise<BatchCitySnapshot[]> {
  if (locations.length === 0) return [];
  const coords = locations.map((l) => `${l.latitude},${l.longitude}`).join(';');
  const { data } = await api.get<{ snapshots: OpenMeteoForecastPayload[] }>('/weather/compare', {
    params: { coords },
  });

  return locations.map((location, index) => {
    const r = data.snapshots[index] ?? data.snapshots[0];
    return {
      location: {
        ...location,
        timezone: r.timezone,
      },
      current: {
        time: r.current.time,
        temperature: r.current.temperature_2m,
        apparentTemperature: r.current.apparent_temperature,
        humidity: r.current.relative_humidity_2m,
        isDay: r.current.is_day === 1,
        precipitation: r.current.precipitation,
        rain: r.current.rain,
        snowfall: r.current.snowfall,
        weatherCode: r.current.weather_code,
        cloudCover: r.current.cloud_cover,
        pressureMsl: r.current.pressure_msl,
        windSpeed: r.current.wind_speed_10m,
        windDirection: r.current.wind_direction_10m,
        windGusts: r.current.wind_gusts_10m,
        visibilityKm: 10,
        uvIndex: r.daily.uv_index_max?.[0] ?? 0,
      },
      todayMax: r.daily.temperature_2m_max?.[0] ?? r.current.temperature_2m,
      todayMin: r.daily.temperature_2m_min?.[0] ?? r.current.temperature_2m,
      todayPrecipProb: r.daily.precipitation_probability_max?.[0] ?? 0,
      daily7: r.daily.time.map((dateStr, idx) => ({
        date: dateStr,
        dayName: formatDayName(dateStr, idx).dayName,
        tempMax: r.daily.temperature_2m_max[idx],
        tempMin: r.daily.temperature_2m_min[idx],
        precipProb: r.daily.precipitation_probability_max[idx] ?? 0,
        weatherCode: r.daily.weather_code[idx],
      })),
    };
  });
}

// --- ML Backend Endpoints ---
export async function fetchMlPredictions(
  location: CityLocation,
  autoTrain = true
): Promise<MlPredictionResponse> {
  try {
    const { data } = await api.post<MlPredictionResponse>('/ml/predict', {
      lat: location.latitude,
      lon: location.longitude,
      name: location.name,
      autoTrain,
    });
    return data;
  } catch (err) {
    throw new Error(getAxiosErrorMessage(err, 'Unable to generate ML weather prediction.'));
  }
}

export async function trainMlModels(
  location: CityLocation,
  daysBack = 90
): Promise<{ status: 'trained'; [key: string]: unknown } & MlModelSummary> {
  try {
    const { data } = await api.post('/ml/train', {
      lat: location.latitude,
      lon: location.longitude,
      name: location.name,
      daysBack,
    });
    return data;
  } catch (err) {
    throw new Error(getAxiosErrorMessage(err, 'Failed to train ML weather model.'));
  }
}

// --- SQLite Database Endpoints ---
export async function fetchFavorites(): Promise<CityLocation[]> {
  const { data } = await api.get<{ favorites: CityLocation[] }>('/favorites');
  return data.favorites ?? [];
}

export async function addFavoriteCity(city: CityLocation): Promise<CityLocation[]> {
  const { data } = await api.post<{ favorites: CityLocation[] }>('/favorites', city);
  return data.favorites ?? [];
}

export async function removeFavoriteCity(cityId: string): Promise<CityLocation[]> {
  const { data } = await api.delete<{ favorites: CityLocation[] }>(
    `/favorites/${encodeURIComponent(cityId)}`
  );
  return data.favorites ?? [];
}

export async function fetchSearchHistory(): Promise<CityLocation[]> {
  const { data } = await api.get<{ history: CityLocation[] }>('/history');
  return data.history ?? [];
}

export async function recordSearchHistory(city: CityLocation): Promise<CityLocation[]> {
  const { data } = await api.post<{ history: CityLocation[] }>('/history', city);
  return data.history ?? [];
}

export async function clearSearchHistoryApi(): Promise<void> {
  await api.delete('/history');
}

export async function fetchPreferences(): Promise<Record<string, unknown>> {
  const { data } = await api.get<{ preferences: Record<string, unknown> }>('/preferences');
  return data.preferences ?? {};
}

export async function savePreference(
  key: 'unit' | 'theme' | 'selectedCity' | 'compareCities',
  value: unknown
): Promise<void> {
  await api.post('/preferences', { key, value });
}
