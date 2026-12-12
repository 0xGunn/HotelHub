"""Create an operator: python -m app.scripts.create_admin (interactive password)."""
import argparse
import getpass
import os
from sqlalchemy import select
from app.core.database import SessionLocal
from app.core.auth import hash_password
from app.models.user import User

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--email", default="admin@hotelhub.local")
    parser.add_argument("--name", default="HotelHub Administrator")
    args = parser.parse_args()
    password = os.environ.get("HOTELHUB_ADMIN_PASSWORD") or getpass.getpass("Password (12+ characters): ")
    if len(password) < 12:
        raise SystemExit("Use at least 12 characters.")
    with SessionLocal() as db:
        email = args.email.strip().lower()
        if db.scalar(select(User).where(User.email == email)):
            raise SystemExit("Account already exists; unchanged.")
        db.add(User(email=email, name=args.name, password_hash=hash_password(password), failed_attempts=0))
        db.commit()
        print("Created account:", email)

if __name__ == "__main__":
    main()
