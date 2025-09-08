# app/models.py
from . import db
from datetime import datetime

class Machine(db.Model):
    __tablename__ = "machines"
    id = db.Column(db.String(16), primary_key=True)
    zone = db.Column(db.String(8), index=True)
    state = db.Column(db.String(16), default="idle", index=True)  # idle/noplanned/repair/done
    done_at_ms = db.Column(db.Integer)  # 완료 시각 (UTC 기준 ms)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class RepairLog(db.Model):
    __tablename__ = "repair_logs"
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    zone = db.Column(db.String(8), index=True)
    machine_id = db.Column(db.String(16), index=True)
    done_at_ms = db.Column(db.Integer, nullable=False)
    back_to_idle_ms = db.Column(db.Integer, nullable=False)
    duration_sec = db.Column(db.Integer, nullable=False)
    done_at_kst = db.Column(db.String(20))      # 보기용 KST 문자열
    back_to_idle_kst = db.Column(db.String(20))
