import pytest

from app import liveness
from app.config import settings
from app.db import SessionLocal
from app.models import Camera, Mark, Project, User, Video
from app.security import make_admin_token
from tests.conftest import make_user


@pytest.fixture(autouse=True)
def _admin(monkeypatch):
    monkeypatch.setattr(settings, "admin_email", "boss@x.com")
    monkeypatch.setattr(settings, "admin_password", "long-admin-password")


@pytest.fixture
def adm():
    return {"Authorization": f"Bearer {make_admin_token()}"}


def login(client, email, password):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def seed(client, headers, status="ready", name="v", files=True):
    pid = client.post("/api/projects", json={"name": "p"}, headers=headers).json()["id"]
    with SessionLocal() as db:
        v = Video(project_id=pid, name=name, source="upload", status=status, file_size=1000, playback_size=500)
        db.add(v)
        db.flush()
        db.add(Mark(video_id=v.id, time_s=1.0, direction="in", gender="male", created_by=1))
        db.commit()
        vid = v.id
    if files:
        d = settings.data_dir / "videos" / str(vid)
        d.mkdir(parents=True)
        (d / "original.mp4").write_bytes(b"x" * 1000)
    return pid, vid


def test_admin_login_from_env(client):
    r = login(client, "BOSS@x.com", "long-admin-password")
    assert r.status_code == 200
    h = {"Authorization": f"Bearer {r.json()['token']}"}
    assert client.get("/api/auth/me", headers=h).json() == {"id": 0, "email": "boss@x.com", "is_admin": True}
    assert client.get("/api/admin/overview", headers=h).status_code == 200
    assert login(client, "boss@x.com", "wrong").status_code == 401


def test_admin_off_without_password(client, monkeypatch):
    monkeypatch.setattr(settings, "admin_password", "")
    assert login(client, "boss@x.com", "").status_code in (401, 422)
    assert client.get("/api/admin/overview", headers={"Authorization": f"Bearer {make_admin_token()}"}).status_code == 403


def test_admin_token_not_accepted_by_owner_routes(client, adm):
    assert client.get("/api/projects", headers=adm).status_code == 401


def test_normal_user_is_not_admin(client, auth):
    assert client.get("/api/admin/overview", headers=auth).status_code == 403
    assert client.get("/api/admin/overview").status_code == 403
    assert client.get("/api/auth/me", headers=auth).json()["is_admin"] is False


def test_overview_and_drilldown(client, auth, adm):
    pid, vid = seed(client, auth)
    o = client.get("/api/admin/overview", headers=adm).json()
    u = o["users"][0]
    assert (o["projects"], o["videos"], o["bytes"]) == (1, 1, 1500)
    assert (u["email"], u["projects"], u["videos"], u["recording"], u["bytes"]) == ("a@x.com", 1, 1, 0, 1500)
    ps = client.get(f"/api/admin/users/{u['id']}/projects", headers=adm).json()
    assert ps[0]["id"] == pid and ps[0]["marks"] == 1 and ps[0]["bytes"] == 1500
    vs = client.get(f"/api/admin/projects/{pid}/videos", headers=adm).json()
    assert vs["total"] == 1 and vs["items"][0]["id"] == vid and vs["items"][0]["user_email"] == "a@x.com"
    assert client.get(f"/api/admin/projects/{pid}/videos?q=zzz", headers=adm).json()["total"] == 0


def test_recordings_listed_and_stalled_flag(client, auth, adm, monkeypatch):
    _, vid = seed(client, auth, status="recording")
    r = client.get("/api/admin/recordings", headers=adm).json()
    assert [x["id"] for x in r] == [vid] and r[0]["stalled"] is False
    monkeypatch.setattr(liveness, "live_among", lambda ids, celery_app=None: set())
    assert client.get("/api/admin/recordings", headers=adm).json()[0]["stalled"] is True


def test_stop_orphan_settles(client, auth, adm, monkeypatch):
    _, vid = seed(client, auth, status="recording", files=False)
    monkeypatch.setattr(liveness, "live_among", lambda ids, celery_app=None: set())
    r = client.post(f"/api/admin/videos/{vid}/stop", headers=adm)
    assert r.status_code == 200 and r.json()["status"] == "failed"
    assert client.post(f"/api/admin/videos/{vid}/stop", headers=adm).status_code == 409


def test_remove_files_of_other_users(client, auth, adm):
    _, vid = seed(client, auth)
    _, rec = seed(client, auth, status="recording")
    r = client.post("/api/admin/remove-files", json={"video_ids": [vid, rec, 999]}, headers=adm).json()
    assert r["removed"] == [vid] and r["freed_bytes"] == 1000
    assert {s["id"] for s in r["skipped"]} == {rec, 999}
    assert not (settings.data_dir / "videos" / str(vid)).exists()
    with SessionLocal() as db:
        assert db.get(Video, vid).video_removed_at is not None and db.query(Mark).filter_by(video_id=vid).count() == 1


def test_delete_video_and_project(client, auth, adm, monkeypatch):
    pid, vid = seed(client, auth)
    assert client.delete(f"/api/admin/videos/{vid}", headers=adm).status_code == 204
    assert not (settings.data_dir / "videos" / str(vid)).exists()
    pid2, rec = seed(client, auth, status="recording")
    assert client.delete(f"/api/admin/projects/{pid2}", headers=adm).status_code == 409
    assert client.delete(f"/api/admin/videos/{rec}", headers=adm).status_code == 409
    monkeypatch.setattr(liveness, "live_among", lambda ids, celery_app=None: set())
    assert client.delete(f"/api/admin/projects/{pid2}", headers=adm).status_code == 204
    with SessionLocal() as db:
        assert db.get(Project, pid2) is None and db.query(Video).count() == 0
    assert client.delete(f"/api/admin/projects/{pid2}", headers=adm).status_code == 404


def test_create_edit_user(client, adm):
    r = client.post("/api/admin/users", json={"email": "New@X.com", "password": "password1"}, headers=adm)
    assert r.status_code == 201 and r.json()["email"] == "new@x.com"
    uid = r.json()["id"]
    assert login(client, "new@x.com", "password1").status_code == 200
    assert client.post("/api/admin/users", json={"email": "new@x.com", "password": "password1"}, headers=adm).status_code == 409
    assert client.post("/api/admin/users", json={"email": "boss@x.com", "password": "password1"}, headers=adm).status_code == 409
    assert client.post("/api/admin/users", json={"email": "s@x.com", "password": "short"}, headers=adm).status_code == 422
    assert client.patch(f"/api/admin/users/{uid}", json={"password": "another-pass"}, headers=adm).status_code == 200
    assert login(client, "new@x.com", "password1").status_code == 401 and login(client, "new@x.com", "another-pass").status_code == 200
    assert client.patch(f"/api/admin/users/{uid}", json={"email": "renamed@x.com"}, headers=adm).json()["email"] == "renamed@x.com"
    assert client.patch(f"/api/admin/users/{uid}", json={}, headers=adm).status_code == 422
    make_user("taken@x.com")
    assert client.patch(f"/api/admin/users/{uid}", json={"email": "taken@x.com"}, headers=adm).status_code == 409
    assert client.patch("/api/admin/users/9999", json={"email": "q@x.com"}, headers=adm).status_code == 404


def test_delete_user_with_everything(client, auth, adm, monkeypatch):
    pid, vid = seed(client, auth)
    _, rec = seed(client, auth, status="recording")
    uid = client.get("/api/admin/overview", headers=adm).json()["users"][0]["id"]
    assert client.delete(f"/api/admin/users/{uid}", headers=adm).status_code == 409
    monkeypatch.setattr(liveness, "live_among", lambda ids, celery_app=None: set())
    assert client.delete(f"/api/admin/users/{uid}", headers=adm).status_code == 204
    with SessionLocal() as db:
        assert db.get(User, uid) is None and db.query(Project).count() == 0 and db.query(Video).count() == 0 and db.query(Camera).count() == 0
    assert not (settings.data_dir / "videos" / str(vid)).exists()
    assert client.delete(f"/api/admin/users/{uid}", headers=adm).status_code == 404


def test_all_videos_newest_first_and_filters(client, auth, adm):
    _, a1 = seed(client, auth, name="first")
    other = make_user("b@x.com")[1]
    _, b1 = seed(client, other, name="second", status="failed")
    _, a2 = seed(client, auth, name="third")
    r = client.get("/api/admin/videos", headers=adm).json()
    assert r["total"] == 3 and [v["id"] for v in r["items"]] == [a2, b1, a1]
    assert {v["user_email"] for v in r["items"]} == {"a@x.com", "b@x.com"}
    assert [v["id"] for v in client.get("/api/admin/videos?status=failed", headers=adm).json()["items"]] == [b1]
    assert client.get("/api/admin/videos?q=FIR", headers=adm).json()["total"] == 1
    uid = client.get("/api/admin/overview", headers=adm).json()["users"][1]["id"]  # b@x.com sorts second
    assert [v["id"] for v in client.get(f"/api/admin/videos?user_id={uid}", headers=adm).json()["items"]] == [b1]
    assert client.get("/api/admin/videos?status=bogus", headers=adm).status_code == 422
    assert client.get("/api/admin/videos", headers=auth).status_code == 403


def test_single_user_and_project(client, auth, adm):
    pid, _ = seed(client, auth)
    uid = client.get("/api/admin/overview", headers=adm).json()["users"][0]["id"]
    assert client.get(f"/api/admin/users/{uid}", headers=adm).json()["email"] == "a@x.com"
    assert client.get("/api/admin/users/9999", headers=adm).status_code == 404
    p = client.get(f"/api/admin/projects/{pid}", headers=adm).json()
    assert p["id"] == pid and p["videos"] == 1 and p["owner_id"] == uid and p["owner_email"] == "a@x.com"
    assert client.get("/api/admin/projects/9999", headers=adm).status_code == 404
