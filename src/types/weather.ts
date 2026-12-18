export type TemperatureUnit = 'C' | 'F';
export type ThemeMode = 'light' | 'dark';

export interface CityLocation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  countryCode?: string;
  admin1?: string;
  timezone?: string;
}

export interface CurrentWeather {
  time: string;
  temperature: number; // °C
  apparentTemperature: number; // °C
  humidity: number; // %
  isDay: boolean;
  precipitation: number; // mm
  rain: number; // mm
  snowfall: number; // cm
  weatherCode: number;
  cloudCover: number; // %
  pressureMsl: number; // hPa
  windSpeed: number; // km/h
  windDirection: number; // degrees
  windGusts: number; // km/h
  visibilityKm: number; // km (from current hour)
  uvIndex: number; // (from current hour)
}

export interface HourlyForecastPoint {
  time: string;
  hourLabel: string;
  fullTimeLabel: string;
  temperature: number; // °C
  apparentTemperature: number; // °C
  humidity: number; // %
  precipitationProbability: number; // %
  precipitation: number; // mm
  weatherCode: number;
  pressureMsl: number; // hPa
  visibilityKm: number; // km
  windSpeed: number; // km/h
  windDirection: number; // degrees
  uvIndex: number;
  isDay: boolean;
}

export interface DailyForecastPoint {
  date: string;
  dayName: string;
  shortDate: string;
  weatherCode: number;
  temperatureMax: number; // °C
  temperatureMin: number; // °C
  apparentTemperatureMax: number; // °C
  apparentTemperatureMin: number; // °C
  sunrise: string;
  sunset: string;
  uvIndexMax: number;
  precipitationSum: number; // mm
  rainSum: number; // mm
  precipitationProbabilityMax: number; // %
  windSpeedMax: number; // km/h
  windGustsMax: number; // km/h
  windDirectionDominant: number; // degrees
}

export type WeatherAlertType =
  | 'heavy_rain'
  | 'thunderstorm'
  | 'heatwave'
  | 'strong_wind'
  | 'extreme_cold'
  | 'official_advisory';

export type WeatherAlertSeverity = 'advisory' | 'watch' | 'warning';

export interface WeatherAlert {
  id: string;
  type: WeatherAlertType;
  severity: WeatherAlertSeverity;
  title: string;
  description: string;
  source: 'Live Forecast Threshold' | 'National Weather Service';
  metricValue?: string;
  timeframe?: string;
}

export interface WeatherData {
  location: CityLocation;
  timezone: string;
  timezoneAbbreviation: string;
  utcOffsetSeconds: number;
  elevation: number;
  current: CurrentWeather;
  hourlyNext24: HourlyForecastPoint[];
  hourlyAll: HourlyForecastPoint[];
  daily14: DailyForecastPoint[];
  alerts: WeatherAlert[];
  lastUpdatedIso: string;
}

export interface BatchCitySnapshot {
  location: CityLocation;
  current: CurrentWeather;
  todayMax: number;
  todayMin: number;
  todayPrecipProb: number;
  daily7: {
    date: string;
    dayName: string;
    tempMax: number;
    tempMin: number;
    precipProb: number;
    weatherCode: number;
  }[];
}
