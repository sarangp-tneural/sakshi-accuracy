from fastapi import Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from .db import get_db
from .models import Camera, Mark, PersonCrop, Project, User, Video
from .security import decode_token, is_admin_token


def current_user(request: Request, db: Session = Depends(get_db), token: str | None = Query(None)) -> User:
    """Bearer header, or ?token= (needed by <video> and download links)."""
    auth = request.headers.get("authorization", "")
    raw = auth[7:] if auth.lower().startswith("bearer ") else token
    uid = decode_token(raw) if raw else None
    user = db.get(User, uid) if uid else None
    if not user:
        raise HTTPException(401, "Not authenticated")
    return user


def get_project(db: Session, user: User, project_id: int) -> Project:
    p = db.get(Project, project_id)
    if not p or p.owner_id != user.id:
        raise HTTPException(404, "Project not found")
    return p


def get_video(db: Session, user: User, video_id: int) -> Video:
    v = db.get(Video, video_id)
    if not v or db.get(Project, v.project_id).owner_id != user.id:
        raise HTTPException(404, "Video not found")
    return v


def get_mark(db: Session, user: User, mark_id: int) -> Mark:
    m = db.get(Mark, mark_id)
    if not m:
        raise HTTPException(404, "Mark not found")
    get_video(db, user, m.video_id)
    return m


def get_person_crop(db: Session, user: User, crop_id: int) -> PersonCrop:
    """A saved person picture. It may have lost its video and mark, so ownership goes through its project."""
    c = db.get(PersonCrop, crop_id)
    if not c:
        raise HTTPException(404, "Picture not found")
    get_project(db, user, c.project_id)
    return c


def get_camera(db: Session, user: User, camera_id: int) -> Camera:
    c = db.get(Camera, camera_id)
    if not c:
        raise HTTPException(404, "Camera not found")
    get_project(db, user, c.project_id)  # 404 when the project is not the user's
    return c


def bearer(request: Request, token: str | None = Query(None)) -> str | None:
    auth = request.headers.get("authorization", "")
    return auth[7:] if auth.lower().startswith("bearer ") else token


def admin_only(raw: str | None = Depends(bearer)) -> None:
    """The admin panel's routes: only the admin token from the .env login gets in."""
    if not is_admin_token(raw):
        raise HTTPException(403, "Admin only")
