"""Make the person-detection model the server uses (one time). Needs ultralytics, which the app does not: run it in a separate
environment, then copy the .onnx file to data/models/ on the server (docs/DEPLOY.md).

  python -m venv /tmp/yolo && /tmp/yolo/bin/pip install ultralytics onnx
  /tmp/yolo/bin/python scripts/export_person_model.py            # writes data/models/yolo11n.onnx
  /tmp/yolo/bin/python scripts/export_person_model.py yolo11s    # the bigger, slower, more accurate one"""
import shutil
import sys
from pathlib import Path

from ultralytics import YOLO

name = sys.argv[1] if len(sys.argv) > 1 else "yolo11n"
out = Path(__file__).resolve().parent.parent / "data" / "models"
out.mkdir(parents=True, exist_ok=True)
exported = YOLO(f"{name}.pt").export(format="onnx", imgsz=640, simplify=False, dynamic=False)
shutil.move(exported, out / f"{name}.onnx")
print(f"wrote {out / f'{name}.onnx'}")
