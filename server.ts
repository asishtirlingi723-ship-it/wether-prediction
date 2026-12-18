import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  addFavorite,
  addSearchHistory,
  clearSearchHistory,
  DbCityRecord,
  deleteFavorite,
  getFavorites,
  getPreferences,
  getSearchHistory,
  setPreference,
} from './server/db.ts';
import {
  generateMlWeatherPredictions,
  getMlStatusSummary,
  loadSavedModelBundle,
  trainLocationWeatherModels,
} from './server/mlEngine.ts';
import {
  fetchHistoricalWeather,
  fetchOpenMeteoBatchForecast,
  fetchOpenMeteoForecast,
  fetchWeatherAlertsServer,
  geocodeCity,
  reverseGeocodeServer,
} from './server/weatherService.ts';

const PORT = Number(process.env.PORT || 3000);
const app = express();

app.use(express.json({ limit: '256kb' }));

// CORS headers for API routes (safe origin reflection for preview & local dev)
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

function parseCoordinates(req: express.Request): { lat: number; lon: number } | null {
  const lat = Number(req.query.lat ?? req.body?.lat);
  const lon = Number(req.query.lon ?? req.body?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return null;
  }
  return { lat, lon };
}

function validateCityBody(body: unknown): DbCityRecord | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const latitude = Number(b.latitude);
  const longitude = Number(b.longitude);
  if (!name || name.length > 140 || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return null;
  }
  const id =
    typeof b.id === 'string' && b.id.trim()
      ? b.id.trim().slice(0, 64)
      : `${latitude.toFixed(4)},${longitude.toFixed(4)}`;

  return {
    id,
    name,
    latitude,
    longitude,
    country: typeof b.country === 'string' ? b.country.slice(0, 100) : null,
    countryCode: typeof b.countryCode === 'string' ? b.countryCode.slice(0, 10) : null,
    admin1: typeof b.admin1 === 'string' ? b.admin1.slice(0, 100) : null,
    timezone: typeof b.timezone === 'string' ? b.timezone.slice(0, 80) : null,
  };
}

// --- Geocoding & Reverse Geolocation ---
app.get('/api/weather/geocode', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const latParam = req.query.lat;
    const lonParam = req.query.lon;

    if (latParam !== undefined && lonParam !== undefined) {
      const coords = parseCoordinates(req);
      if (!coords) {
        res.status(400).json({ error: 'Invalid latitude or longitude parameters.' });
        return;
      }
      const location = await reverseGeocodeServer(coords.lat, coords.lon);
      res.json({ location });
      return;
    }

    if (q.length < 2) {
      res.status(400).json({ error: 'Search query "q" must be at least 2 characters.' });
      return;
    }

    const results = await geocodeCity(q);
    res.json({ results });
  } catch (err) {
    console.error('[GET /api/weather/geocode]', err);
    res.status(502).json({ error: (err as Error).message || 'Geocoding service unavailable.' });
  }
});

// --- Current Weather + Full Forecast Bundle ---
app.get('/api/weather/current', async (req, res) => {
  const coords = parseCoordinates(req);
  if (!coords) {
    res.status(400).json({ error: 'Valid numeric "lat" and "lon" query parameters are required.' });
    return;
  }

  try {
    const force = req.query.refresh === 'true';
    const forecast = await fetchOpenMeteoForecast(coords.lat, coords.lon, 14, force);
    const alerts = await fetchWeatherAlertsServer(coords.lat, coords.lon, forecast);
    res.json({
      forecast,
      alerts,
      lastUpdatedIso: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[GET /api/weather/current]', err);
    res.status(502).json({ error: (err as Error).message || 'Failed to fetch current weather.' });
  }
});

// --- Hourly Forecast ---
app.get('/api/weather/hourly', async (req, res) => {
  const coords = parseCoordinates(req);
  if (!coords) {
    res.status(400).json({ error: 'Valid numeric "lat" and "lon" query parameters are required.' });
    return;
  }
  try {
    const forecast = await fetchOpenMeteoForecast(coords.lat, coords.lon, 3, false);
    res.json({
      timezone: forecast.timezone,
      hourly: forecast.hourly,
      lastUpdatedIso: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[GET /api/weather/hourly]', err);
    res.status(502).json({ error: (err as Error).message || 'Failed to fetch hourly forecast.' });
  }
});

// --- Daily Forecast (7-Day / 14-Day) ---
app.get('/api/weather/daily', async (req, res) => {
  const coords = parseCoordinates(req);
  if (!coords) {
    res.status(400).json({ error: 'Valid numeric "lat" and "lon" query parameters are required.' });
    return;
  }
  const days = Math.max(1, Math.min(16, Number(req.query.days || 14)));
  try {
    const forecast = await fetchOpenMeteoForecast(coords.lat, coords.lon, days, false);
    res.json({
      timezone: forecast.timezone,
      daily: forecast.daily,
      extendedSupportedDays: forecast.daily.time.length,
      lastUpdatedIso: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[GET /api/weather/daily]', err);
    res.status(502).json({ error: (err as Error).message || 'Failed to fetch daily forecast.' });
  }
});

// --- Historical Weather Archive ---
app.get('/api/weather/historical', async (req, res) => {
  const coords = parseCoordinates(req);
  if (!coords) {
    res.status(400).json({ error: 'Valid numeric "lat" and "lon" query parameters are required.' });
    return;
  }
  const days = Math.max(14, Math.min(365, Number(req.query.days || 60)));
  try {
    const historical = await fetchHistoricalWeather(coords.lat, coords.lon, days);
    res.json(historical);
  } catch (err) {
    console.error('[GET /api/weather/historical]', err);
    res.status(502).json({ error: (err as Error).message || 'Failed to fetch historical weather.' });
  }
});

// --- Weather Alerts ---
app.get('/api/weather/alerts', async (req, res) => {
  const coords = parseCoordinates(req);
  if (!coords) {
    res.status(400).json({ error: 'Valid numeric "lat" and "lon" query parameters are required.' });
    return;
  }
  try {
    const forecast = await fetchOpenMeteoForecast(coords.lat, coords.lon, 7, false);
    const alerts = await fetchWeatherAlertsServer(coords.lat, coords.lon, forecast);
    res.json({ alerts, evaluatedAt: new Date().toISOString() });
  } catch (err) {
    console.error('[GET /api/weather/alerts]', err);
    res.status(502).json({ error: (err as Error).message || 'Failed to evaluate weather alerts.' });
  }
});

// --- Multi-City Compare ---
app.get('/api/weather/compare', async (req, res) => {
  try {
    const rawCoords = typeof req.query.coords === 'string' ? req.query.coords : '';
    if (!rawCoords) {
      res.status(400).json({ error: 'Query parameter "coords" (lat,lon;lat,lon) is required.' });
      return;
    }
    const pairs = rawCoords
      .split(';')
      .slice(0, 6)
      .map((pair) => {
        const [latStr, lonStr] = pair.split(',');
        const latitude = Number(latStr);
        const longitude = Number(lonStr);
        return { latitude, longitude };
      })
      .filter(
        (c) =>
          Number.isFinite(c.latitude) &&
          Number.isFinite(c.longitude) &&
          c.latitude >= -90 &&
          c.latitude <= 90 &&
          c.longitude >= -180 &&
          c.longitude <= 180
      );

    if (pairs.length === 0) {
      res.status(400).json({ error: 'No valid coordinate pairs provided.' });
      return;
    }

    const snapshots = await fetchOpenMeteoBatchForecast(pairs);
    res.json({ snapshots, lastUpdatedIso: new Date().toISOString() });
  } catch (err) {
    console.error('[GET /api/weather/compare]', err);
    res.status(502).json({ error: (err as Error).message || 'Failed to compare cities.' });
  }
});

// --- ML Endpoints ---
app.post('/api/ml/train', async (req, res) => {
  const coords = parseCoordinates(req);
  if (!coords) {
    res.status(400).json({ error: 'Valid numeric "lat" and "lon" fields are required.' });
    return;
  }
  const locationName =
    typeof req.body?.name === 'string' && req.body.name.trim()
      ? req.body.name.trim().slice(0, 120)
      : `${coords.lat.toFixed(2)}, ${coords.lon.toFixed(2)}`;
  const daysBack = Math.max(30, Math.min(180, Number(req.body?.daysBack || 90)));

  try {
    const result = await trainLocationWeatherModels(coords.lat, coords.lon, locationName, daysBack);
    if (result.status === 'insufficient_data') {
      res.status(422).json(result);
      return;
    }
    res.json({
      status: 'trained',
      bestModelName: result.bundle.bestModelName,
      trainedAt: result.bundle.trainedAt,
      startDate: result.bundle.startDate,
      endDate: result.bundle.endDate,
      sampleCount: result.bundle.sampleCount,
      trainCount: result.bundle.trainCount,
      testCount: result.bundle.testCount,
      comparisonMetrics: result.bundle.comparisonMetrics,
      targetMetrics: result.bundle.targetMetrics,
      historicalComparison: result.bundle.historicalComparison,
      featureNames: result.bundle.featureNames,
    });
  } catch (err) {
    console.error('[POST /api/ml/train]', err);
    res.status(502).json({ error: (err as Error).message || 'ML training failed.' });
  }
});

app.post('/api/ml/predict', async (req, res) => {
  const coords = parseCoordinates(req);
  if (!coords) {
    res.status(400).json({ error: 'Valid numeric "lat" and "lon" fields are required.' });
    return;
  }
  const locationName =
    typeof req.body?.name === 'string' && req.body.name.trim()
      ? req.body.name.trim().slice(0, 120)
      : `${coords.lat.toFixed(2)}, ${coords.lon.toFixed(2)}`;
  const autoTrain = req.body?.autoTrain !== false;

  try {
    const prediction = await generateMlWeatherPredictions(coords.lat, coords.lon, locationName, autoTrain);
    res.json(prediction);
  } catch (err) {
    console.error('[POST /api/ml/predict]', err);
    res.status(502).json({ error: (err as Error).message || 'ML prediction failed.' });
  }
});

app.get('/api/ml/model-status', (req, res) => {
  const coords = parseCoordinates(req);
  if (coords) {
    res.json(getMlStatusSummary(coords.lat, coords.lon));
    return;
  }
  res.json(getMlStatusSummary());
});

app.get('/api/ml/evaluation', (req, res) => {
  const coords = parseCoordinates(req);
  if (!coords) {
    res.status(400).json({ error: 'Valid numeric "lat" and "lon" query parameters are required.' });
    return;
  }
  const bundle = loadSavedModelBundle(coords.lat, coords.lon);
  if (!bundle) {
    res.status(404).json({ error: 'No evaluated ML model found for this location. Train the model first.' });
    return;
  }
  res.json({
    locationKey: bundle.locationKey,
    locationName: bundle.locationName,
    bestModelName: bundle.bestModelName,
    trainedAt: bundle.trainedAt,
    sampleCount: bundle.sampleCount,
    trainCount: bundle.trainCount,
    testCount: bundle.testCount,
    comparisonMetrics: bundle.comparisonMetrics,
    targetMetrics: bundle.targetMetrics,
    historicalComparison: bundle.historicalComparison,
  });
});

// --- SQLite Favorites, Search History & User Preferences ---
app.get('/api/favorites', (_req, res) => {
  res.json({ favorites: getFavorites() });
});

app.post('/api/favorites', (req, res) => {
  const city = validateCityBody(req.body);
  if (!city) {
    res.status(400).json({ error: 'Valid city payload (name, latitude, longitude) is required.' });
    return;
  }
  const favorites = addFavorite(city);
  res.status(201).json({ favorites });
});

app.delete('/api/favorites/:id', (req, res) => {
  const id = req.params.id?.trim();
  if (!id) {
    res.status(400).json({ error: 'Favorite id is required.' });
    return;
  }
  const favorites = deleteFavorite(id);
  res.json({ favorites });
});

app.get('/api/history', (_req, res) => {
  res.json({ history: getSearchHistory(10) });
});

app.post('/api/history', (req, res) => {
  const city = validateCityBody(req.body);
  if (!city) {
    res.status(400).json({ error: 'Valid city payload (name, latitude, longitude) is required.' });
    return;
  }
  const history = addSearchHistory(city);
  res.status(201).json({ history });
});

app.delete('/api/history', (_req, res) => {
  clearSearchHistory();
  res.json({ history: [] });
});

app.get('/api/preferences', (_req, res) => {
  res.json({ preferences: getPreferences() });
});

app.post('/api/preferences', (req, res) => {
  const { key, value } = req.body ?? {};
  if (typeof key !== 'string' || !['unit', 'theme', 'selectedCity', 'compareCities'].includes(key)) {
    res.status(400).json({ error: 'Unsupported preference key.' });
    return;
  }
  const preferences = setPreference(key, value);
  res.json({ preferences });
});

// --- Serve Vite in Dev or Static dist/ in Production ---
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SkyCast Full-Stack Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SkyCast server:', err);
  process.exit(1);
});
