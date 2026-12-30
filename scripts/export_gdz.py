#!/usr/bin/env python3
"""Builds public/export.gdz from a Gramps Web instance, if it does not exist yet.

Steps:
  1. Export media archive         -> data/media_export.zip (skipped if it already
                                     exists, unless --force-media-fetch is given)
  2. Export tree in GED format    -> data/tree_export.ged (always fetched)
  3. Process the GED file         -> data/tree_export_processed.ged
  4. Package processed GED+media  -> public/export.gdz

Authentication: uses scripts/gramps_auth.sh. The server is taken from GRAMPS_URL (default as in gramps_auth.sh).
"""

import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

import requests

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))

from package_gdz import create_topola_package  # noqa: E402

GRAMPS_URL = os.environ.get("GRAMPS_URL", "http://192.168.1.253:5000")
BASE_URL = f"{GRAMPS_URL}/api"
POLL_INTERVAL = 5  # seconds


def get_token() -> str:
    result = subprocess.run(
        [str(SCRIPT_DIR / "gramps_auth.sh")],
        stdout=subprocess.PIPE,
        text=True,
        check=True,  # stderr is passed through so prompts/messages are visible
    )
    token = result.stdout.strip()
    if not token:
        sys.exit("gramps_auth.sh returned no access token.")
    return token


def extract_filename(task_result: dict) -> str:
    """Extract the filename from a Gramps Web task result payload."""
    info = task_result.get("info") or task_result.get("result")
    if isinstance(info, str):
        try:
            info = json.loads(info)
        except json.JSONDecodeError:
            return info  # plain filename string
    if isinstance(info, dict):
        for key in ("file_name", "filename"):
            if key in info:
                return info[key]
    raise ValueError(f"Could not find filename in task result: {task_result}")


def wait_for_task(session: requests.Session, task_id: str) -> dict:
    url = f"{BASE_URL}/tasks/{task_id}"
    while True:
        resp = session.get(url, timeout=30)
        resp.raise_for_status()
        data = resp.json()
        state = data.get("state")
        if state == "SUCCESS":
            return data
        if state in {"FAILURE", "REVOKED"}:
            raise RuntimeError(f"Task {task_id} failed: {data}")
        time.sleep(POLL_INTERVAL)


def download_file(session: requests.Session, url: str, dest: Path) -> None:
    tmp = dest.with_name(dest.name + ".part")
    with session.get(url, stream=True, timeout=300) as resp:
        resp.raise_for_status()
        with tmp.open("wb") as f:
            for chunk in resp.iter_content(chunk_size=8192):
                if chunk:
                    f.write(chunk)
    tmp.replace(dest)  # never leave a truncated file under the final name


def run_export(session: requests.Session, start_url: str, download_base: str, dest: Path) -> None:
    """POST to start_url, wait for the resulting task and download the file to dest."""
    resp = session.post(start_url, timeout=30)
    resp.raise_for_status()
    data = resp.json()
    if "task" in data:
        filename = extract_filename(wait_for_task(session, data["task"]["id"]))
    elif "file_name" in data or "filename" in data:
        filename = data.get("file_name") or data.get("filename")
    else:
        raise ValueError(f"Unexpected response from {start_url}: {data}")
    download_file(session, f"{download_base}/{filename}", dest)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--force-media-fetch", action="store_true",
                        help="re-fetch media even if media_export.zip already exists")
    parser.add_argument("--data-dir", type=Path, default=Path("data"),
                        help="directory for intermediate files (default: data)")
    parser.add_argument("-o", "--output", type=Path, default=Path("public/export.gdz"),
                        help="output .gdz path (default: public/export.gdz)")
    args = parser.parse_args()

    if args.output.exists():
        print(f"{args.output} already exists, skipping.")
        return 0

    data_dir: Path = args.data_dir
    data_dir.mkdir(parents=True, exist_ok=True)
    media_zip = data_dir / "media_export.zip"
    ged = data_dir / "tree_export.ged"
    processed = data_dir / "tree_export_processed.ged"

    fetch_media = args.force_media_fetch or not media_zip.exists()
    token = get_token()  # the tree is always fetched, so auth is always needed
    with requests.Session() as session:
        session.headers.update({"Authorization": f"Bearer {token}"})
        if fetch_media:
            print(f"Exporting media archive to {media_zip}...")
            run_export(session, f"{BASE_URL}/media/archive/",
                       f"{BASE_URL}/media/archive", media_zip)
        else:
            print(f"Reusing existing {media_zip} (use --force-media-fetch to re-fetch).")
        print(f"Exporting tree (GED) to {ged}...")
        run_export(session, f"{BASE_URL}/exporters/ged/file",
                   f"{BASE_URL}/exporters/ged/file/processed", ged)

    print(f"Processing {ged} -> {processed}...")
    subprocess.run([sys.executable, "-I", str(SCRIPT_DIR / "process_ged.py"),
                    str(ged), str(processed)], check=True)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    create_topola_package(processed, media_zip, args.output)
    return 0


if __name__ == "__main__":
    sys.exit(main())
