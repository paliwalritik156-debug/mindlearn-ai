"""All /auth/* endpoints. Included from main.py."""
import logging
import os
from typing import Callable, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel

import auth
from mailer import send_mail, mail_configured

log = logging.getLogger("mindlearn.auth")


def client_ip(req: Request) -> str:
    fwd = req.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return req.client.host if req.client else "unknown"


class RegisterBody(BaseModel):
    name: str
    email: str
    password: str


class CodeBody(BaseModel):
    email: str
    code: str


class LoginBody(BaseModel):
    email: str
    password: str


class ForgotBody(BaseModel):
    email: str


class ResetBody(BaseModel):
    token: str
    password: str


class ChangeBody(BaseModel):
    old_password: str
    new_password: str


class DeleteBody(BaseModel):
    password: str


def build_auth_router(purge_user_data: Optional[Callable] = None, on_register: Optional[Callable] = None) -> APIRouter:
    r = APIRouter(prefix="/auth")

    def pack(user):
        return {"access_token": auth.create_access_token(user["id"]), "token_type": "bearer",
                "user": {"id": user["id"], "name": user["name"], "email": user["email"]}}

    def code_mail(name, code):
        return ("Your MindLearn AI verification code",
                f"Hi {name},\n\nYour verification code is {code}\n\nIt works for 15 minutes. Enter it on the sign-up page to finish creating your account.\n\nIf you didn't try to sign up, you can ignore this email.\n\n- MindLearn AI")

    @r.post("/register")
    def register(body: RegisterBody, req: Request):
        auth.check_rate("reg:" + client_ip(req), 10, 3600, "sign-up attempts")
        if not mail_configured():
            # no mail service (local/dev): fall back to direct sign-up
            return pack(auth.create_user(body.name, body.email, body.password))
        email, name, code = auth.start_signup(body.name, body.email, body.password)
        s, t = code_mail(name, code)
        ok = False
        try:
            ok = send_mail(email, s, t)
        except Exception as e:
            log.error("signup code email failed: %s", e)
        if not ok:
            auth.cancel_signup(email)
            raise HTTPException(status_code=503, detail="We couldn't send the verification email. Please try again in a minute.")
        return {"pending": True, "email": email}

    @r.post("/register-verify")
    def register_verify(body: CodeBody, req: Request):
        auth.check_rate("regv:" + client_ip(req), 30, 3600, "verification attempts")
        return pack(auth.finish_signup(body.email, body.code))

    @r.post("/register-resend")
    def register_resend(body: ForgotBody, req: Request):
        email = (body.email or "").lower().strip()
        auth.check_rate("regr-ip:" + client_ip(req), 10, 3600, "resend requests")
        auth.check_rate("regr-em:" + email, 5, 3600, "resend requests")
        got = auth.resend_signup(email)
        if not got:
            raise HTTPException(status_code=400, detail="This sign-up has expired. Please start again.")
        email, name, code = got
        s, t = code_mail(name, code)
        try:
            ok = send_mail(email, s, t)
        except Exception:
            ok = False
        if not ok:
            raise HTTPException(status_code=503, detail="We couldn't send the email. Please try again in a minute.")
        return {"pending": True, "email": email}

    @r.post("/login")
    def login(body: LoginBody, req: Request):
        email = (body.email or "").lower().strip()
        auth.check_rate("login-ip:" + client_ip(req), 40, 900, "sign-in attempts")
        auth.check_rate("login-em:" + email, 8, 900, "sign-in attempts")
        user = auth.authenticate_user(email, body.password)
        if not user:
            raise HTTPException(status_code=401, detail="Incorrect email or password")
        return pack(user)

    @r.get("/me")
    def me(user: dict = Depends(auth.get_current_user)):
        return {"user": user}

    @r.post("/forgot")
    def forgot(body: ForgotBody, req: Request, bg: BackgroundTasks):
        email = (body.email or "").lower().strip()
        auth.check_rate("forgot-ip:" + client_ip(req), 10, 3600, "reset requests")
        auth.check_rate("forgot-em:" + email, 3, 3600, "reset requests")
        made = auth.make_reset_token(email)
        if made:
            token, user = made
            base = (os.getenv("FRONTEND_URL") or "http://localhost:5173").rstrip("/")
            link = f"{base}/#/reset?token={token}"
            bg.add_task(send_mail, user["email"], "Reset your MindLearn AI password",
                        f"Hi {user['name']},\n\nSomeone (hopefully you) asked to reset your MindLearn AI password.\n"
                        f"Open this link within {auth.RESET_TOKEN_MINUTES} minutes:\n\n{link}\n\n"
                        "If this wasn't you, ignore this email. Your password stays the same.\n")
        # same answer whether or not the email exists (no account enumeration)
        return {"ok": True, "message": "If an account exists for that email, a reset link is on its way.", "email_enabled": mail_configured()}

    @r.post("/reset")
    def reset(body: ResetBody, req: Request):
        auth.check_rate("reset-ip:" + client_ip(req), 20, 3600, "attempts")
        return pack(auth.reset_password(body.token, body.password))

    @r.post("/change-password")
    def change(body: ChangeBody, user: dict = Depends(auth.get_current_user)):
        auth.check_rate("chg:" + str(user["id"]), 6, 3600, "attempts")
        auth.change_password(user["id"], body.old_password, body.new_password)
        return pack(user)  # fresh token; all old sessions stop working

    @r.post("/delete-account")
    def delete_account(body: DeleteBody, user: dict = Depends(auth.get_current_user)):
        auth.check_rate("del:" + str(user["id"]), 5, 3600, "attempts")
        auth.delete_user(user["id"], body.password)
        if purge_user_data:
            try:
                purge_user_data(user["id"], user["email"])
            except Exception as e:
                log.error("purge after delete failed: %s", e)
        return {"ok": True}

    return r
