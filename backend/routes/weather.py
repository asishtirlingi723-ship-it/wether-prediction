from datetime import datetime, timezone
from flask import Blueprint, jsonify, request
from services.alert_service import evaluate_weather_alerts
from services.historical_service import fetch_historical_observations
from services.weather_service import fetch_batch_forecast, fetch_forecast
from utils.helpers import parse_lat_lon

weather_bp = Blueprint("weather", __name__)


@weather_bp.get("/current")
def get_current_weather():
    try:
        lat, lon = parse_lat_lon(request.args.get("lat"), request.args.get("lon"))
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    force = request.args.get("refresh", "false").lower() == "true"
    try:
        forecast = fetch_forecast(lat, lon, days=14, force_refresh=force)
        alerts = evaluate_weather_alerts(lat, lon, forecast)
        return jsonify(
            {
                "forecast": forecast,
                "alerts": alerts,
                "lastUpdatedIso": datetime.now(timezone.utc).isoformat(),
            }
        )
    except Exception as exc:
        return jsonify({"error": f"Failed to fetch live weather: {exc}"}), 502


@weather_bp.get("/hourly")
def get_hourly_weather():
    try:
        lat, lon = parse_lat_lon(request.args.get("lat"), request.args.get("lon"))
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    try:
        forecast = fetch_forecast(lat, lon, days=3)
        return jsonify(
            {
                "timezone": forecast.get("timezone"),
                "hourly": forecast.get("hourly"),
                "lastUpdatedIso": datetime.now(timezone.utc).isoformat(),
            }
        )
    except Exception as exc:
        return jsonify({"error": f"Failed to fetch hourly forecast: {exc}"}), 502


@weather_bp.get("/daily")
def get_daily_weather():
    try:
        lat, lon = parse_lat_lon(request.args.get("lat"), request.args.get("lon"))
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    days = max(1, min(16, int(request.args.get("days", 14))))
    try:
        forecast = fetch_forecast(lat, lon, days=days)
        daily = forecast.get("daily", {})
        return jsonify(
            {
                "timezone": forecast.get("timezone"),
                "daily": daily,
                "extendedSupportedDays": len(daily.get("time", [])),
                "lastUpdatedIso": datetime.now(timezone.utc).isoformat(),
            }
        )
    except Exception as exc:
        return jsonify({"error": f"Failed to fetch daily forecast: {exc}"}), 502


@weather_bp.get("/historical")
def get_historical_weather():
    try:
        lat, lon = parse_lat_lon(request.args.get("lat"), request.args.get("lon"))
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    days = max(14, min(365, int(request.args.get("days", 60))))
    try:
        data = fetch_historical_observations(lat, lon, days_back=days)
        return jsonify(data)
    except Exception as exc:
        return jsonify({"error": f"Failed to fetch historical weather: {exc}"}), 502


@weather_bp.get("/alerts")
def get_weather_alerts():
    try:
        lat, lon = parse_lat_lon(request.args.get("lat"), request.args.get("lon"))
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    try:
        forecast = fetch_forecast(lat, lon, days=7)
        alerts = evaluate_weather_alerts(lat, lon, forecast)
        return jsonify({"alerts": alerts, "evaluatedAt": datetime.now(timezone.utc).isoformat()})
    except Exception as exc:
        return jsonify({"error": f"Failed to evaluate weather alerts: {exc}"}), 502


@weather_bp.get("/compare")
def compare_cities():
    raw_coords = request.args.get("coords", "")
    if not raw_coords:
        return jsonify({"error": "Query parameter 'coords' (lat,lon;lat,lon) is required."}), 400

    coords = []
    for pair in raw_coords.split(";")[:6]:
        parts = pair.split(",")
        if len(parts) != 2:
            continue
        try:
            coords.append(parse_lat_lon(parts[0], parts[1]))
        except ValueError:
            continue

    if not coords:
        return jsonify({"error": "No valid coordinate pairs provided."}), 400

    try:
        snapshots = fetch_batch_forecast(coords)
        return jsonify({"snapshots": snapshots, "lastUpdatedIso": datetime.now(timezone.utc).isoformat()})
    except Exception as exc:
        return jsonify({"error": f"Failed to compare cities: {exc}"}), 502
