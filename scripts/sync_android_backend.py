#!/usr/bin/env python3
"""Packages backend Python modules and public market reference assets for embedded Android execution."""
from __future__ import annotations

import hashlib
import json
import os
import zipfile
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
ASSETS_DIR = ROOT_DIR / "frontend" / "android" / "app" / "src" / "main" / "assets"
ZIP_PATH = ASSETS_DIR / "vaultra_backend.zip"
MANIFEST_PATH = ASSETS_DIR / "vaultra_backend.manifest.json"

CODE_ROOT_FILES = ("main.py", "config.py", "state_db.py")
CODE_PACKAGES = ("api", "auth", "brokers", "kite_ext", "market_data", "orchestrator")
PUBLIC_SEED_DATA = (
    "EQUITY_L.csv",
    "NFO.csv",
    "algo_portfolio_dataset.json",
    "instruments.db",
)
PUBLIC_MLAB_FILES = (
    Path("/Volumes/Study/Projects/market-lab/data/classification.json"),
    Path("/Volumes/Study/Projects/market-lab/data/swing_summary.json"),
)


def _iter_entries() -> list[tuple[Path, str]]:
    entries: list[tuple[Path, str]] = []
    for fname in CODE_ROOT_FILES:
        src = BACKEND_DIR / fname
        if src.is_file():
            entries.append((src, fname))

    for pkg in CODE_PACKAGES:
        pkg_dir = BACKEND_DIR / pkg
        if not pkg_dir.is_dir():
            continue
        for src in sorted(pkg_dir.rglob("*.py")):
            if "__pycache__" in src.parts:
                continue
            rel = src.relative_to(BACKEND_DIR).as_posix()
            entries.append((src, rel))

    data_dir = BACKEND_DIR / "data"
    for fname in PUBLIC_SEED_DATA:
        src = data_dir / fname
        if src.is_file():
            entries.append((src, f"data/{fname}"))

    for src in PUBLIC_MLAB_FILES:
        if src.is_file():
            entries.append((src, f"market_lab_data/{src.name}"))

    return entries


def build_android_backend_bundle() -> tuple[Path, str, int]:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    entries = _iter_entries()
    hasher = hashlib.sha256()

    tmp_zip = ASSETS_DIR / "vaultra_backend.zip.tmp"
    with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for src, arcname in entries:
            data = src.read_bytes()
            hasher.update(arcname.encode("utf-8"))
            hasher.update(len(data).to_bytes(8, "little"))
            hasher.update(hashlib.sha256(data).digest())
            info = zipfile.ZipInfo(arcname, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            zf.writestr(info, data)

    digest = hasher.hexdigest()[:16]
    os.replace(tmp_zip, ZIP_PATH)
    manifest = {
        "bundle_hash": digest,
        "file_count": len(entries),
        "zip_bytes": ZIP_PATH.stat().st_size,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return ZIP_PATH, digest, len(entries)


if __name__ == "__main__":
    out_path, bundle_hash, count = build_android_backend_bundle()
    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"Synced {count} backend files -> {out_path} ({size_mb:.2f} MiB, hash={bundle_hash})")
