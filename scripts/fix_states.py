# scripts/fix_states.py
from app import create_app, db
from app.models import Machine

VALID = {"idle","noplanned","repair","done"}

app = create_app()
with app.app_context():
    bad = Machine.query.filter(~Machine.state.in_(VALID)).all()
    for m in bad:
        m.state = "idle"
        m.done_at_ms = None
    db.session.commit()
    print(f"fixed {len(bad)} machines")
