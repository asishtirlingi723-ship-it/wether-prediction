import logging
from flask import Flask, jsonify
from flask_cors import CORS
from config import Config
from database.db import init_db
from routes.favorites import favorites_bp
from routes.geocoding import geocoding_bp
from routes.prediction import prediction_bp
from routes.weather import weather_bp


def create_app() -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    CORS(app, resources={r"/api/*": {"origins": Config.CORS_ORIGINS}})
    init_db()

    app.register_blueprint(weather_bp, url_prefix="/api/weather")
    app.register_blueprint(geocoding_bp, url_prefix="/api/weather")
    app.register_blueprint(prediction_bp, url_prefix="/api/ml")
    app.register_blueprint(favorites_bp, url_prefix="/api")

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok", "service": "SkyCast Flask ML Backend"})

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=Config.PORT, debug=Config.DEBUG)
