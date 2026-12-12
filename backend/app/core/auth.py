import hashlib
import hmac
import secrets
from datetime import datetime, timezone
from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.user import User, AuthSession

COOKIE = "hotelhub_session"
def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)
def hash_password(password):
    salt = secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1).hex()
    return salt + ":" + digest

def verify_password(password, stored):
    salt, expected = stored.split(":")
    actual = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1).hex()
    return hmac.compare_digest(actual, expected)

def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()

def current_user(request: Request, db: Session = Depends(get_db)):
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        from app.core.config import settings
        origin = request.headers.get("origin")
        if origin and origin not in settings.cors_origin_list:
            raise HTTPException(403, "Origin is not allowed.")
    token = request.cookies.get(COOKIE, "")
    session = db.get(AuthSession, token_hash(token)) if token else None
    if not session or session.expires_at <= now():
        raise HTTPException(401, "Please sign in to continue.")
    user = db.get(User, session.user_id)
    if not user:
        raise HTTPException(401, "Please sign in to continue.")
    return user
