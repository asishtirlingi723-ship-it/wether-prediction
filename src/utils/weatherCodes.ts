import { TemperatureUnit } from '../types/weather';

export type WeatherCategory =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'showers'
  | 'thunderstorm';

export interface WmoDescription {
  label: string;
  shortLabel: string;
  category: WeatherCategory;
}

export function describeWmoCode(code: number): WmoDescription {
  switch (code) {
    case 0:
      return { label: 'Clear Sky', shortLabel: 'Clear', category: 'clear' };
    case 1:
      return { label: 'Mainly Clear', shortLabel: 'Mostly Clear', category: 'partly_cloudy' };
    case 2:
      return { label: 'Partly Cloudy', shortLabel: 'Partly Cloudy', category: 'partly_cloudy' };
    case 3:
      return { label: 'Overcast', shortLabel: 'Overcast', category: 'cloudy' };
    case 45:
      return { label: 'Fog', shortLabel: 'Fog', category: 'fog' };
    case 48:
      return { label: 'Depositing Rime Fog', shortLabel: 'Rime Fog', category: 'fog' };
    case 51:
      return { label: 'Light Drizzle', shortLabel: 'Lt. Drizzle', category: 'drizzle' };
    case 53:
      return { label: 'Moderate Drizzle', shortLabel: 'Drizzle', category: 'drizzle' };
    case 55:
      return { label: 'Dense Drizzle', shortLabel: 'Dense Drizzle', category: 'drizzle' };
    case 56:
    case 57:
      return { label: 'Freezing Drizzle', shortLabel: 'Frz. Drizzle', category: 'drizzle' };
    case 61:
      return { label: 'Slight Rain', shortLabel: 'Light Rain', category: 'rain' };
    case 63:
      return { label: 'Moderate Rain', shortLabel: 'Rain', category: 'rain' };
    case 65:
      return { label: 'Heavy Rain', shortLabel: 'Heavy Rain', category: 'rain' };
    case 66:
    case 67:
      return { label: 'Freezing Rain', shortLabel: 'Frz. Rain', category: 'rain' };
    case 71:
      return { label: 'Slight Snowfall', shortLabel: 'Light Snow', category: 'snow' };
    case 73:
      return { label: 'Moderate Snowfall', shortLabel: 'Snow', category: 'snow' };
    case 75:
      return { label: 'Heavy Snowfall', shortLabel: 'Heavy Snow', category: 'snow' };
    case 77:
      return { label: 'Snow Grains', shortLabel: 'Snow Grains', category: 'snow' };
    case 80:
      return { label: 'Slight Rain Showers', shortLabel: 'Showers', category: 'showers' };
    case 81:
      return { label: 'Moderate Rain Showers', shortLabel: 'Showers', category: 'showers' };
    case 82:
      return { label: 'Violent Rain Showers', shortLabel: 'Heavy Showers', category: 'showers' };
    case 85:
    case 86:
      return { label: 'Snow Showers', shortLabel: 'Snow Showers', category: 'snow' };
    case 95:
      return { label: 'Thunderstorm', shortLabel: 'Thunderstorm', category: 'thunderstorm' };
    case 96:
    case 99:
      return { label: 'Thunderstorm with Hail', shortLabel: 'Storm & Hail', category: 'thunderstorm' };
    default:
      return { label: 'Variable Conditions', shortLabel: 'Variable', category: 'partly_cloudy' };
  }
}

export function convertTemp(celsius: number, unit: TemperatureUnit): number {
  if (unit === 'F') {
    return (celsius * 9) / 5 + 32;
  }
  return celsius;
}

export function formatTemp(celsius: number, unit: TemperatureUnit, decimals = 0): string {
  const val = convertTemp(celsius, unit);
  return `${val.toFixed(decimals)}°${unit}`;
}

export function formatTempNumber(celsius: number, unit: TemperatureUnit): number {
  return Math.round(convertTemp(celsius, unit));
}

export function formatWindSpeed(kmh: number, unit: TemperatureUnit): string {
  if (unit === 'F') {
    return `${Math.round(kmh * 0.621371)} mph`;
  }
  return `${Math.round(kmh)} km/h`;
}

export function convertWindSpeed(kmh: number, unit: TemperatureUnit): number {
  if (unit === 'F') {
    return Math.round(kmh * 0.621371);
  }
  return Math.round(kmh);
}

export function formatVisibility(km: number, unit: TemperatureUnit): string {
  if (unit === 'F') {
    return `${(km * 0.621371).toFixed(1)} mi`;
  }
  return `${km.toFixed(1)} km`;
}

export function getWindCompassDirection(degrees: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const idx = Math.round(((degrees % 360) + 360) % 360 / 22.5) % 16;
  return dirs[idx];
}

export function getUvCategory(uv: number): { label: string; colorClass: string } {
  if (uv < 3) {
    return { label: 'Low', colorClass: 'text-emerald-600 dark:text-emerald-400' };
  }
  if (uv < 6) {
    return { label: 'Moderate', colorClass: 'text-amber-600 dark:text-amber-400' };
  }
  if (uv < 8) {
    return { label: 'High', colorClass: 'text-orange-600 dark:text-orange-400' };
  }
  if (uv < 11) {
    return { label: 'Very High', colorClass: 'text-rose-600 dark:text-rose-400' };
  }
  return { label: 'Extreme', colorClass: 'text-purple-600 dark:text-purple-400' };
}

export function formatSunTime(isoLocalString: string): string {
  // Open-Meteo returns sunrise/sunset in location's local time e.g. "2026-12-17T07:14"
  const timePart = isoLocalString.split('T')[1];
  if (!timePart) return isoLocalString;
  const [hhStr, mmStr] = timePart.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return timePart;
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}:${String(mm).padStart(2, '0')} ${suffix}`;
}

export function formatHourLabel(isoLocalString: string): string {
  const timePart = isoLocalString.split('T')[1];
  if (!timePart) return isoLocalString;
  const hh = Number(timePart.split(':')[0]);
  if (Number.isNaN(hh)) return timePart;
  if (hh === 0) return '12 AM';
  if (hh === 12) return '12 PM';
  return hh > 12 ? `${hh - 12} PM` : `${hh} AM`;
}

export function formatDayName(dateStr: string, index: number): { dayName: string; shortDate: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const shortDate = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);

  if (index === 0) {
    return { dayName: 'Today', shortDate };
  }
  if (index === 1) {
    return { dayName: 'Tomorrow', shortDate };
  }
  const dayName = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(dt);
  return { dayName, shortDate };
}

export function formatLocationLocalClock(timezone: string, now: Date = new Date()): { dateStr: string; timeStr: string } {
  try {
    const dateStr = new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: timezone,
    }).format(now);
    const timeStr = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone: timezone,
    }).format(now);
    return { dateStr, timeStr };
  } catch {
    return {
      dateStr: now.toDateString(),
      timeStr: now.toLocaleTimeString(),
    };
  }
}
