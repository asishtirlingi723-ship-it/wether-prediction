from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Tuple
import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from config import Config
from database.db import save_ml_model_metadata
from ml.evaluate import compute_regression_metrics
from ml.preprocessing import FEATURE_COLUMNS, chronological_split, prepare_weather_dataframe
from services.historical_service import fetch_historical_observations
from utils.helpers import sanitize_location_key


def _build_candidate_models() -> Dict[str, Any]:
    return {
        "Linear Regression": Pipeline(
            [("scaler", StandardScaler()), ("regressor", Ridge(alpha=1.5))]
        ),
        "Random Forest": RandomForestRegressor(
            n_estimators=120, max_depth=10, min_samples_leaf=4, random_state=42, n_jobs=-1
        ),
        "Gradient Boosting": GradientBoostingRegressor(
            n_estimators=120, learning_rate=0.08, max_depth=4, random_state=42
        ),
    }


def _train_best_for_target(
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_test: np.ndarray,
    y_test: np.ndarray,
    fixed_model_name: str | None = None,
) -> Tuple[str, Any, Dict[str, Any], list, np.ndarray, np.ndarray]:
    candidates = _build_candidate_models()
    all_metrics = []
    fitted = {}
    preds_map = {}

    for name, estimator in candidates.items():
        if fixed_model_name and name != fixed_model_name:
            continue
        estimator.fit(X_train, y_train)
        preds = estimator.predict(X_test)
        metrics = compute_regression_metrics(y_test, preds, name)
        all_metrics.append(metrics)
        fitted[name] = estimator
        preds_map[name] = preds

    if fixed_model_name:
        return (
            fixed_model_name,
            fitted[fixed_model_name],
            all_metrics[0],
            all_metrics,
            preds_map[fixed_model_name],
            preds_map[fixed_model_name],
        )

    best_metric = min(all_metrics, key=lambda m: m["rmse"])
    best_name = str(best_metric["modelName"])
    linear_preds = preds_map.get("Linear Regression", preds_map[best_name])
    return (
        best_name,
        fitted[best_name],
        best_metric,
        all_metrics,
        preds_map[best_name],
        linear_preds,
    )


def train_models_for_location(
    lat: float, lon: float, location_name: str, days_back: int = 90
) -> Dict[str, Any]:
    hist = fetch_historical_observations(lat, lon, days_back=days_back)
    df = prepare_weather_dataframe(hist["observations"])

    if len(df) < 96:
        return {
            "status": "insufficient_data",
            "message": f"Only {len(df)} clean historical observations available (minimum 96 required).",
            "observationCount": int(len(df)),
        }

    train_df, test_df = chronological_split(df, train_ratio=0.8)
    X_train = train_df[FEATURE_COLUMNS].to_numpy()
    X_test = test_df[FEATURE_COLUMNS].to_numpy()

    best_name, temp_model, temp_metrics, comparison_metrics, best_temp_preds, linear_temp_preds = (
        _train_best_for_target(
            X_train,
            train_df["target_temperature"].to_numpy(),
            X_test,
            test_df["target_temperature"].to_numpy(),
        )
    )

    _, hum_model, hum_metrics, _, _, _ = _train_best_for_target(
        X_train,
        train_df["target_humidity"].to_numpy(),
        X_test,
        test_df["target_humidity"].to_numpy(),
        fixed_model_name=best_name,
    )
    _, precip_model, precip_metrics, _, _, _ = _train_best_for_target(
        X_train,
        train_df["target_precipitation"].to_numpy(),
        X_test,
        test_df["target_precipitation"].to_numpy(),
        fixed_model_name=best_name,
    )
    _, wind_model, wind_metrics, _, _, _ = _train_best_for_target(
        X_train,
        train_df["target_wind_speed"].to_numpy(),
        X_test,
        test_df["target_wind_speed"].to_numpy(),
        fixed_model_name=best_name,
    )

    slice_start = max(0, len(test_df) - 48)
    test_times = test_df["target_time"].iloc[slice_start:].tolist()
    y_temp_test = test_df["target_temperature"].iloc[slice_start:].to_numpy()
    best_slice = best_temp_preds[slice_start:]
    linear_slice = linear_temp_preds[slice_start:]

    historical_comparison = [
        {
            "time": str(t),
            "label": f"{str(t)[5:10]} {str(t)[11:16]}",
            "actualTemp": round(float(y_temp_test[i]), 2),
            "predictedTemp": round(float(best_slice[i]), 2),
            "linearTemp": round(float(linear_slice[i]), 2),
        }
        for i, t in enumerate(test_times)
    ]

    location_key = sanitize_location_key(lat, lon)
    trained_at = datetime.now(timezone.utc).isoformat()
    models_dir = Path(Config.MODELS_DIR)
    models_dir.mkdir(parents=True, exist_ok=True)
    model_path = models_dir / f"{location_key}.joblib"

    bundle = {
        "locationKey": location_key,
        "locationName": location_name,
        "trainedAt": trained_at,
        "startDate": hist["startDate"],
        "endDate": hist["endDate"],
        "sampleCount": int(len(df)),
        "trainCount": int(len(train_df)),
        "testCount": int(len(test_df)),
        "bestModelName": best_name,
        "featureNames": FEATURE_COLUMNS,
        "comparisonMetrics": comparison_metrics,
        "targetMetrics": {
            "temperature": temp_metrics,
            "humidity": hum_metrics,
            "precipitation": precip_metrics,
            "windSpeed": wind_metrics,
        },
        "historicalComparison": historical_comparison,
        "models": {
            "temperature": temp_model,
            "humidity": hum_model,
            "precipitation": precip_model,
            "windSpeed": wind_model,
        },
    }

    joblib.dump(bundle, model_path)

    save_ml_model_metadata(
        location_key=location_key,
        location_name=location_name,
        best_model=best_name,
        trained_at=trained_at,
        sample_count=int(len(df)),
        train_count=int(len(train_df)),
        test_count=int(len(test_df)),
        metrics={"comparisonMetrics": comparison_metrics, "targetMetrics": bundle["targetMetrics"]},
        model_path=str(model_path),
    )

    return {
        "status": "trained",
        "bestModelName": best_name,
        "trainedAt": trained_at,
        "startDate": hist["startDate"],
        "endDate": hist["endDate"],
        "sampleCount": bundle["sampleCount"],
        "trainCount": bundle["trainCount"],
        "testCount": bundle["testCount"],
        "comparisonMetrics": comparison_metrics,
        "targetMetrics": bundle["targetMetrics"],
        "historicalComparison": historical_comparison,
        "featureNames": FEATURE_COLUMNS,
    }
