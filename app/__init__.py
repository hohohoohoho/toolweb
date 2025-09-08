# app/__init__.py
from flask import Flask
from flask_sqlalchemy import SQLAlchemy
import os

db = SQLAlchemy()

def create_app():
    app = Flask(__name__)

    # ===== DB 설정 =====
    BASE_DIR = os.path.abspath(os.path.dirname(os.path.dirname(__file__)))
    DB_PATH = os.path.join(BASE_DIR, "app.db")
    app.config["SQLALCHEMY_DATABASE_URI"] = os.getenv("DATABASE_URL", f"sqlite:///{DB_PATH}")
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    app.config["JSON_AS_ASCII"] = False

    db.init_app(app)

    # ===== 블루프린트 =====
    from .routes import bp as web_bp
    from .api import api_bp

    app.register_blueprint(web_bp)
    app.register_blueprint(api_bp, url_prefix="/api")

    # ===== 초기화 & 시드 =====
    with app.app_context():
        from .models import Machine
        db.create_all()
        if Machine.query.count() == 0:
            zone_configs = [
                ("A", 15), ("B", 15), ("C", 15),
                ("D", 15), ("E", 13), ("F", 12),
                ("G", 12), ("H", 12), ("J", 12),
            ]
            for zone, count in zone_configs:
                for i in range(1, count + 1):
                    mid = f"{zone}-{str(i).zfill(2)}"
                    db.session.add(Machine(id=mid, zone=zone, state="idle"))
            db.session.commit()

    return app
