import {
  BatchCitySnapshot,
  CityLocation,
  DailyForecastPoint,
  HourlyForecastPoint,
  WeatherAlert,
  WeatherData,
} from '../types/weather';
import { formatDayName, formatHourLabel } from '../utils/weatherCodes';

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

interface OpenMeteoGeocodingResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  country_code?: string;
  admin1?: string;
  timezone?: string;
}

interface OpenMeteoForecastResponse {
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

export async function searchCities(query: string, signal?: AbortSignal): Promise<CityLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = `${GEOCODING_URL}?name=${encodeURIComponent(trimmed)}&count=8&language=en&format=json`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`City search failed (${res.status}). Please try again.`);
  }

  const data = (await res.json()) as { results?: OpenMeteoGeocodingResult[] };
  if (!data.results || data.results.length === 0) {
    return [];
  }

  return data.results.map((item) => ({
    id: `${item.latitude.toFixed(4)},${item.longitude.toFixed(4)}`,
    name: item.name,
    latitude: item.latitude,
    longitude: item.longitude,
    country: item.country,
    countryCode: item.country_code,
    admin1: item.admin1,
    timezone: item.timezone,
  }));
}

export async function reverseGeocode(lat: number, lon: number): Promise<CityLocation> {
  const fallback: CityLocation = {
    id: `${lat.toFixed(4)},${lon.toFixed(4)}`,
    name: 'Current Location',
    latitude: lat,
    longitude: lon,
    admin1: `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`,
  };

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=10`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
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
    };
    const addr = data.address;
    if (!addr) return fallback;

    const cityName =
      addr.city || addr.town || addr.village || addr.municipality || addr.county || 'Current Location';

    return {
      id: `${lat.toFixed(4)},${lon.toFixed(4)}`,
      name: cityName,
      latitude: lat,
      longitude: lon,
      admin1: addr.state,
      country: addr.country,
      countryCode: addr.country_code?.toUpperCase(),
    };
  } catch {
    return fallback;
  }
}

function buildMeteorologicalAlerts(
  current: WeatherData['current'],
  hourlyNext24: HourlyForecastPoint[],
  daily14: DailyForecastPoint[]
): WeatherAlert[] {
  const alerts: WeatherAlert[] = [];

  // 1. Thunderstorm detection (WMO codes 95, 96, 99 in current or next 48h / next 2 days)
  const stormHours = hourlyNext24.filter((h) => h.weatherCode >= 95);
  const stormDay = daily14.slice(0, 3).find((d) => d.weatherCode >= 95);
  if (current.weatherCode >= 95 || stormHours.length > 0 || stormDay) {
    alerts.push({
      id: 'alert-thunderstorm',
      type: 'thunderstorm',
      severity: current.weatherCode >= 96 || stormHours.some((h) => h.weatherCode >= 96) ? 'warning' : 'watch',
      title:
        current.weatherCode >= 95
          ? 'Active Thunderstorm Warning'
          : 'Thunderstorm Risk in Forecast',
      description:
        current.weatherCode >= 95
          ? 'Convective thunderstorm activity is occurring in this area. Seek shelter indoors and monitor shifting wind gusts.'
          : `Atmospheric instability indicates thunderstorm conditions ${stormHours.length > 0 ? `within the next 24 hours (${stormHours[0].hourLabel})` : `on ${stormDay?.dayName} (${stormDay?.shortDate})`}.`,
      source: 'Live Forecast Threshold',
      timeframe: current.weatherCode >= 95 ? 'Active now' : stormHours[0]?.hourLabel || stormDay?.shortDate,
    });
  }

  // 2. Heavy Rainfall detection (>= 10 mm/hr or >= 35 mm daily sum in next 48h)
  const peakHourlyRain = hourlyNext24.reduce((max, h) => Math.max(max, h.precipitation), 0);
  const heavyRainDay = daily14.slice(0, 3).find((d) => d.precipitationSum >= 35);
  if (current.precipitation >= 8 || peakHourlyRain >= 8 || heavyRainDay) {
    const val = Math.max(current.precipitation, peakHourlyRain);
    alerts.push({
      id: 'alert-heavy-rain',
      type: 'heavy_rain',
      severity: val >= 15 || (heavyRainDay && heavyRainDay.precipitationSum >= 55) ? 'warning' : 'advisory',
      title: 'Heavy Rainfall Advisory',
      description: heavyRainDay
        ? `Significant rainfall accumulation projected (${heavyRainDay.precipitationSum.toFixed(1)} mm on ${heavyRainDay.dayName}), increasing localized runoff risk.`
        : `Intense precipitation rates up to ${val.toFixed(1)} mm/h expected in the next 24 hours.`,
      source: 'Live Forecast Threshold',
      metricValue: heavyRainDay ? `${heavyRainDay.precipitationSum.toFixed(1)} mm/day` : `${val.toFixed(1)} mm/h`,
      timeframe: heavyRainDay ? heavyRainDay.shortDate : 'Next 24h',
    });
  }

  // 3. Strong Wind detection (current gusts >= 55 km/h or forecast gusts >= 65 km/h)
  const peakGust24 = hourlyNext24.reduce((max, h) => Math.max(max, h.windSpeed), 0);
  const windDay = daily14.slice(0, 3).find((d) => d.windGustsMax >= 65 || d.windSpeedMax >= 45);
  if (current.windGusts >= 55 || current.windSpeed >= 42 || windDay || peakGust24 >= 45) {
    const maxGust = Math.max(current.windGusts, windDay?.windGustsMax ?? 0);
    alerts.push({
      id: 'alert-strong-wind',
      type: 'strong_wind',
      severity: maxGust >= 80 ? 'warning' : 'advisory',
      title: 'Strong Wind & Gust Advisory',
      description: `High sustained winds or gusts reaching ${Math.round(Math.max(maxGust, peakGust24))} km/h expected. Secure loose outdoor objects and use caution when driving high-profile vehicles.`,
      source: 'Live Forecast Threshold',
      metricValue: `${Math.round(Math.max(maxGust, peakGust24))} km/h`,
      timeframe: current.windGusts >= 55 ? 'Active now' : windDay?.shortDate || 'Next 24h',
    });
  }

  // 4. Heatwave / Extreme Heat (>= 36°C max or >= 39°C apparent temp in next 72h)
  const hotDay = daily14.slice(0, 3).find((d) => d.temperatureMax >= 36 || d.apparentTemperatureMax >= 39);
  if (current.temperature >= 36 || current.apparentTemperature >= 39 || hotDay) {
    const peakTemp = Math.max(current.temperature, hotDay?.temperatureMax ?? -100);
    alerts.push({
      id: 'alert-heatwave',
      type: 'heatwave',
      severity: peakTemp >= 40 ? 'warning' : 'advisory',
      title: 'Extreme Heat & Heatwave Advisory',
      description: `Temperatures peaking near ${Math.round(peakTemp)}°C (${Math.round((peakTemp * 9) / 5 + 32)}°F). Stay hydrated and limit strenuous outdoor activity during midday peak UV hours.`,
      source: 'Live Forecast Threshold',
      metricValue: `${Math.round(peakTemp)}°C`,
      timeframe: hotDay ? hotDay.shortDate : 'Active now',
    });
  }

  // 5. Extreme Cold (<= -12°C min or <= -18°C apparent temp in next 72h)
  const coldDay = daily14.slice(0, 3).find((d) => d.temperatureMin <= -12 || d.apparentTemperatureMin <= -18);
  if (current.temperature <= -12 || current.apparentTemperature <= -18 || coldDay) {
    const minTemp = Math.min(current.temperature, coldDay?.temperatureMin ?? 100);
    alerts.push({
      id: 'alert-extreme-cold',
      type: 'extreme_cold',
      severity: minTemp <= -20 ? 'warning' : 'advisory',
      title: 'Extreme Cold Weather Warning',
      description: `Sub-freezing temperatures dropping to ${Math.round(minTemp)}°C (${Math.round((minTemp * 9) / 5 + 32)}°F). Protect exposed pipes and dress in insulated layers.`,
      source: 'Live Forecast Threshold',
      metricValue: `${Math.round(minTemp)}°C`,
      timeframe: coldDay ? coldDay.shortDate : 'Active now',
    });
  }

  return alerts;
}

async function fetchNwsOfficialAlerts(lat: number, lon: number): Promise<WeatherAlert[]> {
  // NWS API covers United States coordinates cleanly and returns active official warnings
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`,
      {
        signal: controller.signal,
        headers: {
          Accept: 'application/geo+json',
        },
      }
    );
    clearTimeout(timeout);
    if (!res.ok) return [];

    const json = (await res.json()) as {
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
    };

    if (!json.features || json.features.length === 0) return [];

    return json.features.slice(0, 4).map((f) => {
      const p = f.properties || {};
      const sevRaw = (p.severity || '').toLowerCase();
      const severity =
        sevRaw === 'extreme' || sevRaw === 'severe'
          ? 'warning'
          : sevRaw === 'moderate'
            ? 'watch'
            : 'advisory';

      return {
        id: f.id || `nws-${p.event || 'alert'}`,
        type: 'official_advisory',
        severity,
        title: p.event || 'Weather Advisory',
        description: p.headline || p.description?.slice(0, 220) || 'Official meteorological advisory active.',
        source: 'National Weather Service',
        timeframe: p.ends ? `Until ${new Date(p.ends).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Active',
      };
    });
  } catch {
    return [];
  }
}

export async function fetchWeatherForecast(location: CityLocation): Promise<WeatherData> {
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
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
    forecast_days: '14',
  });

  const res = await fetch(`${FORECAST_URL}?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Weather API returned status ${res.status}. Please try again shortly.`);
  }

  const raw = (await res.json()) as OpenMeteoForecastResponse;

  // Match current hour in hourly arrays for visibility & UV index
  const currentHourPrefix = raw.current.time.slice(0, 13); // "YYYY-MM-DDTHH"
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

  // Fetch official NWS alerts if US, plus live threshold advisories
  const isUsLikely =
    location.countryCode === 'US' ||
    (location.latitude >= 18 &&
      location.latitude <= 72 &&
      location.longitude >= -170 &&
      location.longitude <= -65);

  const [nwsAlerts, thresholdAlerts] = await Promise.all([
    isUsLikely ? fetchNwsOfficialAlerts(location.latitude, location.longitude) : Promise.resolve([]),
    Promise.resolve(buildMeteorologicalAlerts(current, hourlyNext24, daily14)),
  ]);

  const combinedAlerts = [...nwsAlerts, ...thresholdAlerts];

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
    alerts: combinedAlerts,
    lastUpdatedIso: new Date().toISOString(),
  };
}

export async function fetchBatchCitiesWeather(locations: CityLocation[]): Promise<BatchCitySnapshot[]> {
  if (locations.length === 0) return [];

  const params = new URLSearchParams({
    latitude: locations.map((l) => l.latitude).join(','),
    longitude: locations.map((l) => l.longitude).join(','),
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

  const res = await fetch(`${FORECAST_URL}?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch city snapshots (${res.status}).`);
  }

  const rawData = await res.json();
  const responses: OpenMeteoForecastResponse[] = Array.isArray(rawData) ? rawData : [rawData];

  return locations.map((location, index) => {
    const r = responses[index] ?? responses[0];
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
