import argparse
import io
import re
import sys
import zipfile
from pathlib import Path
from PIL import Image

FILE_TAG_RE = re.compile(r"^(\d+\s+FILE\s+)(.+)$")
TIFF_EXTS = {".tif", ".tiff"}


def normalize_path(path: str) -> str:
    """Normalize slashes and strip leading ./ or /."""
    return path.strip().replace("\\", "/").lstrip("./")


def target_archive_path(norm_path: str) -> str:
    """Return the final path inside the .gdz (changing .tif/.tiff to .png)."""
    p = Path(norm_path)
    if p.suffix.lower() in TIFF_EXTS:
        return str(p.with_suffix(".png"))
    return norm_path


def convert_tiff_to_png(raw_bytes: bytes, quality: int = 90) -> bytes:
    """Convert TIFF image bytes to PNG bytes."""
    with Image.open(io.BytesIO(raw_bytes)) as img:
        if img.mode != "RGB":
            img = img.convert("RGB")
        buf = io.BytesIO()
        img.save(buf, format="PNG", quality=quality)
        return buf.getvalue()


def build_media_lookup(media_zip: zipfile.ZipFile) -> tuple[dict[str, str], dict[str, str]]:
    """Map normalized original paths and lowercase basenames to final archive paths."""
    exact_map: dict[str, str] = {}
    basename_map: dict[str, str] = {}

    for info in media_zip.infolist():
        if info.is_dir():
            continue
        norm = normalize_path(info.filename)
        final_path = target_archive_path(norm)
        exact_map[norm] = final_path
        basename_map.setdefault(Path(norm).name.lower(), final_path)

    return exact_map, basename_map


def rewrite_gedcom_paths(
    gedcom_text: str,
    exact_map: dict[str, str],
    basename_map: dict[str, str],
) -> tuple[str, int, int]:
    """Rewrite GEDCOM FILE lines to match the final (possibly converted) paths."""
    updated_lines = []
    matched = 0
    unmatched = 0

    for line in gedcom_text.splitlines():
        match = FILE_TAG_RE.match(line)
        if not match:
            updated_lines.append(line)
            continue

        prefix, raw_path = match.groups()
        norm = normalize_path(raw_path)

        if norm in exact_map:
            resolved = exact_map[norm]
            matched += 1
        elif Path(norm).name.lower() in basename_map:
            resolved = basename_map[Path(norm).name.lower()]
            matched += 1
        else:
            resolved = norm
            unmatched += 1

        updated_lines.append(f"{prefix}{resolved}")

    return "\n".join(updated_lines) + "\n", matched, unmatched


def create_topola_package(ged_path: Path, media_zip_path: Path, output_path: Path) -> None:
    """Combine a GEDCOM file and Gramps media ZIP into a Topola-ready .gdz, converting TIFFs."""
    gedcom_text = ged_path.read_text(encoding="utf-8-sig")
    converted_count = 0

    with zipfile.ZipFile(media_zip_path, "r") as media_zip:
        exact_map, basename_map = build_media_lookup(media_zip)
        updated_gedcom, matched, unmatched = rewrite_gedcom_paths(
            gedcom_text, exact_map, basename_map
        )

        with zipfile.ZipFile(output_path, "w", compression=zipfile.ZIP_DEFLATED) as out_zip:
            out_zip.writestr("tree.ged", updated_gedcom.encode("utf-8"))

            for info in media_zip.infolist():
                if info.is_dir():
                    continue
                norm = normalize_path(info.filename)
                final_path = target_archive_path(norm)
                data = media_zip.read(info.filename)

                if Path(norm).suffix.lower() in TIFF_EXTS:
                    data = convert_tiff_to_png(data)
                    converted_count += 1

                out_zip.writestr(final_path, data)

    print(f"Created Topola package: {output_path}")
    print(f"  Media references matched:   {matched}")
    print(f"  TIFFs converted to PNG:    {converted_count}")
    if unmatched:
        print(f"  Media references unmatched: {unmatched}")


def find_single(directory: Path, suffix: str) -> Path:
    """Return the only file in directory with the given suffix; exit otherwise."""
    matches = sorted(
        p for p in directory.iterdir() if p.is_file() and p.suffix.lower() == suffix
    )
    if len(matches) != 1:
        sys.exit(
            f"Expected exactly one *{suffix} file in {directory}, found {len(matches)}: "
            f"{[m.name for m in matches]}"
        )
    return matches[0]


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Package a Gramps GEDCOM (.ged) and media archive (.zip) into a Topola Viewer .gdz file."
    )
    parser.add_argument("gedcom", type=Path, nargs="?", help="Path to the exported .ged file")
    parser.add_argument(
        "media_zip", type=Path, nargs="?", help="Path to the exported media .zip archive"
    )
    parser.add_argument(
        "--from-dir",
        type=Path,
        help="Directory containing exactly one .ged and one .zip file (replaces the positional args)",
    )
    parser.add_argument(
        "--if-missing",
        action="store_true",
        help="Do nothing if the output file already exists",
    )
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=Path("family.gdz"),
        help="Output .gdz file path (default: family.gdz)",
    )
    args = parser.parse_args()

    if args.if_missing and args.output.exists():
        print(f"{args.output} already exists, skipping.")
        return

    if args.from_dir:
        ged_path = find_single(args.from_dir, ".ged")
        zip_path = find_single(args.from_dir, ".zip")
    elif args.gedcom and args.media_zip:
        ged_path, zip_path = args.gedcom, args.media_zip
    else:
        parser.error("provide either gedcom and media_zip, or --from-dir")

    args.output.parent.mkdir(parents=True, exist_ok=True)
    create_topola_package(ged_path, zip_path, args.output)


if __name__ == "__main__":
    main()