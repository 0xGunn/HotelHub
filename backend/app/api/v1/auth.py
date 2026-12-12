import secrets
from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select, delete
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.config import settings
from app.core.auth import COOKIE, current_user, hash_password, verify_password, token_hash, now
from app.models.user import User, AuthSession

router = APIRouter(prefix="/auth", tags=["auth"])
DUMMY_HASH = hash_password(secrets.token_urlsafe(32))
class Login(BaseModel):
    email: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=1, max_length=256)

def profile(user):
    return {"id": user.id, "email": user.email, "name": user.name, "role": "Hotel Manager"}

def check_origin(request):
    origin = request.headers.get("origin")
    if origin and origin not in settings.cors_origin_list:
        raise HTTPException(403, "Origin is not allowed.")

@router.post("/login")
def login(body: Login, request: Request, response: Response, db: Session = Depends(get_db)):
    check_origin(request)
    user = db.scalar(select(User).where(User.email == body.email.strip().lower()).with_for_update())
    valid = verify_password(body.password, user.password_hash if user else DUMMY_HASH)
    if user and user.locked_until and user.locked_until > now():
        raise HTTPException(429, "Too many attempts. Try again in 15 minutes.")
    if not user or not valid:
        if user:
            user.failed_attempts += 1
            if user.failed_attempts >= 5:
                user.locked_until = now() + timedelta(minutes=15)
                user.failed_attempts = 0
            db.commit()
        raise HTTPException(401, "Email or password is incorrect.")
    user.failed_attempts = 0
    user.locked_until = None
    db.execute(delete(AuthSession).where(AuthSession.expires_at <= now()))
    old = request.cookies.get(COOKIE)
    if old:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == token_hash(old)))
    token = secrets.token_urlsafe(32)
    db.add(AuthSession(token_hash=token_hash(token), user_id=user.id, expires_at=now()+timedelta(hours=8)))
    db.commit()
    response.set_cookie(COOKIE, token, httponly=True, secure=settings.session_cookie_secure, samesite="strict", max_age=28800, path="/")
    response.headers["Cache-Control"] = "no-store"
    return profile(user)

@router.get("/me")
def me(response: Response, user: User = Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    return profile(user)

@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    check_origin(request)
    db.execute(delete(AuthSession).where(AuthSession.token_hash == token_hash(request.cookies.get(COOKIE, ""))))
    db.commit()
    response.delete_cookie(COOKIE, path="/")
