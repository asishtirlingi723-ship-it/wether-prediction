from typing import Dict, List, Tuple
import numpy as np
import pandas as pd

FEATURE_COLUMNS: List[str] = [
    "temperature",
    "humidity",
    "pressure",
    "wind_speed",
    "wind_dir_sin",
    "wind_dir_cos",
    "precipitation",
    "cloud_cover",
    "solar_radiation",
    "hour_sin",
    "hour_cos",
    "month_sin",
    "month_cos",
    "season_norm",
    "temp_lag_1h",
    "temp_lag_3h",
    "temp_lag_6h",
    "temp_lag_24h",
    "pressure_diff_3h",
    "humidity_lag_3h",
]


def prepare_weather_dataframe(observations: List[Dict]) -> pd.DataFrame:
    """Clean historical observations, handle missing values, and engineer time-series features."""
    df = pd.DataFrame(observations)
    if df.empty:
        return df

    df = df.rename(
        columns={
            "windSpeed": "wind_speed",
            "windDirection": "wind_direction",
            "cloudCover": "cloud_cover",
            "solarRadiation": "solar_radiation",
        }
    )

    numeric_cols = [
        "temperature",
        "humidity",
        "pressure",
        "wind_speed",
        "wind_direction",
        "precipitation",
        "cloud_cover",
        "solar_radiation",
    ]
    for col in numeric_cols:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    df["time_dt"] = pd.to_datetime(df["time"], errors="coerce")
    df = df.dropna(subset=["time_dt"]).sort_values("time_dt").reset_index(drop=True)

    # Forward-fill short sensor gaps up to 2 hours, then drop remaining incomplete core rows
    df[["temperature", "humidity", "pressure", "wind_speed"]] = (
        df[["temperature", "humidity", "pressure", "wind_speed"]].ffill(limit=2)
    )
    df = df.dropna(subset=["temperature", "humidity", "pressure", "wind_speed"]).reset_index(drop=True)

    df["wind_direction"] = df["wind_direction"].ffill().fillna(180.0)
    df["precipitation"] = df["precipitation"].fillna(0.0)
    df["cloud_cover"] = df["cloud_cover"].ffill().fillna(50.0)
    df["solar_radiation"] = df["solar_radiation"].fillna(0.0)

    # Cyclical wind direction encoding
    wind_rad = np.deg2rad(df["wind_direction"].to_numpy())
    df["wind_dir_sin"] = np.sin(wind_rad)
    df["wind_dir_cos"] = np.cos(wind_rad)

    # Time-based cyclical features
    hour = df["time_dt"].dt.hour.to_numpy()
    month = df["time_dt"].dt.month.to_numpy()
    df["hour_sin"] = np.sin(2.0 * np.pi * hour / 24.0)
    df["hour_cos"] = np.cos(2.0 * np.pi * hour / 24.0)
    df["month_sin"] = np.sin(2.0 * np.pi * (month - 1) / 12.0)
    df["month_cos"] = np.cos(2.0 * np.pi * (month - 1) / 12.0)
    df["season_norm"] = ((month % 12) // 3) / 3.0

    # Historical lag features
    df["temp_lag_1h"] = df["temperature"].shift(1)
    df["temp_lag_3h"] = df["temperature"].shift(3)
    df["temp_lag_6h"] = df["temperature"].shift(6)
    df["temp_lag_24h"] = df["temperature"].shift(24)
    df["pressure_diff_3h"] = df["pressure"] - df["pressure"].shift(3)
    df["humidity_lag_3h"] = df["humidity"].shift(3)

    # Supervised next-hour targets (t + 1h)
    df["target_temperature"] = df["temperature"].shift(-1)
    df["target_humidity"] = df["humidity"].shift(-1)
    df["target_precipitation"] = df["precipitation"].shift(-1)
    df["target_wind_speed"] = df["wind_speed"].shift(-1)
    df["target_time"] = df["time"].shift(-1)

    df = df.dropna(
        subset=FEATURE_COLUMNS
        + [
            "target_temperature",
            "target_humidity",
            "target_precipitation",
            "target_wind_speed",
        ]
    ).reset_index(drop=True)

    return df


def chronological_split(
    df: pd.DataFrame, train_ratio: float = 0.8
) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """Chronological train/test split strictly preserving temporal order to prevent leakage."""
    split_idx = int(len(df) * train_ratio)
    return df.iloc[:split_idx].copy(), df.iloc[split_idx:].copy()
