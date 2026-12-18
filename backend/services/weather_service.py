from typing import Any, Dict, List, Tuple
import requests
from config import Config
from utils.helpers import TTLCache

_cache = TTLCache(ttl_seconds=Config.CACHE_TTL_SECONDS)


def search_cities(query: str) -> List[Dict[str, Any]]:
    normalized = query.strip().lower()
    if len(normalized) < 2:
        return []

    cache_key = f"geo:{normalized}"
    cached = _cache.get(cache_key)
    if cached is not None:
        return cached

    resp = requests.get(
        Config.GEOCODING_URL,
        params={"name": query.strip(), "count": 8, "language": "en", "format": "json"},
        timeout=Config.OPEN_METEO_TIMEOUT,
    )
    resp.raise_for_status()
    payload = resp.json()

    results = [
        {
            "id": f"{item['latitude']:.4f},{item['longitude']:.4f}",
            "name": item["name"],
            "latitude": item["latitude"],
            "longitude": item["longitude"],
            "country": item.get("country"),
            "countryCode": item.get("country_code"),
            "admin1": item.get("admin1"),
            "timezone": item.get("timezone"),
        }
        for item in payload.get("results", [])
    ]
    _cache.set(cache_key, results, ttl_override=900)
    return results


def reverse_geocode(lat: float, lon: float) -> Dict[str, Any]:
    cache_key = f"rev:{lat:.3f},{lon:.3f}"
    cached = _cache.get(cache_key)
    if cached is not None:
        return cached

    fallback = {
        "id": f"{lat:.4f},{lon:.4f}",
        "name": "Current Location",
        "latitude": lat,
        "longitude": lon,
        "admin1": f"{lat:.2f}°, {lon:.2f}°",
    }
    try:
        resp = requests.get(
            "https://nominatim.openstreetmap.org/reverse",
            params={"format": "jsonv2", "lat": lat, "lon": lon, "zoom": 10},
            headers={"User-Agent": "SkyCastWeatherAI/1.0", "Accept": "application/json"},
            timeout=Config.OPEN_METEO_TIMEOUT,
        )
        resp.raise_for_status()
        addr = resp.json().get("address", {})
        if not addr:
            return fallback
        city_name = (
            addr.get("city")
            or addr.get("town")
            or addr.get("village")
            or addr.get("municipality")
            or addr.get("county")
            or "Current Location"
        )
        result = {
            "id": f"{lat:.4f},{lon:.4f}",
            "name": city_name,
            "latitude": lat,
            "longitude": lon,
            "admin1": addr.get("state"),
            "country": addr.get("country"),
            "countryCode": (addr.get("country_code") or "").upper() or None,
        }
        _cache.set(cache_key, result, ttl_override=1800)
        return result
    except Exception:
        return fallback


def fetch_forecast(lat: float, lon: float, days: int = 14, force_refresh: bool = False) -> Dict[str, Any]:
    safe_days = max(1, min(16, int(days)))
    cache_key = f"forecast:{lat:.3f},{lon:.3f}:{safe_days}"
    if not force_refresh:
        cached = _cache.get(cache_key)
        if cached is not None:
            return cached

    params = {
        "latitude": lat,
        "longitude": lon,
        "current": ",".join(
            [
                "temperature_2m",
                "relative_humidity_2m",
                "apparent_temperature",
                "is_day",
                "precipitation",
                "rain",
                "showers",
                "snowfall",
                "weather_code",
                "cloud_cover",
                "pressure_msl",
                "surface_pressure",
                "wind_speed_10m",
                "wind_direction_10m",
                "wind_gusts_10m",
            ]
        ),
        "hourly": ",".join(
            [
                "temperature_2m",
                "relative_humidity_2m",
                "apparent_temperature",
                "precipitation_probability",
                "precipitation",
                "rain",
                "weather_code",
                "pressure_msl",
                "visibility",
                "wind_speed_10m",
                "wind_direction_10m",
                "uv_index",
                "cloud_cover",
                "shortwave_radiation",
                "is_day",
            ]
        ),
        "daily": ",".join(
            [
                "weather_code",
                "temperature_2m_max",
                "temperature_2m_min",
                "apparent_temperature_max",
                "apparent_temperature_min",
                "sunrise",
                "sunset",
                "uv_index_max",
                "precipitation_sum",
                "rain_sum",
                "precipitation_probability_max",
                "wind_speed_10m_max",
                "wind_gusts_10m_max",
                "wind_direction_10m_dominant",
            ]
        ),
        "timezone": "auto",
        "forecast_days": safe_days,
    }

    resp = requests.get(Config.FORECAST_URL, params=params, timeout=Config.OPEN_METEO_TIMEOUT)
    resp.raise_for_status()
    data = resp.json()
    _cache.set(cache_key, data)
    return data


def fetch_batch_forecast(coords: List[Tuple[float, float]]) -> List[Dict[str, Any]]:
    if not coords:
        return []

    cache_key = "batch:" + "|".join(f"{lat:.2f},{lon:.2f}" for lat, lon in coords)
    cached = _cache.get(cache_key)
    if cached is not None:
        return cached

    params = {
        "latitude": ",".join(str(lat) for lat, _ in coords),
        "longitude": ",".join(str(lon) for _, lon in coords),
        "current": ",".join(
            [
                "temperature_2m",
                "relative_humidity_2m",
                "apparent_temperature",
                "is_day",
                "precipitation",
                "rain",
                "snowfall",
                "weather_code",
                "cloud_cover",
                "pressure_msl",
                "wind_speed_10m",
                "wind_direction_10m",
                "wind_gusts_10m",
            ]
        ),
        "daily": ",".join(
            [
                "weather_code",
                "temperature_2m_max",
                "temperature_2m_min",
                "precipitation_probability_max",
                "uv_index_max",
            ]
        ),
        "timezone": "auto",
        "forecast_days": 7,
    }

    resp = requests.get(Config.FORECAST_URL, params=params, timeout=Config.OPEN_METEO_TIMEOUT)
    resp.raise_for_status()
    raw = resp.json()
    snapshots = raw if isinstance(raw, list) else [raw]
    _cache.set(cache_key, snapshots)
    return snapshots
