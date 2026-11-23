"""Files and rows for "the person behind a mark". The temporary candidates live in the video's folder (and go with it); a CHOSEN
person becomes a PersonCrop row plus a JPEG under data/people/{project_id}/, which only an explicit delete (or the project) removes."""
import json
import shutil
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Mark, PersonCrop
from .storage import candidates_dir, people_dir
from .vision.pipeline import Found, norm_box

CANDIDATES = "candidates.json"


def write_candidates(video_id: int, mark_id: int, found: Found) -> dict:
    """Save what the detector found for one mark (replacing any earlier result) and return it."""
    d = candidates_dir(video_id, mark_id)
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir(parents=True, exist_ok=True)
    w, h = found.width, found.height
    items = []
    for i, (c, jpg) in enumerate(zip(found.candidates, found.crops), start=1):
        (d / f"rank_{i}.jpg").write_bytes(jpg)
        items.append({"rank": i, "reason": c.reason, "t": round(c.t, 3),
                      "dist_px": None if c.dist_px == float("inf") else round(c.dist_px, 1),
                      "box": norm_box(c.box, w, h),
                      "track": [[round(t, 3), *norm_box(b, w, h)] for t, b in c.boxes]})
    data = {"mark_id": mark_id, "video_id": video_id, "confident": found.confident, "candidates": items}
    tmp = d / (CANDIDATES + ".tmp")
    tmp.write_text(json.dumps(data))
    tmp.replace(d / CANDIDATES)
    return data


def read_candidates(video_id: int, mark_id: int) -> dict | None:
    try:
        return json.loads((candidates_dir(video_id, mark_id) / CANDIDATES).read_text())
    except (OSError, ValueError):
        return None


def candidate_image(video_id: int, mark_id: int, rank: int) -> Path:
    return candidates_dir(video_id, mark_id) / f"rank_{rank}.jpg"


def dismiss_candidates(video_id: int, mark_id: int) -> None:
    """"None of these": forget the candidates of a mark (a chosen person is not touched)."""
    shutil.rmtree(candidates_dir(video_id, mark_id), ignore_errors=True)


def crop_for_mark(db: Session, mark_id: int) -> PersonCrop | None:
    return db.scalar(select(PersonCrop).where(PersonCrop.mark_id == mark_id))


def choose(db: Session, mark: Mark, project_id: int, video_name: str, marking_label: str | None, rank: int, source: str) -> PersonCrop:
    """Keep candidate `rank` as THE person for this mark (replacing an earlier choice). Raises LookupError if there is no such
    candidate or its picture is gone."""
    data = read_candidates(mark.video_id, mark.id)
    cand = next((c for c in (data or {}).get("candidates", []) if c["rank"] == rank), None)
    src = candidate_image(mark.video_id, mark.id, rank)
    if cand is None or not src.is_file():
        raise LookupError("no such candidate")
    crop = crop_for_mark(db, mark.id)
    old_file = crop.file if crop else None
    if crop is None:
        crop = PersonCrop(project_id=project_id, mark_id=mark.id, file="")
        db.add(crop)
    crop.video_id, crop.video_name, crop.time_s = mark.video_id, video_name, mark.time_s
    crop.direction, crop.marking_label = mark.direction, marking_label
    crop.box, crop.track = cand["box"], cand["track"]
    crop.source, crop.overridden = source, source == "reviewer" and rank != 1
    db.flush()  # the id names the file
    dest = people_dir(project_id) / f"{crop.id}.jpg"
    shutil.copyfile(src, dest)
    crop.file = str(dest)
    if old_file and old_file != crop.file:
        Path(old_file).unlink(missing_ok=True)
    db.commit()
    return crop


def delete_crop(db: Session, crop: PersonCrop) -> None:
    f = crop.file
    db.delete(crop)
    db.commit()
    if f:
        Path(f).unlink(missing_ok=True)
