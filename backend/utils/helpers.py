import time
from typing import Any, Dict, Optional, Tuple


class TTLCache:
    """Thread-safe lightweight in-memory TTL cache for Open-Meteo API responses."""

    def __init__(self, ttl_seconds: int = 300, max_items: int = 256) -> None:
        self.ttl_seconds = ttl_seconds
        self.max_items = max_items
        self._store: Dict[str, Tuple[float, Any]] = {}

    def get(self, key: str) -> Optional[Any]:
        entry = self._store.get(key)
        if not entry:
            return None
        expires_at, value = entry
        if time.time() > expires_at:
            self._store.pop(key, None)
            return None
        return value

    def set(self, key: str, value: Any, ttl_override: Optional[int] = None) -> None:
        if len(self._store) >= self.max_items:
            oldest_key = next(iter(self._store))
            self._store.pop(oldest_key, None)
        ttl = ttl_override if ttl_override is not None else self.ttl_seconds
        self._store[key] = (time.time() + ttl, value)


def parse_lat_lon(lat_raw: Any, lon_raw: Any) -> Tuple[float, float]:
    """Validate and parse latitude and longitude values."""
    try:
        lat = float(lat_raw)
        lon = float(lon_raw)
    except (TypeError, ValueError) as exc:
        raise ValueError("Latitude and longitude must be valid numbers.") from exc

    if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lon <= 180.0):
        raise ValueError("Coordinates out of valid range (lat: [-90, 90], lon: [-180, 180]).")

    return lat, lon


def sanitize_location_key(lat: float, lon: float) -> str:
    return f"{lat:.2f}_{lon:.2f}"
