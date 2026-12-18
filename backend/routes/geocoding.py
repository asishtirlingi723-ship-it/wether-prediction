from flask import Blueprint, jsonify, request
from services.weather_service import reverse_geocode, search_cities
from utils.helpers import parse_lat_lon

geocoding_bp = Blueprint("geocoding", __name__)


@geocoding_bp.get("/geocode")
def geocode():
    lat_raw = request.args.get("lat")
    lon_raw = request.args.get("lon")
    if lat_raw is not None and lon_raw is not None:
        try:
            lat, lon = parse_lat_lon(lat_raw, lon_raw)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
        return jsonify({"location": reverse_geocode(lat, lon)})

    query = (request.args.get("q") or "").strip()
    if len(query) < 2:
        return jsonify({"error": "Search query 'q' must be at least 2 characters."}), 400

    try:
        results = search_cities(query)
        return jsonify({"results": results})
    except Exception as exc:
        return jsonify({"error": f"Geocoding error: {exc}"}), 502
