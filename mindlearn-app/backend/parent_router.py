"""
Parent link: a private, revocable link where a parent/mentor can see a weekly progress snapshot, with no login.

  POST   /parent/link   {snapshot}  -> {token}   (creates or refreshes the student's link)
  DELETE /parent/link               -> {ok}      (stop sharing; the old link stops working)
  GET    /parent/{token}            -> {snapshot, updated}   (public, rate-limited)

The snapshot holds only: first name, 7-day action/quiz counts, average quiz score, streak, 7 daily counts and up to 5 weak topics.
No email, chat, documents or answers. The student's browser builds the snapshot and can revoke the link anytime.
"""
import json, re, time, secrets
import db
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from auth import check_rate


def _ensure():
    c = db.connect("main")
    try:
        c.execute(db.ddl("create table if not exists parent_links(token text primary key, \"user\" text unique, data text, updated real)"))
        c.commit()
    finally:
        c.close()


def sanitize(s):
    name = re.sub(r"[<>&\"'`]", "", str(s.get("name", "Student"))).strip()[:24] or "Student"
    def n(x, hi=100000):
        try: return max(0, min(int(x), hi))
        except Exception: return 0
    avg = s.get("avg"); avg = None if avg is None else n(avg, 100)
    days = [n(x, 5000) for x in (s.get("days") or [])[:7]]
    weak = [{"topic": re.sub(r"[<>&\"'`]", "", str(w.get("topic", "")))[:40], "acc": n(w.get("acc"), 100)} for w in (s.get("weak") or [])[:5] if isinstance(w, dict)]
    return {"name": name, "actions": n(s.get("actions")), "quizzes": n(s.get("quizzes")), "streak": n(s.get("streak"), 3650), "avg": avg, "days": days, "weak": weak}


class LinkIn(BaseModel):
    snapshot: dict


def build_parent_router(get_current_user):
    r = APIRouter()
    _ensure()

    @r.post("/parent/link")
    def link(b: LinkIn, user=Depends(get_current_user)):
        uid = str(user.get("id") or user.get("email")); check_rate(f"parent-link:{uid}", 60, 3600, "updates")
        data = json.dumps(sanitize(b.snapshot)); c = db.connect("main")
        try:
            row = c.execute('select token from parent_links where "user"=?', (uid,)).fetchone()
            if row:
                token = row[0]; c.execute("update parent_links set data=?, updated=? where token=?", (data, time.time(), token))
            else:
                token = secrets.token_urlsafe(12)
                c.execute('insert into parent_links(token,"user",data,updated) values(?,?,?,?)', (token, uid, data, time.time()))
            c.commit()
        finally:
            c.close()
        return {"token": token}

    @r.delete("/parent/link")
    def revoke(user=Depends(get_current_user)):
        uid = str(user.get("id") or user.get("email")); c = db.connect("main")
        try:
            c.execute('delete from parent_links where "user"=?', (uid,)); c.commit()
        finally:
            c.close()
        return {"ok": True}

    @r.get("/parent/{token}")
    def view(token: str, request: Request):
        ip = request.headers.get("x-forwarded-for", request.client.host if request.client else "x").split(",")[0].strip()
        check_rate(f"parent-view:{ip}", 120, 3600, "views")
        if not re.fullmatch(r"[A-Za-z0-9_\-]{8,32}", token): raise HTTPException(404, "Link not found.")
        c = db.connect("main")
        try:
            row = c.execute("select data, updated from parent_links where token=?", (token,)).fetchone()
        finally:
            c.close()
        if not row: raise HTTPException(404, "This link is not active any more.")
        return {"snapshot": json.loads(row[0]), "updated": row[1]}

    return r
