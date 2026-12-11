from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..config import settings
from ..deps import bearer, current_user
from ..models import User
from ..schemas import LoginIn, TokenOut
from ..security import check_admin_login, is_admin_token, make_admin_token, make_token, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)):
    if body.email.lower() == settings.admin_email.lower() and settings.admin_email:
        # the admin's address is reserved: it only ever signs in with the .env password, never through the users table
        if not check_admin_login(body.email, body.password):
            raise HTTPException(401, "Wrong email or password")
        return {"token": make_admin_token()}
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Wrong email or password")
    return {"token": make_token(user.id)}


@router.get("/me")
def me(request: Request, db: Session = Depends(get_db), raw: str | None = Depends(bearer)):
    if is_admin_token(raw):
        return {"id": 0, "email": settings.admin_email, "is_admin": True}
    user = current_user(request, db, raw)
    return {"id": user.id, "email": user.email, "is_admin": False}
