"""
Email verification (soft). New sign-ups get a link by email; existing accounts are treated as verified.

  GET  /verify/status           (auth)  -> {verified, email_enabled}
  POST /verify/send             (auth)  -> {ok, email_enabled}   (resend, rate limited)
  POST /verify/confirm {token}  (public)-> {ok}

Unverified accounts can use the app. Only creating a Classroom (as a teacher) needs a verified email.
"""
import os, time, hashlib, secrets
import db
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from auth import check_rate
from mailer import send_mail, mail_configured

TTL = 48 * 3600


def _ensure():
    c = db.connect("main")
    try:
        c.execute(db.ddl("create table if not exists email_verify(\"user\" text primary key, token_hash text, verified int, sent real)"))
        c.commit()
    finally:
        c.close()


def _h(t): return hashlib.sha256(t.encode()).hexdigest()


def is_verified(uid):
    """No row = account existed before verification was introduced -> verified."""
    c = db.connect("main")
    try:
        row = c.execute('select verified from email_verify where "user"=?', (str(uid),)).fetchone()
    except Exception:
        return True
    finally:
        c.close()
    return True if row is None else bool(row[0])


def start(user):
    """Create a fresh token for this user (unverified) and return the raw token."""
    token = secrets.token_urlsafe(24); uid = str(user["id"]); c = db.connect("main")
    try:
        row = c.execute('select verified from email_verify where "user"=?', (uid,)).fetchone()
        if row and row[0]: return None
        if row: c.execute('update email_verify set token_hash=?, sent=? where "user"=?', (_h(token), time.time(), uid))
        else: c.execute('insert into email_verify("user",token_hash,verified,sent) values(?,?,?,?)', (uid, _h(token), 0, time.time()))
        c.commit()
    finally:
        c.close()
    return token


def mail_for(user, token):
    base = (os.getenv("FRONTEND_URL") or "http://localhost:5173").rstrip("/")
    return ("Verify your MindLearn AI email",
            f"Hi {user['name']},\n\nWelcome to MindLearn AI! Please confirm this is your email address:\n\n{base}/#/verify/{token}\n\n"
            "The link works for 48 hours. If you didn't sign up, you can ignore this email.\n")


class ConfirmIn(BaseModel):
    token: str


def build_verify_router(get_current_user):
    r = APIRouter()
    _ensure()

    @r.get("/verify/status")
    def status(user=Depends(get_current_user)):
        return {"verified": is_verified(user["id"]), "email_enabled": mail_configured()}

    @r.post("/verify/send")
    def resend(user=Depends(get_current_user)):
        check_rate(f"verify-send:{user['id']}", 3, 3600, "verification emails")
        token = start(user)
        if token is None: return {"ok": True, "already": True, "email_enabled": mail_configured()}
        s, body = mail_for(user, token)
        ok = send_mail(user["email"], s, body) if mail_configured() else False
        return {"ok": True, "sent": bool(ok), "email_enabled": mail_configured()}

    @r.post("/verify/confirm")
    def confirm(b: ConfirmIn, request: Request):
        ip = request.headers.get("x-forwarded-for", request.client.host if request.client else "x").split(",")[0].strip()
        check_rate(f"verify-confirm:{ip}", 30, 3600, "attempts")
        if len(b.token) < 16 or len(b.token) > 80: raise HTTPException(400, "This link is not valid.")
        c = db.connect("main")
        try:
            row = c.execute("select \"user\", sent from email_verify where token_hash=? and verified=0", (_h(b.token),)).fetchone()
            if not row or time.time() - (row[1] or 0) > TTL: raise HTTPException(400, "This link is invalid or expired. Open the app and tap 'Resend'.")
            c.execute('update email_verify set verified=1, token_hash=\'\' where "user"=?', (row[0],)); c.commit()
        finally:
            c.close()
        return {"ok": True}

    return r
