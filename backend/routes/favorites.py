from typing import Any, Dict, Optional
from flask import Blueprint, jsonify, request
from database.db import (
    add_favorite,
    add_search_history,
    clear_search_history,
    delete_favorite,
    get_favorites,
    get_preferences,
    get_search_history,
    set_preference,
)
from utils.helpers import parse_lat_lon

favorites_bp = Blueprint("favorites", __name__)


def _validate_city_payload(body: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not isinstance(body, dict):
        return None
    name = str(body.get("name") or "").strip()
    if not name or len(name) > 140:
        return None
    try:
        lat, lon = parse_lat_lon(body.get("latitude"), body.get("longitude"))
    except ValueError:
        return None

    city_id = str(body.get("id") or f"{lat:.4f},{lon:.4f}").strip()[:64]
    return {
        "id": city_id,
        "name": name,
        "latitude": lat,
        "longitude": lon,
        "country": body.get("country"),
        "countryCode": body.get("countryCode"),
        "admin1": body.get("admin1"),
        "timezone": body.get("timezone"),
    }


@favorites_bp.get("/favorites")
def list_favorites():
    return jsonify({"favorites": get_favorites()})


@favorites_bp.post("/favorites")
def create_favorite():
    city = _validate_city_payload(request.get_json(silent=True))
    if not city:
        return jsonify({"error": "Valid city payload (name, latitude, longitude) is required."}), 400
    return jsonify({"favorites": add_favorite(city)}), 201


@favorites_bp.delete("/favorites/<city_id>")
def remove_favorite(city_id: str):
    cleaned_id = city_id.strip()
    if not cleaned_id:
        return jsonify({"error": "Favorite id is required."}), 400
    return jsonify({"favorites": delete_favorite(cleaned_id)})


@favorites_bp.get("/history")
def list_history():
    return jsonify({"history": get_search_history()})


@favorites_bp.post("/history")
def create_history():
    city = _validate_city_payload(request.get_json(silent=True))
    if not city:
        return jsonify({"error": "Valid city payload (name, latitude, longitude) is required."}), 400
    return jsonify({"history": add_search_history(city)}), 201


@favorites_bp.delete("/history")
def remove_history():
    clear_search_history()
    return jsonify({"history": []})


@favorites_bp.get("/preferences")
def list_preferences():
    return jsonify({"preferences": get_preferences()})


@favorites_bp.post("/preferences")
def save_preference():
    body = request.get_json(silent=True) or {}
    key = body.get("key")
    if key not in ("unit", "theme", "selectedCity", "compareCities"):
        return jsonify({"error": "Unsupported preference key."}), 400
    prefs = set_preference(key, body.get("value"))
    return jsonify({"preferences": prefs})
