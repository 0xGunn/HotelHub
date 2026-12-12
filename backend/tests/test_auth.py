from datetime import timedelta
from sqlalchemy import select
from app.main import app
from app.core.auth import current_user, hash_password, now
from app.models.user import User, AuthSession

def setup_account(db, client):
    app.dependency_overrides.pop(current_user, None)
    db.add(User(email="operator@hotelhub.local", name="Operator", password_hash=hash_password("Long-password-123"), failed_attempts=0))
    db.commit()

def test_login_session_logout(db, client):
    setup_account(db, client)
    assert client.get("/api/v1/rooms").status_code == 401
    assert client.post("/api/v1/auth/login", json={"email":"operator@hotelhub.local", "password":"wrong"}).status_code == 401
    response = client.post("/api/v1/auth/login", json={"email":"operator@hotelhub.local", "password":"Long-password-123"})
    assert response.status_code == 200
    assert "httponly" in response.headers["set-cookie"].lower()
    assert client.get("/api/v1/auth/me").json()["name"] == "Operator"
    assert client.get("/api/v1/rooms").status_code == 200
    session = db.scalar(select(AuthSession))
    assert session.token_hash != client.cookies.get("hotelhub_session")
    assert client.post("/api/v1/auth/logout").status_code == 204
    assert client.get("/api/v1/auth/me").status_code == 401

def test_expired_session_and_origin(db, client):
    setup_account(db, client)
    body = {"email":"operator@hotelhub.local", "password":"Long-password-123"}
    assert client.post("/api/v1/auth/login", json=body, headers={"Origin":"https://untrusted.example"}).status_code == 403
    assert client.post("/api/v1/auth/login", json=body).status_code == 200
    session = db.scalar(select(AuthSession)); session.expires_at = now()-timedelta(seconds=1); db.commit()
    assert client.get("/api/v1/rooms").status_code == 401

def test_lockout(db, client):
    setup_account(db, client)
    for _ in range(5):
        assert client.post("/api/v1/auth/login", json={"email":"operator@hotelhub.local", "password":"wrong"}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email":"operator@hotelhub.local", "password":"Long-password-123"}).status_code == 429
