import hmac
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from .config import settings

_ph = PasswordHasher()


def hash_password(p: str) -> str:
    return _ph.hash(p)


def verify_password(p: str, h: str) -> bool:
    try:
        return _ph.verify(h, p)
    except VerifyMismatchError:
        return False


def make_token(user_id: int) -> str:
    exp = datetime.now(timezone.utc) + timedelta(hours=settings.jwt_expire_hours)
    return jwt.encode({"sub": str(user_id), "exp": exp}, settings.secret_key, algorithm="HS256")


def decode_token(token: str) -> int | None:
    try:
        return int(jwt.decode(token, settings.secret_key, algorithms=["HS256"])["sub"])
    except Exception:
        return None


def make_admin_token() -> str:
    """The admin's token: its subject is not a user id, so decode_token() rejects it and no owner route accepts it."""
    exp = datetime.now(timezone.utc) + timedelta(hours=settings.jwt_expire_hours)
    return jwt.encode({"sub": "admin", "exp": exp}, settings.secret_key, algorithm="HS256")


def is_admin_token(token: str | None) -> bool:
    try:
        return bool(token) and jwt.decode(token, settings.secret_key, algorithms=["HS256"]).get("sub") == "admin" and admin_enabled()
    except Exception:
        return False


def admin_enabled() -> bool:
    return bool(settings.admin_email and settings.admin_password)


def check_admin_login(email: str, password: str) -> bool:
    return admin_enabled() and email.lower() == settings.admin_email.lower() and hmac.compare_digest(password.encode(), settings.admin_password.encode())
