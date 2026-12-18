from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List
import requests
from config import Config
from utils.helpers import TTLCache

_hist_cache = TTLCache(ttl_seconds=1800)


def fetch_historical_observations(lat: float, lon: float, days_back: int = 90) -> Dict[str, Any]:
    safe_days = max(14, min(365, int(days_back)))
    end_dt = datetime.now(timezone.utc) - timedelta(days=4)
    start_dt = end_dt - timedelta(days=safe_days)
    start_date = start_dt.strftime("%Y-%m-%d")
    end_date = end_dt.strftime("%Y-%m-%d")

    cache_key = f"hist:{lat:.3f},{lon:.3f}:{start_date}:{end_date}"
    cached = _hist_cache.get(cache_key)
    if cached is not None:
        return cached

    params = {
        "latitude": lat,
        "longitude": lon,
        "start_date": start_date,
        "end_date": end_date,
        "hourly": ",".join(
            [
                "temperature_2m",
                "relative_humidity_2m",
                "pressure_msl",
                "wind_speed_10m",
                "wind_direction_10m",
                "precipitation",
                "cloud_cover",
                "shortwave_radiation",
            ]
        ),
        "timezone": "auto",
    }

    resp = requests.get(Config.HISTORICAL_URL, params=params, timeout=Config.OPEN_METEO_TIMEOUT)
    resp.raise_for_status()
    raw = resp.json()
    hourly = raw.get("hourly", {})
    times = hourly.get("time", [])

    observations: List[Dict[str, Any]] = []
    for idx, timestamp in enumerate(times):
        observations.append(
            {
                "time": timestamp,
                "temperature": hourly.get("temperature_2m", [None])[idx],
                "humidity": hourly.get("relative_humidity_2m", [None])[idx],
                "pressure": hourly.get("pressure_msl", [None])[idx],
                "windSpeed": hourly.get("wind_speed_10m", [None])[idx],
                "windDirection": hourly.get("wind_direction_10m", [None])[idx],
                "precipitation": hourly.get("precipitation", [None])[idx],
                "cloudCover": hourly.get("cloud_cover", [None])[idx],
                "solarRadiation": hourly.get("shortwave_radiation", [None])[idx],
            }
        )

    payload = {
        "timezone": raw.get("timezone", "UTC"),
        "startDate": start_date,
        "endDate": end_date,
        "observations": observations,
    }
    _hist_cache.set(cache_key, payload)
    return payload
