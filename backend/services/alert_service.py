from typing import Any, Dict, List
import requests
from config import Config


def evaluate_weather_alerts(lat: float, lon: float, forecast: Dict[str, Any]) -> List[Dict[str, Any]]:
    alerts: List[Dict[str, Any]] = []

    # 1. Official NWS alerts for US locations
    if 18.0 <= lat <= 72.0 and -170.0 <= lon <= -65.0:
        try:
            resp = requests.get(
                f"https://api.weather.gov/alerts/active?point={lat:.4f},{lon:.4f}",
                headers={"Accept": "application/geo+json", "User-Agent": "SkyCastWeatherAI/1.0"},
                timeout=4.0,
            )
            if resp.ok:
                features = resp.json().get("features", [])[:4]
                for f in features:
                    props = f.get("properties", {})
                    sev_raw = str(props.get("severity", "")).lower()
                    severity = (
                        "warning"
                        if sev_raw in ("extreme", "severe")
                        else "watch"
                        if sev_raw == "moderate"
                        else "advisory"
                    )
                    alerts.append(
                        {
                            "id": f.get("id") or f"nws-{props.get('event', 'alert')}",
                            "type": "official_advisory",
                            "severity": severity,
                            "title": props.get("event") or "Official Weather Advisory",
                            "description": props.get("headline")
                            or (props.get("description") or "")[:220]
                            or "Official meteorological advisory active.",
                            "source": "National Weather Service (Official)",
                            "timeframe": "Active",
                        }
                    )
        except Exception:
            pass

    # 2. Application-generated threshold advisories from live forecast observations
    current = forecast.get("current", {})
    hourly = forecast.get("hourly", {})
    daily = forecast.get("daily", {})

    cur_prefix = str(current.get("time", ""))[:13]
    times = hourly.get("time", [])
    start_idx = next((i for i, t in enumerate(times) if str(t).startswith(cur_prefix)), 0)

    next24_codes = hourly.get("weather_code", [])[start_idx : start_idx + 24]
    next24_precip = hourly.get("precipitation", [])[start_idx : start_idx + 24]
    next24_wind = hourly.get("wind_speed_10m", [])[start_idx : start_idx + 24]

    if current.get("weather_code", 0) >= 95 or any(c >= 95 for c in next24_codes):
        alerts.append(
            {
                "id": "app-adv-thunderstorm",
                "type": "thunderstorm",
                "severity": "warning" if current.get("weather_code", 0) >= 96 else "watch",
                "title": "Thunderstorm Risk Advisory",
                "description": "Meteorological observations indicate thunderstorm activity in the forecast window.",
                "source": "Application-Generated Advisory",
                "timeframe": "Next 24h",
            }
        )

    peak_rain = max([float(current.get("precipitation", 0))] + [float(x or 0) for x in next24_precip])
    max_daily_rain = max([float(x or 0) for x in daily.get("precipitation_sum", [0])[:3]] or [0.0])
    if peak_rain >= 8.0 or max_daily_rain >= 35.0:
        alerts.append(
            {
                "id": "app-adv-heavy-rain",
                "type": "heavy_rain",
                "severity": "warning" if (peak_rain >= 15.0 or max_daily_rain >= 55.0) else "advisory",
                "title": "Heavy Rainfall Advisory",
                "description": f"Projected rainfall reaches {peak_rain:.1f} mm/h (3-day peak {max_daily_rain:.1f} mm/day).",
                "source": "Application-Generated Advisory",
                "metricValue": f"{max(peak_rain, max_daily_rain):.1f} mm",
                "timeframe": "Next 72h",
            }
        )

    peak_wind = max(
        [float(current.get("wind_gusts_10m", 0))]
        + [float(x or 0) for x in next24_wind]
        + [float(x or 0) for x in daily.get("wind_gusts_10m_max", [0])[:3]]
    )
    if float(current.get("wind_speed_10m", 0)) >= 42.0 or peak_wind >= 60.0:
        alerts.append(
            {
                "id": "app-adv-strong-wind",
                "type": "strong_wind",
                "severity": "warning" if peak_wind >= 80.0 else "advisory",
                "title": "Strong Wind & Gust Advisory",
                "description": f"Wind speeds or gusts projected up to {round(peak_wind)} km/h.",
                "source": "Application-Generated Advisory",
                "metricValue": f"{round(peak_wind)} km/h",
                "timeframe": "Next 72h",
            }
        )

    peak_heat = max(
        [float(current.get("temperature_2m", 0))]
        + [float(x or 0) for x in daily.get("temperature_2m_max", [0])[:3]]
    )
    if peak_heat >= 36.0:
        alerts.append(
            {
                "id": "app-adv-heatwave",
                "type": "heatwave",
                "severity": "warning" if peak_heat >= 40.0 else "advisory",
                "title": "Heatwave & Extreme Heat Advisory",
                "description": f"High temperatures projected near {round(peak_heat)}°C.",
                "source": "Application-Generated Advisory",
                "metricValue": f"{round(peak_heat)}°C",
                "timeframe": "Next 72h",
            }
        )

    min_cold = min(
        [float(current.get("temperature_2m", 10))]
        + [float(x or 10) for x in daily.get("temperature_2m_min", [10])[:3]]
    )
    if min_cold <= -12.0:
        alerts.append(
            {
                "id": "app-adv-extreme-cold",
                "type": "extreme_cold",
                "severity": "warning" if min_cold <= -20.0 else "advisory",
                "title": "Extreme Cold Temperature Advisory",
                "description": f"Minimum temperatures projected near {round(min_cold)}°C.",
                "source": "Application-Generated Advisory",
                "metricValue": f"{round(min_cold)}°C",
                "timeframe": "Next 72h",
            }
        )

    return alerts
