#!/usr/bin/env python3
"""Loads a GEDCOM file, runs a set of transformations and saves the result.

Usage:
  python3 scripts/process_ged.py INPUT.ged OUTPUT.ged [--dry-run] [-v]

Transformations (applied in order):
  strip-redundant-media  Removes NOTE/OBJE entries from a structure when a
                         source citation (SOUR) attached to that same structure
                         already provides the exact same NOTE/OBJE.
"""

import argparse
import re
import sys
from dataclasses import dataclass, field
from typing import Callable, Dict, List, Optional

LINE_RE = re.compile(r"^\s*(\d+)\s+(?:(@[^@]+@)\s+)?(\S+)(?:\s(.*))?$")


@dataclass
class Node:
    level: int
    tag: str
    value: Optional[str] = None  # None: no value separator at all
    xref: Optional[str] = None
    children: List["Node"] = field(default_factory=list)

    def line(self) -> str:
        parts = [str(self.level)]
        if self.xref:
            parts.append(self.xref)
        parts.append(self.tag)
        line = " ".join(parts)
        if self.value is not None:
            line += " " + self.value  # keeps e.g. "1 CONT " intact
        return line

    def serialize(self) -> List[str]:
        lines = [self.line()]
        for child in self.children:
            lines.extend(child.serialize())
        return lines

    def key(self) -> tuple:
        """Identity of the subtree ignoring its level (for exact comparison)."""
        return (
            self.tag,
            self.value or "",
            tuple(child.key() for child in self.children),
        )


# ---------------------------------------------------------------- parsing


def parse_gedcom(text: str) -> List[Node]:
    """Parses GEDCOM text into a list of level-0 nodes (trees)."""
    roots: List[Node] = []
    stack: List[Node] = []
    for lineno, raw in enumerate(text.splitlines(), 1):
        if not raw.strip():
            continue
        m = LINE_RE.match(raw)
        if not m:
            raise ValueError(f"Line {lineno}: cannot parse {raw!r}")
        level, xref, tag, value = int(m[1]), m[2], m[3], m[4]
        node = Node(level, tag, value, xref)
        if level == 0:
            roots.append(node)
            stack = [node]
            continue
        if level > len(stack):
            raise ValueError(f"Line {lineno}: level jumps to {level}: {raw!r}")
        del stack[level:]
        stack[-1].children.append(node)
        stack.append(node)
    return roots


def serialize_gedcom(roots: List[Node]) -> str:
    lines: List[str] = []
    for root in roots:
        lines.extend(root.serialize())
    return "\n".join(lines) + "\n"


# --------------------------------------------------------- transformations

Context = Dict[str, Node]  # xref -> level-0 record
Transformation = Callable[[List[Node], Context], int]

MEDIA_TAGS = ("NOTE", "OBJE")


def _walk(node: Node):
    yield node
    for child in node.children:
        yield from _walk(child)


def strip_redundant_media(roots: List[Node], records: Context) -> int:
    """Removes NOTE/OBJE from structures whose SOUR citation provides them.

    For every structure (record, event, attribute, ...) having source
    citations as children, any NOTE or OBJE child that is identical to a
    NOTE/OBJE provided by one of those citations is removed from the structure.
    The citation itself is never modified. A citation "provides" the NOTE/OBJE
    entries nested directly in it and, if it points to a source record, those
    attached to that source record.

    Returns the number of removed entries.
    """
    removed = 0
    for root in roots:
        for node in list(_walk(root)):
            citations = [c for c in node.children if c.tag == "SOUR"]
            if not citations:
                continue
            provided = set()
            for citation in citations:
                sources = [citation]
                target = records.get((citation.value or "").strip())
                if target is not None:
                    sources.append(target)
                for src in sources:
                    for child in src.children:
                        if child.tag in MEDIA_TAGS:
                            provided.add(child.key())
            kept = []
            for child in node.children:
                if child.tag in MEDIA_TAGS and child.key() in provided:
                    removed += 1
                    _log(f"removed '{child.line()}' from '{node.line()}'"
                         f" (in {root.xref or root.tag})")
                else:
                    kept.append(child)
            node.children = kept
    return removed


# Ordered list of transformations to run. Add new ones here.
TRANSFORMATIONS: List[tuple] = [
    ("strip-redundant-media", strip_redundant_media),
]

_verbose = False


def _log(msg: str) -> None:
    if _verbose:
        print("  " + msg, file=sys.stderr)


# -------------------------------------------------------------------- main


def main() -> int:
    global _verbose
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("input", help="input GEDCOM file")
    parser.add_argument("output", help="destination GEDCOM file")
    parser.add_argument("--dry-run", action="store_true",
                        help="report changes without writing the output file")
    parser.add_argument("-v", "--verbose", action="store_true",
                        help="log every individual change")
    args = parser.parse_args()
    _verbose = args.verbose

    with open(args.input, encoding="utf-8-sig") as f:
        roots = parse_gedcom(f.read())
    records = {r.xref: r for r in roots if r.xref}

    for name, transform in TRANSFORMATIONS:
        print(f"{name}: running", file=sys.stderr)
        count = transform(roots, records)
        print(f"{name}: {count} change(s)", file=sys.stderr)

    if not args.dry_run:
        with open(args.output, "w", encoding="utf-8", newline="\n") as f:
            f.write(serialize_gedcom(roots))
        print(f"Saved {args.output}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
