#!/usr/bin/env python3
"""
Every class the hunt's scripts give an element has to be in the compiled sheet
(src/style/hunt.built.css), and every hn- rule of hunt.css has to be used.

    python tools/uji_kelas.py

It fails after a class is named in a script without running tools/gaya.mjs, or
misspelt, or left behind in the sheet. Stdlib only.
"""

import re
import sys
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent / "src"
# classes without a look of their own: hooks for the page's scripts and the suites
HOOKS = {"hn-boards", "hn-moments"}


def names(css: str) -> set[str]:
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    return {m.replace("\\", "") for m in re.findall(r"\.(-?[A-Za-z_](?:[\w-]|\\.)*)", css)}


def used() -> dict[str, str]:
    """class -> the file that names it. Whatever is computed (${...}) is left out of the check."""
    found: dict[str, str] = {}
    for path in [*sorted(SRC.glob("*.js")), SRC / "shell.html"]:
        if path.name == "icons.js":
            continue
        text = path.read_text(encoding="utf-8")
        for literal in re.findall(r'\bclass="([^"$]*)"', text) + re.findall(r'\bclass=\$\{(?:cls\()?"([^"]*)"', text):
            for name in literal.split():
                if name.endswith("--"):  # the start of a computed name
                    continue
                found.setdefault(name, path.name)
    return found


def main() -> int:
    sheet = names((SRC / "style" / "hunt.built.css").read_text(encoding="utf-8"))
    use = used()
    code = "".join(p.read_text(encoding="utf-8") for p in SRC.glob("*.js"))
    unknown = {c: f for c, f in use.items() if c not in sheet and c not in HOOKS}
    unused = {c for c in names((SRC / "style" / "hunt.css").read_text(encoding="utf-8"))
              if c.startswith("hn-") and not re.search(rf"\b{re.escape(c)}\b(?!-)", code)}
    for c, f in sorted(unknown.items()):
        print(f"GAGAL  {f} names .{c}, which the sheet does not know: run node tools/gaya.mjs, or fix the name")
    for c in sorted(unused):
        print(f"GAGAL  hunt.css styles .{c}, which no script uses")
    print(f"{len(use)} classes checked, {len(unknown) + len(unused)} wrong")
    return 1 if unknown or unused else 0


if __name__ == "__main__":
    sys.exit(main())
