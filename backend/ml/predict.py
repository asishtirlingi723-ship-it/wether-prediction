from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional
import joblib
import numpy as np

from config import Config
from ml.train_model import train_models_for_location
from services.weather_service import fetch_forecast
from utils.helpers import sanitize_location_key


def load_saved_bundle(lat: float, lon: float) -> Optional[Dict[str, Any]]:
    location_key = sanitize_location_key(lat, lon)
    model_path = Path(Config.MODELS_DIR) / f"{location_key}.joblib"
    if not model_path.exists():
        return None
    return joblib.load(model_path)


def _format_short_hour(iso_local: str) -> str:
    hh = int(iso_local[11:13])
    if hh == 0:
        return "12 AM"
    if hh == 12:
        return "12 PM"
    return f"{hh - 12} PM" if hh > 12 else f"{hh} AM"


def predict_next_24h(
    lat: float, lon: float, location_name: str, auto_train: bool = True
) -> Dict[str, Any]:
    bundle = load_saved_bundle(lat, lon)
    if bundle is None and auto_train:
        train_res = train_models_for_location(lat, lon, location_name, days_back=90)
        if train_res.get("status") == "insufficient_data":
            return train_res
        bundle = load_saved_bundle(lat, lon)

    if bundle is None:
        return {
            "status": "insufficient_data",
            "message": "No trained model found for this location yet.",
        }

    forecast = fetch_forecast(lat, lon, days=3)
    current = forecast["current"]
    hourly = forecast["hourly"]
    cur_prefix = str(current["time"])[:13]
    times = hourly["time"]
    cur_idx = next((i for i, t in enumerate(times) if str(t).startswith(cur_prefix)), 0)

    history_buf: List[Dict[str, float]] = []
    for offset in range(24, -1, -1):
        idx = max(0, cur_idx - offset)
        history_buf.append(
            {
                "temperature": float(hourly["temperature_2m"][idx]),
                "humidity": float(hourly["relative_humidity_2m"][idx]),
                "pressure": float(hourly["pressure_msl"][idx]),
                "wind_speed": float(hourly["wind_speed_10m"][idx]),
                "wind_direction": float(hourly["wind_direction_10m"][idx]),
                "precipitation": float(hourly["precipitation"][idx]),
                "cloud_cover": float((hourly.get("cloud_cover") or [current.get("cloud_cover", 50)])[idx]),
                "solar_radiation": float((hourly.get("shortwave_radiation") or [0])[idx]),
            }
        )

    base_dt = datetime.strptime(current["time"][:13], "%Y-%m-%dT%H")
    start_temp = history_buf[-1]["temperature"]
    predictions: List[Dict[str, Any]] = []

    models = bundle["models"]

    for step in range(1, 25):
        curr = history_buf[-1]
        lag1 = history_buf[-2]
        lag3 = history_buf[-4]
        lag6 = history_buf[-7]
        lag24 = history_buf[-25]

        next_dt = base_dt + timedelta(hours=step)
        hour = next_dt.hour
        month = next_dt.month
        season_norm = ((month % 12) // 3) / 3.0
        wind_rad = np.deg2rad(curr["wind_direction"])

        x = np.array(
            [
                [
                    curr["temperature"],
                    curr["humidity"],
                    curr["pressure"],
                    curr["wind_speed"],
                    np.sin(wind_rad),
                    np.cos(wind_rad),
                    curr["precipitation"],
                    curr["cloud_cover"],
                    curr["solar_radiation"],
                    np.sin(2.0 * np.pi * hour / 24.0),
                    np.cos(2.0 * np.pi * hour / 24.0),
                    np.sin(2.0 * np.pi * (month - 1) / 12.0),
                    np.cos(2.0 * np.pi * (month - 1) / 12.0),
                    season_norm,
                    lag1["temperature"],
                    lag3["temperature"],
                    lag6["temperature"],
                    lag24["temperature"],
                    curr["pressure"] - lag3["pressure"],
                    lag3["humidity"],
                ]
            ]
        )

        pred_temp = float(models["temperature"].predict(x)[0])
        pred_hum = float(np.clip(models["humidity"].predict(x)[0], 5.0, 100.0))
        pred_precip = float(max(0.0, models["precipitation"].predict(x)[0]))
        pred_wind = float(max(0.0, models["windSpeed"].predict(x)[0]))

        rain_likelihood = int(
            np.clip(
                round((45 + min(50, pred_precip * 18) if pred_precip >= 0.1 else 0) + max(0.0, (pred_hum - 68) * 1.1)),
                0,
                100,
            )
        )

        delta_prev = pred_temp - curr["temperature"]
        delta_start = pred_temp - start_temp
        if delta_prev > 0.35 or delta_start > 1.2:
            trend = "Warming"
        elif delta_prev < -0.35 or delta_start < -1.2:
            trend = "Cooling"
        else:
            trend = "Steady"

        next_iso = next_dt.strftime("%Y-%m-%dT%H:00")
        predictions.append(
            {
                "time": next_iso,
                "hourLabel": _format_short_hour(next_iso),
                "predictedTemp": round(pred_temp, 1),
                "predictedHumidity": round(pred_hum),
                "predictedPrecipitation": round(pred_precip, 2),
                "predictedWindSpeed": round(pred_wind, 1),
                "rainLikelihood": rain_likelihood,
                "weatherTrend": trend,
            }
        )

        est_solar = (
            max(0.0, float(np.sin((hour - 6) / 13.0 * np.pi) * (1.0 - curr["cloud_cover"] / 130.0) * 650.0))
            if 7 <= hour <= 18
            else 0.0
        )
        history_buf.append(
            {
                "temperature": pred_temp,
                "humidity": pred_hum,
                "pressure": curr["pressure"],
                "wind_speed": pred_wind,
                "wind_direction": curr["wind_direction"],
                "precipitation": pred_precip,
                "cloud_cover": min(95.0, curr["cloud_cover"] + 10.0) if pred_precip > 0.2 else curr["cloud_cover"],
                "solar_radiation": est_solar,
            }
        )

    return {
        "status": "ready",
        "modelSummary": {
            "bestModelName": bundle["bestModelName"],
            "trainedAt": bundle["trainedAt"],
            "startDate": bundle["startDate"],
            "endDate": bundle["endDate"],
            "sampleCount": bundle["sampleCount"],
            "trainCount": bundle["trainCount"],
            "testCount": bundle["testCount"],
            "comparisonMetrics": bundle["comparisonMetrics"],
            "targetMetrics": bundle["targetMetrics"],
            "historicalComparison": bundle["historicalComparison"],
            "featureNames": bundle["featureNames"],
        },
        "predictions": predictions,
    }
