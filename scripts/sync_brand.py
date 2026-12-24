#!/usr/bin/env python3
"""Copy brand/ into each project, so every project also runs on its own.

  python3 scripts/sync_brand.py          copy the files
  python3 scripts/sync_brand.py --check  fail if a copy is out of date (used in CI)
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = ("brand.css", "brand.js", "logo.svg")
TARGETS = {
    "placeshare/public/assets": BASE,
    "knee-xray/static": (*BASE, "xray.css", "xray.js"),
    "chest-xray/static": (*BASE, "xray.css", "xray.js"),
    "evidence-kit/evidence_kit/assets": ("brand.css", "logo.svg"),
    "doodle-kit/docs-assets": ("brand.css", "logo.svg"),
    "seva-desk/src/main/resources/static/brand": BASE,
}


def main() -> int:
    check = "--check" in sys.argv
    stale = []
    for folder, names in TARGETS.items():
        for name in names:
            source, copy = ROOT / "brand" / name, ROOT / folder / name
            if copy.exists() and copy.read_bytes() == source.read_bytes():
                continue
            stale.append(str(copy.relative_to(ROOT)))
            if not check:
                copy.parent.mkdir(parents=True, exist_ok=True)
                copy.write_bytes(source.read_bytes())
    print("\n".join(stale) if stale else "Brand files are in sync.")
    return 1 if check and stale else 0


if __name__ == "__main__":
    sys.exit(main())
