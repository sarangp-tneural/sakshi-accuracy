"""One mark in, ranked candidates (with their crops) out. No database and no files here: the worker does the I/O."""
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .crops import crop_jpeg
from .detect import Detector
from .frames import read_window
from .geometry import Box
from .pick import Candidate, Sample, rank_candidates
from .tracker import IouTracker


@dataclass
class Found:
    candidates: list[Candidate]
    confident: bool
    crops: list[bytes]  # one JPEG per candidate, same order
    width: int
    height: int


def track_window(frames: list[tuple[float, np.ndarray]], detector: Detector) -> list[Sample]:
    tracker = IouTracker()
    return [(t, tracker.update(detector(f))) for t, f in frames]


def identify(playback: Path, width: int, height: int, t: float, line: tuple[float, float, float, float], in_side: str | None,
             direction: str | None, pin: tuple[float, float] | None, detector: Detector, fps: float = 8.0, before: float = 1.5,
             after: float = 0.5, max_n: int = 3, frames: list[tuple[float, np.ndarray]] | None = None) -> Found:
    """line = (x1, y1, x2, y2) and pin = (x, y), both normalised 0..1. `frames` can be given (tests) instead of reading the video."""
    if frames is None:
        frames = read_window(playback, t - before, t + after, fps, width, height)
    samples = track_window(frames, detector)
    p1, p2 = (line[0] * width, line[1] * height), (line[2] * width, line[3] * height)
    pin_px = (pin[0] * width, pin[1] * height) if pin else None
    cands, confident = rank_candidates(samples, p1, p2, in_side, direction, t, pin_px, max_n)
    crops = []
    for c in cands:
        frame = min(frames, key=lambda tf: abs(tf[0] - c.t))[1]
        crops.append(crop_jpeg(frame, c.box))
    return Found(cands, confident, crops, width, height)


def norm_box(box: Box, width: int, height: int) -> list[float]:
    return [round(box[0] / width, 4), round(box[1] / height, 4), round(box[2] / width, 4), round(box[3] / height, 4)]
