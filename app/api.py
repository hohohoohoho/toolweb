# app/api.py
from flask import Blueprint, request, jsonify
from . import db
from .models import Machine, RepairLog
from datetime import datetime, timezone
import math

api_bp = Blueprint("api", __name__)

def now_ms() -> int:
    return int(datetime.now(tz=timezone.utc).timestamp() * 1000)

def fmt_kst_from_ms(ms: int | None) -> str:
    if not ms:
        return ""
    dt_utc = datetime.fromtimestamp(ms / 1000, tz=timezone.utc)
    # 문자열만 필요하므로 KST(+9) 변환은 간단히
    dt_kst = dt_utc.astimezone()  # 서버 로컬이 KST라면 바로 변환됨
    return dt_kst.strftime("%Y-%m-%d %H:%M")

@api_bp.get("/status")
def get_status():
    """모든 장비 상태 조회"""
    rows = Machine.query.order_by(Machine.zone.asc(), Machine.id.asc()).all()
    machines = []
    for m in rows:
        state = m.state if m.state in {"idle","noplanned","repair","done","otherstop"} else "idle"
        machines.append({
            "id": m.id,
            "zone": m.zone,
            "state": state,
            "done_at_ms": m.done_at_ms
        })
    return jsonify({"machines": machines})

@api_bp.post("/update")
def update_state():
    """상태 변경: 서버가 시각 갱신"""
    j = request.get_json(silent=True) or {}
    mid = j.get("machine_id")
    nxt = j.get("next_state")

    if not mid or nxt not in {"idle", "noplanned", "repair", "done","otherstop"}:
        return jsonify({"ok": False, "error": "invalid parameters"}), 400

    m = Machine.query.get(mid)
    if not m:
        return jsonify({"ok": False, "error": "machine not found"}), 404

    prev = m.state
    now = now_ms()

    # 완료 → 가동중 : 로그 기록
    if prev == "done" and nxt == "idle":
        duration_sec = 0
        if m.done_at_ms:
            duration_sec = max(0, math.floor((now - int(m.done_at_ms)) / 1000))

        db.session.add(RepairLog(
            zone=m.zone,
            machine_id=m.id,
            done_at_ms=int(m.done_at_ms or now),
            back_to_idle_ms=now,
            duration_sec=duration_sec,
            done_at_kst=fmt_kst_from_ms(m.done_at_ms or now),
            back_to_idle_kst=fmt_kst_from_ms(now),
        ))
        m.done_at_ms = None

    # 완료 진입 시 현재 시각 기록
    elif nxt == "done":
        m.done_at_ms = now

    # 그 외 상태에서는 완료 시각 제거
    else:
        m.done_at_ms = None

    m.state = nxt
    db.session.commit()

    return jsonify({
        "ok": True,
        "machine": {
            "id": m.id,
            "zone": m.zone,
            "state": m.state,
            "done_at_ms": m.done_at_ms
        }
    })

@api_bp.post("/logs/clear")
def clear_logs():
    """RepairLog 전체 삭제 (용량 정리용)"""
    try:
        deleted = db.session.query(RepairLog).delete()
        db.session.commit()
        return jsonify({"ok": True, "deleted": deleted})
    except Exception as e:
        db.session.rollback()
        return jsonify({"ok": False, "error": str(e)}), 500
