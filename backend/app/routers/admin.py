"""Admin panel: every user, their projects and videos, what is recording now, and the power to delete files, videos, projects and users.
Signed in with the ADMIN_EMAIL / ADMIN_PASSWORD from .env (see security.admin_only); no owner route accepts that login."""
import shutil
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import liveness, storage, worker
from ..config import settings
from ..db import get_db
from ..deps import admin_only
from ..models import Camera, Mark, Project, User, Video
from ..schemas import (AdminOverviewOut, AdminProjectOut, AdminUserIn, AdminUserOut, AdminUserPatch, AdminVideoOut, AdminVideosOut,
                       RemoveFilesIn, RemoveFilesOut)
from ..security import hash_password
from .projects import delete_project_row
from .storage import SETTLED
from .videos import ACTIVE, delete_video_row, stop_video

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(admin_only)])
PAGE = 50
recorded = func.coalesce(Video.started_at, Video.created_at)
on_disk = case((Video.video_removed_at.is_(None), func.coalesce(Video.file_size, 0) + func.coalesce(Video.playback_size, 0)), else_=0)
is_active = case((Video.status.in_(ACTIVE), 1), else_=0)


def _taken(email: str) -> bool:
    return bool(settings.admin_email) and email.lower() == settings.admin_email.lower()


def _user(db: Session, user_id: int) -> User:
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, "User not found")
    return u


def _project(db: Session, project_id: int) -> Project:
    p = db.get(Project, project_id)
    if not p:
        raise HTTPException(404, "Project not found")
    return p


def _video(db: Session, video_id: int) -> Video:
    v = db.get(Video, video_id)
    if not v:
        raise HTTPException(404, "Video not found")
    return v


@router.get("/overview", response_model=AdminOverviewOut)
def overview(db: Session = Depends(get_db)):
    users = list(db.scalars(select(User).order_by(func.lower(User.email))))
    proj = {o: (n, last) for o, n, last in db.execute(select(Project.owner_id, func.count(), func.max(Project.created_at)).group_by(Project.owner_id))}
    vid = {o: (n, act, b, last) for o, n, act, b, last in db.execute(
        select(Project.owner_id, func.count(Video.id), func.sum(is_active), func.sum(on_disk), func.max(recorded))
        .join(Video, Video.project_id == Project.id).group_by(Project.owner_id))}
    out = []
    for u in users:
        pn, plast = proj.get(u.id, (0, None))
        vn, act, b, vlast = vid.get(u.id, (0, 0, 0, None))
        times = [t for t in (plast, vlast) if t]
        out.append(AdminUserOut(id=u.id, email=u.email, created_at=u.created_at, projects=pn, videos=vn, recording=int(act or 0), bytes=int(b or 0),
                                last_activity_at=max(times) if times else None))
    usage = shutil.disk_usage(settings.data_dir if settings.data_dir.exists() else settings.data_dir.parent)
    return AdminOverviewOut(users=out, projects=sum(u.projects for u in out), videos=sum(u.videos for u in out), recording=sum(u.recording for u in out),
                            bytes=sum(u.bytes for u in out), total_bytes=usage.total, used_bytes=usage.used, free_bytes=usage.free,
                            low=usage.free < settings.min_free_disk_bytes * 2, admin_email=settings.admin_email)


@router.get("/users/{user_id}", response_model=AdminUserOut)
def get_user(user_id: int, db: Session = Depends(get_db)):
    return _out(db, _user(db, user_id))


@router.get("/users/{user_id}/projects", response_model=list[AdminProjectOut])
def user_projects(user_id: int, db: Session = Depends(get_db)):
    owner = _user(db, user_id)
    projects = list(db.scalars(select(Project).where(Project.owner_id == user_id).order_by(Project.created_at.desc())))
    ids = [p.id for p in projects]
    vid = {pid: (n, act, b, last) for pid, n, act, b, last in db.execute(
        select(Video.project_id, func.count(), func.sum(is_active), func.sum(on_disk), func.max(recorded)).where(Video.project_id.in_(ids)).group_by(Video.project_id))}
    marks = {pid: n for pid, n in db.execute(select(Video.project_id, func.count(Mark.id)).join(Mark, Mark.video_id == Video.id)
                                              .where(Video.project_id.in_(ids)).group_by(Video.project_id))}
    out = []
    for p in projects:
        n, act, b, last = vid.get(p.id, (0, 0, 0, None))
        out.append(AdminProjectOut(id=p.id, name=p.name, owner_id=p.owner_id, owner_email=owner.email, created_at=p.created_at, videos=n, recording=int(act or 0), marks=marks.get(p.id, 0), bytes=int(b or 0),
                                   last_activity_at=max([t for t in (p.created_at, last) if t])))
    return out


def _video_items(db: Session, videos: list[Video]) -> list[AdminVideoOut]:
    if not videos:
        return []
    marks = {vid: n for vid, n in db.execute(select(Mark.video_id, func.count()).where(Mark.video_id.in_([v.id for v in videos])).group_by(Mark.video_id))}
    projects = {p.id: p for p in db.scalars(select(Project).where(Project.id.in_({v.project_id for v in videos})))}
    emails = {u.id: u.email for u in db.scalars(select(User).where(User.id.in_({p.owner_id for p in projects.values()})))}
    cams = {c.id: c.name for c in db.scalars(select(Camera).where(Camera.id.in_({v.camera_id for v in videos if v.camera_id})))}
    active = [v.id for v in videos if v.status in ACTIVE]
    live = liveness.live_among(active, worker.celery) if active else set()
    out = []
    for v in videos:
        p = projects[v.project_id]
        out.append(AdminVideoOut(id=v.id, name=v.name, source=v.source, status=v.status, stalled=v.status in ACTIVE and live is not None and v.id not in live,
                                 recorded_at=v.started_at or v.created_at, duration_s=v.duration_s,
                                 bytes=0 if v.video_removed_at else (v.file_size or 0) + (v.playback_size or 0), files_removed=v.video_removed_at is not None,
                                 marks=marks.get(v.id, 0), camera_name=cams.get(v.camera_id), user_email=emails.get(p.owner_id, ""),
                                 project_id=p.id, project_name=p.name))
    return out


Status = Literal["", "ready", "connecting", "recording", "processing", "partial", "failed"]


def _video_page(db: Session, base, q: str, status: str, page: int) -> AdminVideosOut:
    """One page of videos, newest first, narrowed by name and status."""
    if q.strip():
        base = base.where(Video.name.ilike(f"%{q.strip()}%"))
    if status:
        base = base.where(Video.status == status)
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = list(db.scalars(base.order_by(recorded.desc(), Video.id.desc()).limit(PAGE).offset((page - 1) * PAGE)))
    return AdminVideosOut(items=_video_items(db, rows), total=total, page=page, page_size=PAGE)


@router.get("/projects/{project_id}", response_model=AdminProjectOut)
def get_project(project_id: int, db: Session = Depends(get_db)):
    p = _project(db, project_id)
    return next(x for x in user_projects(p.owner_id, db) if x.id == p.id)


@router.get("/projects/{project_id}/videos", response_model=AdminVideosOut)
def project_videos(project_id: int, q: str = "", status: Status = "", page: int = Query(1, ge=1), db: Session = Depends(get_db)):
    _project(db, project_id)
    return _video_page(db, select(Video).where(Video.project_id == project_id), q, status, page)


@router.get("/videos", response_model=AdminVideosOut)
def all_videos(q: str = "", status: Status = "", user_id: int | None = None, page: int = Query(1, ge=1), db: Session = Depends(get_db)):
    """Every video of every user (or of one user), newest first."""
    base = select(Video)
    if user_id is not None:
        base = base.where(Video.project_id.in_(select(Project.id).where(Project.owner_id == user_id)))
    return _video_page(db, base, q, status, page)


@router.get("/recordings", response_model=list[AdminVideoOut])
def recordings(db: Session = Depends(get_db)):
    """Every video of every user that is being recorded (or waiting for its camera) right now."""
    rows = list(db.scalars(select(Video).where(Video.status.in_(ACTIVE)).order_by(recorded.asc(), Video.id.asc())))
    return _video_items(db, rows)


@router.post("/videos/{video_id}/stop", response_model=AdminVideoOut)
def stop(video_id: int, db: Session = Depends(get_db)):
    v = stop_video(db, _video(db, video_id))
    return _video_items(db, [v])[0]


@router.post("/remove-files", response_model=RemoveFilesOut)
def remove_files(body: RemoveFilesIn, db: Session = Depends(get_db)):
    """Delete only the video FILES of many videos (any user); rows, marks and results stay. A video that cannot be cleared is skipped with the reason."""
    removed: list[int] = []
    skipped: list[dict] = []
    freed = 0
    for vid in dict.fromkeys(body.video_ids):
        v = db.get(Video, vid)
        if v is None:
            skipped.append({"id": vid, "reason": "Not found"})
        elif v.video_removed_at is not None:
            skipped.append({"id": vid, "reason": "The file was already deleted"})
        elif v.status not in SETTLED:
            skipped.append({"id": vid, "reason": "Still recording or being saved"})
        else:
            try:
                freed += storage.remove_video_files(db, v)
                removed.append(vid)
            except OSError as e:
                db.rollback()
                skipped.append({"id": vid, "reason": f"Could not delete: {e.strerror or e}"})
    return RemoveFilesOut(freed_bytes=freed, removed=removed, skipped=skipped)


@router.delete("/videos/{video_id}", status_code=204)
def delete_video(video_id: int, db: Session = Depends(get_db)):
    delete_video_row(db, _video(db, video_id))


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(project_id: int, db: Session = Depends(get_db)):
    delete_project_row(db, _project(db, project_id))


def _out(db: Session, u: User) -> AdminUserOut:
    return next(x for x in overview(db).users if x.id == u.id)


@router.post("/users", response_model=AdminUserOut, status_code=201)
def create_user(body: AdminUserIn, db: Session = Depends(get_db)):
    email = body.email.lower()
    if _taken(email) or db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "That email is already in use")
    u = User(email=email, password_hash=hash_password(body.password))
    db.add(u)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "That email is already in use")
    return _out(db, u)


@router.patch("/users/{user_id}", response_model=AdminUserOut)
def edit_user(user_id: int, body: AdminUserPatch, db: Session = Depends(get_db)):
    u = _user(db, user_id)
    if body.email is None and body.password is None:
        raise HTTPException(422, "Nothing to change")
    if body.email is not None:
        email = body.email.lower()
        other = db.scalar(select(User).where(User.email == email, User.id != u.id))
        if other or _taken(email):
            raise HTTPException(409, "That email is already in use")
        u.email = email
    if body.password is not None:
        u.password_hash = hash_password(body.password)  # their existing logins keep working until they expire
    db.commit()
    return _out(db, u)


@router.delete("/users/{user_id}", status_code=204)
def delete_user(user_id: int, db: Session = Depends(get_db)):
    """Remove the user with every project, video, file and picture. Refused while any of their videos is really being recorded."""
    u = _user(db, user_id)
    projects = list(db.scalars(select(Project).where(Project.owner_id == u.id)))
    active = list(db.scalars(select(Video.id).where(Video.project_id.in_([p.id for p in projects]), Video.status.in_(ACTIVE)))) if projects else []
    if active:
        live = liveness.live_among(active, worker.celery)
        if live is None or live:
            raise HTTPException(409, "Cannot delete while a recording is running. Stop it first.")
    for p in projects:
        delete_project_row(db, p)
    db.delete(u)
    db.commit()
