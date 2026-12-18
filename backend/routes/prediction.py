from flask import Blueprint, jsonify, request
from database.db import get_all_ml_models, get_ml_model_metadata
from ml.predict import load_saved_bundle, predict_next_24h
from ml.train_model import train_models_for_location
from utils.helpers import parse_lat_lon, sanitize_location_key

prediction_bp = Blueprint("prediction", __name__)


@prediction_bp.post("/train")
def train():
    body = request.get_json(silent=True) or {}
    try:
        lat, lon = parse_lat_lon(body.get("lat"), body.get("lon"))
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    location_name = str(body.get("name") or f"{lat:.2f}, {lon:.2f}").strip()[:120]
    days_back = max(30, min(180, int(body.get("daysBack", 90))))

    try:
        result = train_models_for_location(lat, lon, location_name, days_back=days_back)
        if result.get("status") == "insufficient_data":
            return jsonify(result), 422
        return jsonify(result)
    except Exception as exc:
        return jsonify({"error": f"ML training failed: {exc}"}), 502


@prediction_bp.post("/predict")
def predict():
    body = request.get_json(silent=True) or {}
    try:
        lat, lon = parse_lat_lon(body.get("lat"), body.get("lon"))
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    location_name = str(body.get("name") or f"{lat:.2f}, {lon:.2f}").strip()[:120]
    auto_train = body.get("autoTrain", True) is not False

    try:
        result = predict_next_24h(lat, lon, location_name, auto_train=auto_train)
        return jsonify(result)
    except Exception as exc:
        return jsonify({"error": f"ML prediction failed: {exc}"}), 502


@prediction_bp.get("/model-status")
def model_status():
    lat_raw = request.args.get("lat")
    lon_raw = request.args.get("lon")
    all_models = get_all_ml_models()

    if lat_raw is not None and lon_raw is not None:
        try:
            lat, lon = parse_lat_lon(lat_raw, lon_raw)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400

        key = sanitize_location_key(lat, lon)
        meta = get_ml_model_metadata(key)
        bundle = load_saved_bundle(lat, lon)
        if not meta or not bundle:
            return jsonify(
                {
                    "trained": False,
                    "locationKey": key,
                    "availableModelsCount": len(all_models),
                }
            )
        return jsonify(
            {
                "trained": True,
                "locationKey": key,
                "locationName": bundle["locationName"],
                "bestModelName": bundle["bestModelName"],
                "trainedAt": bundle["trainedAt"],
                "sampleCount": bundle["sampleCount"],
                "trainCount": bundle["trainCount"],
                "testCount": bundle["testCount"],
                "comparisonMetrics": bundle["comparisonMetrics"],
                "targetMetrics": bundle["targetMetrics"],
                "historicalComparison": bundle["historicalComparison"],
                "featureNames": bundle["featureNames"],
                "availableModelsCount": len(all_models),
            }
        )

    return jsonify({"trained": False, "availableModelsCount": len(all_models), "models": all_models})


@prediction_bp.get("/evaluation")
def evaluation():
    try:
        lat, lon = parse_lat_lon(request.args.get("lat"), request.args.get("lon"))
    except ValueError as err:
        return jsonify({"error": str(err)}), 400

    bundle = load_saved_bundle(lat, lon)
    if not bundle:
        return jsonify({"error": "No evaluated ML model found for this location."}), 404

    return jsonify(
        {
            "locationKey": bundle["locationKey"],
            "locationName": bundle["locationName"],
            "bestModelName": bundle["bestModelName"],
            "trainedAt": bundle["trainedAt"],
            "sampleCount": bundle["sampleCount"],
            "trainCount": bundle["trainCount"],
            "testCount": bundle["testCount"],
            "comparisonMetrics": bundle["comparisonMetrics"],
            "targetMetrics": bundle["targetMetrics"],
            "historicalComparison": bundle["historicalComparison"],
        }
    )
