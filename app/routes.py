# app/routes.py
from flask import Blueprint, render_template, Response, request
from .models import RepairLog
from . import db
import math

bp = Blueprint("main", __name__)

@bp.route("/")
def index():
    return render_template("index.html", title="Tool 수리상태 모니터링")

def _format_duration(sec: int) -> str:
    h = sec // 3600
    m = (sec % 3600) // 60
    s = sec % 60
    return f"{h}:{m:02d}:{s:02d}" if h > 0 else f"{m}:{s:02d}"

@bp.get("/export/csv")
def export_csv():
    # 쿼리필터가 필요하면 since, until(ms) 파라미터로 확장 가능
    logs = RepairLog.query.order_by(RepairLog.id.asc()).all()

    # CSV 본문 생성 (UTF-8 BOM 포함)
    header = "zone,machine_id,done_at_kst,back_to_idle_kst,duration_sec,duration_hms\r\n"
    lines = []
    for l in logs:
        cols = [
            l.zone or "",
            l.machine_id or "",
            l.done_at_kst or "",
            l.back_to_idle_kst or "",
            str(l.duration_sec or 0),
            _format_duration(l.duration_sec or 0),
        ]
        # 간단 CSV escape
        row = ",".join([f"\"{c.replace('\"','\"\"')}\"" if any(x in str(c) for x in [",","\"","\n","\r"]) else str(c) for c in cols])
        lines.append(row)

    data = "\uFEFF" + header + "\r\n".join(lines)
    return Response(
        data,
        mimetype="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=repair_logs.csv"},
    )

@bp.get("/export/txt")
def export_txt():
    logs = RepairLog.query.order_by(RepairLog.id.asc()).all()
    header = "zone\tmachine_id\tdone_at_kst\tback_to_idle_kst\tduration_sec\tduration_hms"
    lines = []
    for l in logs:
        line = "\t".join([
            l.zone or "",
            l.machine_id or "",
            l.done_at_kst or "",
            l.back_to_idle_kst or "",
            str(l.duration_sec or 0),
            _format_duration(l.duration_sec or 0),
        ])
        lines.append(line)

    data = header + "\r\n" + "\r\n".join(lines)
    return Response(
        data,
        mimetype="text/plain; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=repair_logs.txt"},
    )

@bp.route("/logs")
def logs_page():
    """정비 이력 조회 페이지 (페이지네이션 포함)"""
    try:
        page = max(1, int(request.args.get("page", 1)))
    except Exception:
        page = 1
    per_page = 100

    q = RepairLog.query.order_by(RepairLog.id.desc())
    total = q.count()
    rows = q.limit(per_page).offset((page-1)*per_page).all()
    pages = max(1, math.ceil(total / per_page))

    return render_template(
        "logs.html",
        title="정비 이력 조회",
        rows=rows,
        page=page,
        pages=pages,
        per_page=per_page,
        total=total
    )
