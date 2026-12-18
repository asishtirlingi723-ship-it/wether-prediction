# SkyCast — AI-Powered Live Weather Prediction & Forecasting Platform

SkyCast is a full-stack weather forecasting, meteorological analytics, and machine learning prediction web application powered by real-time Open-Meteo Forecast, Geocoding, and Historical Archive APIs.

## Architecture Overview

- **Frontend (`src/`)**: React 19, TypeScript, Tailwind CSS v4, Recharts, Axios, Framer Motion, and Lucide React.
- **Integrated Full-Stack Runtime (`server.ts`, `server/`)**: Express REST API server on port `3000` with SQLite (`node:sqlite`), TTL caching, Vite middleware in development, and real-time chronological ML training/evaluation/prediction.
- **Python Flask + Scikit-learn Backend (`backend/`)**: Complete Python 3 Flask REST API using Pandas, NumPy, Scikit-learn (`Ridge` Linear Regression, `RandomForestRegressor`, `GradientBoostingRegressor`), Joblib serialization, and SQLite persistence.

## Project Structure

```text
├── server.ts                    # Express + Vite full-stack entrypoint (port 3000)
├── server/
│   ├── db.ts                    # Parameterized SQLite persistence (favorites, history, prefs, ML models)
│   ├── weatherService.ts        # Open-Meteo Forecast, Geocoding, Archive & NWS/Threshold Alerts
│   └── mlEngine.ts              # Chronological feature engineering, model training, MAE/RMSE/R², 24h prediction
├── backend/
│   ├── app.py                   # Flask entrypoint (port 5000)
│   ├── config.py                # Environment configuration & Open-Meteo endpoints
│   ├── requirements.txt         # Python dependencies
│   ├── database/db.py           # SQLite schema and parameterized CRUD operations
│   ├── routes/                  # weather.py, geocoding.py, prediction.py, favorites.py
│   ├── services/                # weather_service.py, historical_service.py, alert_service.py
│   ├── ml/                      # preprocessing.py, train_model.py, evaluate.py, predict.py, models/
│   └── utils/helpers.py         # TTL cache & coordinate validation
├── src/
│   ├── components/              # Navbar, CurrentWeatherCard, HourlyForecast, DailyForecast,
│   │                            # AiWeatherPrediction, MlModelPerformance, WeatherAnalytics,
│   │                            # WeatherAlerts, FavoritesAndCompare, AnimatedWeatherBackdrop
│   ├── services/weatherApi.ts   # Axios API client connected to /api/*
│   ├── types/weather.ts         # TypeScript interfaces
│   ├── utils/weatherCodes.ts    # WMO code mapping, unit conversions, timezone clock helpers
│   └── App.tsx                  # Root application state & layout
└── data/                        # SQLite database (weather_ai.db) and serialized model artifacts
```

## Installation & Running

### 1. Integrated Full-Stack App (Node.js + Express + React)

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`.

For production build and start:

```bash
npm run build
NODE_ENV=production npm start
```

### 2. Python Flask + Scikit-learn Backend (Optional Standalone API Server)

```bash
cd backend
python3 -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

The Flask server runs on `http://localhost:5000` (configure Vite proxy or `FLASK_PORT` in `.env`).

## Machine Learning Pipeline

1. **Historical Collection**: Pulls 60–120 days of hourly observations from the Open-Meteo Archive API (`temperature_2m`, `relative_humidity_2m`, `pressure_msl`, `wind_speed_10m`, `wind_direction_10m`, `precipitation`, `cloud_cover`, `shortwave_radiation`).
2. **Preprocessing & Feature Engineering**: Forward-fills short gaps, drops incomplete records, and builds 20 engineered features including cyclical hour/month/wind-direction encodings, season index, pressure tendency (`pressure_diff_3h`), and temperature/humidity lags (`1h`, `3h`, `6h`, `24h`).
3. **Chronological Split**: Strictly splits the first 80% for training and the final 20% for testing to prevent time-series data leakage.
4. **Model Comparison & Selection**: Evaluates **Linear Regression**, **Random Forest**, and **Gradient Boosting** on MAE, RMSE, and R², automatically selecting and persisting the lowest-RMSE model.
5. **Forecast Transparency**: ML outputs are explicitly marked as experimental ML-generated estimates and separated from official Open-Meteo meteorological forecasts and NOAA/NWS warnings.

## REST API Endpoints & Sample Payloads

### Weather Endpoints
- `GET /api/weather/geocode?q=Tokyo`
- `GET /api/weather/current?lat=35.6895&lon=139.6917`
- `GET /api/weather/hourly?lat=35.6895&lon=139.6917`
- `GET /api/weather/daily?lat=35.6895&lon=139.6917&days=14`
- `GET /api/weather/historical?lat=35.6895&lon=139.6917&days=60`
- `GET /api/weather/alerts?lat=35.6895&lon=139.6917`
- `GET /api/weather/compare?coords=51.5085,-0.1257;40.7143,-74.0060`

### Machine Learning Endpoints
- `POST /api/ml/train`
  ```json
  { "lat": 51.5085, "lon": -0.1257, "name": "London", "daysBack": 90 }
  ```
- `POST /api/ml/predict`
  ```json
  { "lat": 51.5085, "lon": -0.1257, "name": "London", "autoTrain": true }
  ```
  Sample response excerpt:
  ```json
  {
    "status": "ready",
    "modelSummary": {
      "bestModelName": "Gradient Boosting",
      "sampleCount": 2135,
      "trainCount": 1708,
      "testCount": 427,
      "comparisonMetrics": [
        { "modelName": "Linear Regression", "mae": 0.482, "rmse": 0.641, "r2": 0.9612 },
        { "modelName": "Random Forest", "mae": 0.431, "rmse": 0.589, "r2": 0.9673 },
        { "modelName": "Gradient Boosting", "mae": 0.398, "rmse": 0.544, "r2": 0.9721 }
      ]
    },
    "predictions": [
      {
        "time": "2026-12-18T00:00",
        "hourLabel": "12 AM",
        "predictedTemp": 8.4,
        "predictedHumidity": 79,
        "predictedPrecipitation": 0.05,
        "predictedWindSpeed": 14.2,
        "rainLikelihood": 12,
        "weatherTrend": "Steady"
      }
    ]
  }
  ```
- `GET /api/ml/model-status?lat=51.5085&lon=-0.1257`
- `GET /api/ml/evaluation?lat=51.5085&lon=-0.1257`

### User Persistence Endpoints (SQLite)
- `GET /api/favorites` | `POST /api/favorites` | `DELETE /api/favorites/:id`
- `GET /api/history` | `POST /api/history` | `DELETE /api/history`
- `GET /api/preferences` | `POST /api/preferences`
