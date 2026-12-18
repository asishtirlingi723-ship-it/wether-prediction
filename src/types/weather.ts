export type TemperatureUnit = 'C' | 'F';
export type ThemeMode = 'light' | 'dark';

export interface CityLocation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  country?: string | null;
  countryCode?: string | null;
  admin1?: string | null;
  timezone?: string | null;
}

export interface CurrentWeather {
  time: string;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  isDay: boolean;
  precipitation: number;
  rain: number;
  snowfall: number;
  weatherCode: number;
  cloudCover: number;
  pressureMsl: number;
  windSpeed: number;
  windDirection: number;
  windGusts: number;
  visibilityKm: number;
  uvIndex: number;
}

export interface HourlyForecastPoint {
  time: string;
  hourLabel: string;
  fullTimeLabel: string;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  precipitationProbability: number;
  precipitation: number;
  weatherCode: number;
  pressureMsl: number;
  visibilityKm: number;
  windSpeed: number;
  windDirection: number;
  uvIndex: number;
  isDay: boolean;
}

export interface DailyForecastPoint {
  date: string;
  dayName: string;
  shortDate: string;
  weatherCode: number;
  temperatureMax: number;
  temperatureMin: number;
  apparentTemperatureMax: number;
  apparentTemperatureMin: number;
  sunrise: string;
  sunset: string;
  uvIndexMax: number;
  precipitationSum: number;
  rainSum: number;
  precipitationProbabilityMax: number;
  windSpeedMax: number;
  windGustsMax: number;
  windDirectionDominant: number;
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
  source: 'Application-Generated Advisory' | 'National Weather Service (Official)';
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
  extendedSupportedDays: number;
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

export interface RegressionMetrics {
  modelName: 'Linear Regression' | 'Random Forest' | 'Gradient Boosting';
  mae: number;
  rmse: number;
  r2: number;
}

export interface HistoricalComparisonPoint {
  time: string;
  label: string;
  actualTemp: number;
  predictedTemp: number;
  linearTemp: number;
}

export interface MlHourlyPredictionPoint {
  time: string;
  hourLabel: string;
  predictedTemp: number;
  predictedHumidity: number;
  predictedPrecipitation: number;
  predictedWindSpeed: number;
  rainLikelihood: number;
  weatherTrend: 'Warming' | 'Cooling' | 'Steady';
}

export interface MlModelSummary {
  bestModelName: string;
  trainedAt: string;
  startDate: string;
  endDate: string;
  sampleCount: number;
  trainCount: number;
  testCount: number;
  comparisonMetrics: RegressionMetrics[];
  targetMetrics: {
    temperature: RegressionMetrics;
    humidity: RegressionMetrics;
    precipitation: RegressionMetrics;
    windSpeed: RegressionMetrics;
  };
  historicalComparison: HistoricalComparisonPoint[];
  featureNames: string[];
}

export interface MlPredictionResponse {
  status: 'ready' | 'insufficient_data';
  message?: string;
  modelSummary?: MlModelSummary;
  predictions?: MlHourlyPredictionPoint[];
}
