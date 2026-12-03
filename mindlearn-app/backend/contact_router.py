"""Public contact form. POST /contact -> saved in the database and emailed to the site owner.
The owner's address comes from env CONTACT_TO (falls back to the first ADMIN_EMAILS entry) and is never sent to the browser."""
import os, re, time, logging, threading
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
import db
from auth import check_rate

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")

log = logging.getLogger("mindlearn.contact")


def _client_ip(req: Request) -> str:
    fwd = req.headers.get("x-forwarded-for")
    return fwd.split(",")[0].strip() if fwd else (req.client.host if req.client else "unknown")


def owner_email() -> str:
    to = (os.getenv("CONTACT_TO") or "").strip()
    if to:
        return to
    admins = [e.strip() for e in os.getenv("ADMIN_EMAILS", "").split(",") if e.strip()]
    return admins[0] if admins else ""


class ContactIn(BaseModel):
    name: str
    email: str
    message: str
    website: str = ""     # honeypot: real people leave it empty


def build_contact_router() -> APIRouter:
    r = APIRouter()

    @r.post("/contact")
    def contact(body: ContactIn, request: Request):
        if body.website.strip():
            return {"ok": True}                      # a bot filled the hidden field: pretend it worked
        name = " ".join((body.name or "").split())[:80]
        email = (body.email or "").strip().lower()
        msg = (body.message or "").strip()
        if not name: raise HTTPException(status_code=400, detail="Please tell us your name.")
        if len(email) > 254 or not EMAIL_RE.match(email): raise HTTPException(status_code=400, detail="Enter a valid email so we can reply.")
        if len(msg) < 10: raise HTTPException(status_code=400, detail="Please write a few more words (at least 10 characters).")
        if len(msg) > 3000: raise HTTPException(status_code=400, detail="That message is too long. Please keep it under 3000 characters.")
        check_rate("contact:" + _client_ip(request), 5, 3600, "messages")
        c = db.connect("main")
        try:
            c.execute('insert into feedback("user", email, kind, message, page, ua, created) values(?,?,?,?,?,?,?)',
                      ("", email, "contact", f"{name}: {msg}", "contact", (request.headers.get("user-agent") or "")[:200], time.time()))
            c.commit()
        finally:
            c.close()
        to = owner_email()
        def notify():
            try:
                import mailer
                if to and mailer.mail_configured():
                    mailer.send_mail(to, f"[MindLearn contact] {name}", f"From: {name} <{email}>\n\n{msg}", reply_to=email)
            except Exception:
                log.warning("contact mail failed", exc_info=True)
        threading.Thread(target=notify, daemon=True).start()
        return {"ok": True}

    return r
